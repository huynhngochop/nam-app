// voice-tts: tạo giọng đọc AI cho văn khấn và kinh của Thành Tâm, mỗi lần gọi làm một việc:
// nghe lại một đoạn vừa đọc (chuyển giọng thành chữ, so với bài; lệch thì đọc lại), hoặc đọc một đoạn mới.
// Gói miễn phí của Gemini chỉ cho vài lượt đọc mỗi ngày, nên pg_cron (private.kick) gọi 5 phút một lần khi còn
// đoạn đến lượt; hết lượt thì cả hàng tạm dừng tới khi Google cấp lượt mới. Kết quả: tệp WAV trong kho công khai
// 'voice' và <app>/jobs.json liệt kê đoạn đã xong, để CI nam-app tải về, căn mốc từng câu và đóng vào app.
// Danh sách đoạn lấy từ ai-jobs.json do CI đăng ở Releases (apps/thanh-tam/scripts/voice_ai.py jobs).
// Bản triển khai trên Supabase: dự án nam-core, verify_jwt tắt, chỉ nhận lời gọi có x-cron-secret.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { decodeBase64, encodeBase64 } from 'jsr:@std/encoding@1/base64';
import { admin, assertCron, json } from '../_shared/util.ts';

const APP = 'thanh-tam';
const JOBS_URL = 'https://github.com/huynhngochop/nam-app/releases/download/thanh-tam-voice/ai-jobs.json';
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const BUCKET = 'voice';

type Config = {
  voice: string;
  /** Giọng riêng theo loại bài (khấn, kinh); thiếu thì dùng `voice`. */
  voices?: Partial<Record<'khan' | 'kinh', string>>;
  prefer: string[];
  max_tries: number;
  check_prefer?: string[];
};
type Check = { id: string; script: string; path: string; tries: number; config: Config };
type Job = {
  id: string;
  app: string;
  kind: 'khan' | 'kinh';
  script: string;
  tries: number;
  item_hash: string;
  config: Config;
};

/** Hết lượt của một mô hình: `until` là lúc nên thử lại. */
class QuotaError extends Error {
  constructor(
    msg: string,
    public until: Date,
  ) {
    super(msg);
  }
}

const db = admin();

Deno.serve(async (req) => {
  const denied = await assertCron(req, db);
  if (denied) return denied;
  // Trả lời pg_net ngay (nó chỉ chờ 5 giây), việc đọc chạy nền.
  EdgeRuntime.waitUntil(
    run().catch((e) => console.error(JSON.stringify({ msg: 'voice_run_failed', error: String(e) }))),
  );
  return json({ ok: true }, 202);
});

async function run() {
  await seedIfDue();
  const { data: check } = await db.rpc('nc_voice_next_check');
  if (check) return listen(check as Check);
  const { data: job, error } = await db.rpc('nc_voice_next');
  if (error) throw new Error(`next: ${error.message}`);
  if (!job) return;
  const j = job as Job;
  const models = await ttsModels(j.config.prefer);
  let quotaUntil: Date | null = null;
  let lastError = models.length ? '' : 'no_tts_model';
  // Lần thử lại của cùng một đoạn bắt đầu ở mô hình kế tiếp, phòng khi một mô hình cứ đọc quá lâu.
  const order = models.map((_, i) => models[(i + j.tries - 1) % models.length]);
  const began = Date.now();
  for (const model of order) {
    // Một lần gọi chỉ sống khoảng 150 giây: còn ít thời gian thì để lần sau.
    if (Date.now() - began > 30_000) break;
    try {
      const pcm = await synthesize(model, j);
      const ms = Math.round((pcm.byteLength / 2 / 24000) * 1000);
      checkLength(j.script, ms, j.kind);
      // Mỗi lần đọc một tệp riêng: đọc lại mà kém hơn thì vẫn giữ được bản khớp nhất.
      const path = await uploadPcm(`${j.app}/${j.id}-${j.item_hash}-t${j.tries}`, pcm);
      const done = await db.rpc('nc_voice_done', {
        p_id: j.id,
        p_path: path,
        p_bytes: pcm.byteLength + 44,
        p_ms: ms,
        p_model: model,
        p_voice: j.config.voices?.[j.kind] ?? j.config.voice,
      });
      if (done.error) throw new Error(`done: ${done.error.message}`);
      console.log(JSON.stringify({ msg: 'voice_done', id: j.id, model, ms }));
      await writeManifest(j.app);
      return;
    } catch (e) {
      if (e instanceof QuotaError) {
        // Mỗi mô hình có hạn mức riêng: hết lượt mô hình này thì thử mô hình kế.
        if (!quotaUntil || e.until < quotaUntil) quotaUntil = e.until;
        continue;
      }
      lastError = String((e as Error).message ?? e);
      console.error(JSON.stringify({ msg: 'voice_error', id: j.id, model, error: lastError }));
    }
  }
  const pause = !lastError && quotaUntil ? quotaUntil.toISOString() : null;
  await db.rpc('nc_voice_fail', { p_id: j.id, p_error: lastError || 'quota', p_pause_until: pause });
  console.log(JSON.stringify({ msg: 'voice_retry_later', id: j.id, pause, error: lastError }));
}

/** Nạp lại danh sách đoạn mỗi 6 giờ: chữ văn khấn đổi thì đoạn đó được đọc lại, đoạn cũ giữ nguyên. */
async function seedIfDue() {
  const { data: due } = await db.rpc('nc_voice_seed_due');
  if (due !== true) return;
  const r = await fetch(JOBS_URL, { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) {
    console.error(JSON.stringify({ msg: 'voice_seed_fetch', status: r.status }));
    return;
  }
  const jobs = await r.json();
  const { data, error } = await db.rpc('nc_voice_seed', { p_app: APP, p_jobs: jobs });
  console.log(JSON.stringify({ msg: 'voice_seeded', ...(data ?? {}), error: error?.message }));
  await writeManifest(APP);
}

let modelList: string[] | null = null;

/** Tên các mô hình gọi được generateContent bằng khóa này (đọc một lần mỗi lần máy khởi động). */
async function allModels(): Promise<string[]> {
  if (modelList) return modelList;
  const r = await fetch(`${GEMINI}/models?pageSize=1000`, {
    headers: { 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`models ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const list = ((await r.json()).models ?? []) as { name: string; supportedGenerationMethods?: string[] }[];
  modelList = list
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m) => m.name.replace(/^models\//, ''));
  return modelList;
}

/** Xếp theo `prefer` (khớp một phần tên), rồi theo phiên bản mới trước. */
function ranked(names: string[], prefer: string[]): string[] {
  const rank = (n: string) => {
    const p = prefer.findIndex((x) => n.includes(x));
    return p < 0 ? prefer.length : p;
  };
  const version = (n: string) => Number(/gemini-(\d+(?:\.\d+)?)/.exec(n)?.[1] ?? 0);
  return [...names].sort((a, b) => rank(a) - rank(b) || version(b) - version(a));
}

/** Mô hình đọc (TTS). */
async function ttsModels(prefer: string[]): Promise<string[]> {
  const out = ranked(
    (await allModels()).filter((n) => n.includes('tts')),
    prefer,
  );
  console.log(JSON.stringify({ msg: 'voice_models', models: out }));
  return out;
}

/** Mô hình nghe (nhận âm thanh, trả chữ): flash thường trước, lite sau; mỗi mô hình có lượt miễn phí riêng nên lấy đủ. */
async function listenModels(prefer: string[]): Promise<string[]> {
  const names = (await allModels()).filter(
    (n) => /^gemini-\d/.test(n) && n.includes('flash') && !/tts|image|live|embedding|audio|exp/.test(n),
  );
  const out = ranked(names, prefer);
  return [...out.filter((n) => !n.includes('lite')), ...out.filter((n) => n.includes('lite'))].slice(0, 8);
}

/**
 * Nghe lại đoạn vừa đọc: chuyển giọng thành chữ (không đưa bài cho mô hình để khỏi bị dẫn), so từng âm tiết
 * với bài. Khớp ≥ check_min thì xong; kém hơn thì đọc lại (nc_voice_checked quyết theo số lần đã thử).
 */
async function listen(c: Check) {
  const pcm = await downloadPcm(c.path);
  if (!pcm) {
    await db.rpc('nc_voice_checked', { p_id: c.id, p_score: 0, p_heard: 'mất tệp', p_path: c.path });
    return;
  }
  const audio = encodeBase64(wav(pcm));
  const began = Date.now();
  let retryLater: Date | null = null;
  for (const model of await listenModels(c.config.check_prefer ?? [])) {
    // Mỗi mô hình nghe tối đa 45 giây (thần chú phiên âm làm bản flash nghĩ rất lâu), còn giờ thì thử mô hình kế.
    if (Date.now() - began > 95_000) break;
    try {
      const heard = await transcribe(model, audio);
      const score = similarity(c.script, heard);
      const { data: status } = await db.rpc('nc_voice_checked', {
        p_id: c.id,
        p_score: score,
        p_heard: heard,
        p_path: c.path,
      });
      console.log(JSON.stringify({ msg: 'voice_checked', id: c.id, model, score, status }));
      await writeManifest(APP);
      return;
    } catch (e) {
      if (e instanceof QuotaError && (!retryLater || e.until < retryLater)) retryLater = e.until;
      const error = String((e as Error).message ?? e);
      console.error(JSON.stringify({ msg: 'voice_listen_error', id: c.id, model, error }));
    }
  }
  await db.rpc('nc_voice_checked', {
    p_id: c.id,
    p_score: null,
    p_heard: null,
    p_path: c.path,
    p_retry_at: (retryLater ?? new Date(Date.now() + 5 * 60_000)).toISOString(),
  });
}

async function transcribe(model: string, wavBase64: string): Promise<string> {
  const res = await fetch(`${GEMINI}/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '' },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: 'audio/wav', data: wavBase64 } },
            {
              text:
                'Nghe đoạn âm thanh tiếng Việt này và chép lại đúng từng chữ đã được đọc, có dấu đầy đủ. ' +
                'Không sửa câu, không thêm lời, không giải thích. Chỉ trả về phần chữ.',
            },
          ],
        },
      ],
      generationConfig: { temperature: 0 },
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (res.status === 429) throw new QuotaError('quota', retryAt(await res.text()));
  if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = ((data?.candidates?.[0]?.content?.parts ?? []) as { text?: string }[])
    .map((p) => p.text ?? '')
    .join('')
    .trim();
  if (!text) throw new Error(`no_text: ${data?.candidates?.[0]?.finishReason ?? 'unknown'}`);
  return text;
}

/** Âm tiết viết thường, bỏ dấu câu. */
function syllablesOf(s: string): string[] {
  return s
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Độ khớp 0–1 giữa bài và chữ nghe được: 1 − (số âm tiết sót, thừa, sai) / số âm tiết của bài. */
function similarity(script: string, heard: string): number {
  const a = syllablesOf(script);
  const b = syllablesOf(heard);
  if (!a.length) return 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let k = 1; k <= b.length; k++) {
      cur[k] = Math.min(prev[k] + 1, cur[k - 1] + 1, prev[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return Math.max(0, 1 - prev[b.length] / a.length);
}

// Lời dặn giọng đọc theo khung Google khuyên dùng cho Gemini TTS (hồ sơ giọng, ghi chú đạo diễn, lời đọc): mô hình chỉ
// đọc phần TRANSCRIPT. Ghi chú viết tiếng Việt vì ghi chú tiếng Anh làm giọng lơ lớ (góp ý chủ app 30/11/2026); không
// có khung thì bản lite đọc luôn cả lời dặn (đã gặp: nghe lại khớp 0,13).
const STYLE: Record<Job['kind'], { profile: string; notes: string }> = {
  khan: {
    profile: 'Chủ gia đình người Việt, giọng nam trầm, ấm, đang cầm hương khấn trước bàn thờ gia tiên.',
    notes:
      'Giọng người Việt bản xứ, phát âm chuẩn, không lơ lớ giọng nước ngoài. Thành kính, đọc chậm, đều, nhỏ nhẹ như ' +
      'lời khấn thầm; không như đọc tin, không kịch, không vui tươi. Giữ đúng mọi dấu thanh. Hết mỗi dòng ngừng khoảng ' +
      'một giây, gặp dòng trống ngừng khoảng hai giây. "Nam mô A Di Đà Phật" đọc chậm, nhẹ, kéo dài từng chữ. ' +
      'Đọc đúng từng chữ của lời đọc, không thêm, không bỏ.',
  },
  // Kinh: theo bản tụng mẫu chủ app gửi 30/11/2026 (Chú Đại Bi, sư thầy tụng nhanh), giọng nam trung ấm, đều theo mõ.
  // 08/12/2026 chủ app: "tụng ngân và hơi giống hát như sư thầy tụng" → tụng có giai điệu, liền hơi, ngân chữ cuối
  // câu rồi hạ giọng. CI vẫn đặt chữ vào nhịp mõ, kéo chữ ngân đủ số nhịp, thêm chuông (scripts/chant_mix.py, chant-style.json).
  kinh: {
    profile: 'Một vị sư thầy Việt Nam tụng kinh trong chánh điện, giọng nam trung, ấm, vang, thành kính, an tĩnh.',
    notes:
      'Tụng bằng tiếng Việt, âm Hán Việt, giọng người Việt bản xứ, phát âm chuẩn, tuyệt đối không lơ lớ giọng nước ' +
      'ngoài. Tụng như sư thầy tụng kinh: giọng ngân nga, có giai điệu, hơi giống hát, liền hơi cả câu, đều theo ' +
      'tiếng mõ, khoảng hai chữ mỗi giây, chữ nào cũng rõ và đúng dấu thanh. Giai điệu lên xuống nhẹ quanh một cao độ ' +
      'tụng, theo dấu tiếng Việt. Chữ cuối mỗi dòng ngân dài khoảng một đến hai giây rồi hạ giọng xuống nhẹ, như sư ' +
      'thầy xuống câu. Không rung giọng quá mức, không kịch tính, không như đọc. Hết mỗi dòng lấy hơi ngắn, gặp dòng ' +
      'trống nghỉ lâu hơn một chút. Đọc đúng từng chữ của lời tụng, không thêm, không bỏ.',
  },
};

/** Lời gửi Gemini TTS: chỉ phần TRANSCRIPT được đọc thành tiếng. */
function ttsPrompt(kind: Job['kind'], script: string): string {
  const st = STYLE[kind];
  return `# AUDIO PROFILE\n${st.profile}\n\n### DIRECTOR'S NOTES\n${st.notes}\n\n#### TRANSCRIPT\n${script}`;
}

async function synthesize(model: string, j: Job): Promise<Uint8Array> {
  const voiceName = j.config.voices?.[j.kind] ?? j.config.voice;
  const call = (languageCode?: string) =>
    fetch(`${GEMINI}/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': Deno.env.get('GEMINI_API_KEY') ?? '' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: ttsPrompt(j.kind, j.script) }] }],
        generationConfig: {
          responseModalities: ['AUDIO'],
          temperature: 0.6,
          // Đặt rõ tiếng Việt để mô hình không đọc giọng lơ lớ; mô hình nào không nhận thì gọi lại không có.
          speechConfig: {
            ...(languageCode ? { languageCode } : {}),
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
        },
      }),
      signal: AbortSignal.timeout(120_000),
    });
  let res = await call('vi-VN');
  if (res.status === 400) {
    const why = await res.text();
    if (!/language/i.test(why)) throw new Error(`gemini 400: ${why.slice(0, 300)}`);
    res = await call();
  }
  if (res.status === 429) throw new QuotaError('quota', retryAt(await res.text()));
  if (!res.ok) throw new Error(`gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const parts = (data?.candidates?.[0]?.content?.parts ?? []) as { inlineData?: { mimeType: string; data: string } }[];
  const chunks = parts.filter((p) => p.inlineData?.data).map((p) => p.inlineData!);
  if (!chunks.length) throw new Error(`no_audio: ${data?.candidates?.[0]?.finishReason ?? 'unknown'}`);
  const rate = Number(/rate=(\d+)/.exec(chunks[0].mimeType)?.[1] ?? 24000);
  if (rate !== 24000) throw new Error(`rate ${rate}`);
  const bufs = chunks.map((c) => decodeBase64(c.data));
  const out = new Uint8Array(bufs.reduce((a, b) => a + b.byteLength, 0));
  let o = 0;
  for (const b of bufs) {
    out.set(b, o);
    o += b.byteLength;
  }
  return out;
}

/** Lúc nên thử lại sau lỗi 429: hết lượt theo ngày thì chờ tới khi Google cấp lại (nửa đêm giờ Thái Bình Dương). */
function retryAt(body: string): Date {
  const now = Date.now();
  if (/PerDay/i.test(body)) {
    const d = new Date(now);
    d.setUTCHours(8, 5, 0, 0);
    if (d.getTime() <= now) d.setUTCDate(d.getUTCDate() + 1);
    return d;
  }
  const s = Number(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/.exec(body)?.[1] ?? 60);
  return new Date(now + Math.max(60, s + 5) * 1000);
}

/**
 * Bỏ bản đọc hụt hoặc đọc lan man. Văn khấn đọc chậm khoảng 1–4 âm tiết mỗi giây. Kinh tụng đều khoảng 0,5–0,8 giây
 * mỗi chữ (nhịp, ngân, chuông mõ do CI dựng); bản kéo chữ dài là sai kiểu, đọc lại. Bước nghe lại so từng chữ vẫn chặn bản đọc sai.
 */
function checkLength(script: string, ms: number, kind: Job['kind']) {
  const syllables = script.split(/\s+/).filter(Boolean).length;
  // Kinh tụng ngân (08/12/2026) ~0,5–0,9 giây mỗi chữ cộng chữ cuối dòng ngân 1–2 giây; quá 2 giây mỗi chữ là kéo
  // lan man, đọc lại.
  const perSyllable = kind === 'kinh' ? 2000 : 1500;
  if (ms < syllables * 150) throw new Error(`too_short ${ms}ms/${syllables}`);
  if (ms > syllables * perSyllable + 20_000) throw new Error(`too_long ${ms}ms/${syllables}`);
}

/** Bọc PCM 16 bit, 24 kHz, một kênh thành tệp WAV. */
function wav(pcm: Uint8Array): Uint8Array {
  const h = new DataView(new ArrayBuffer(44));
  const tag = (o: number, s: string) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
  tag(0, 'RIFF');
  h.setUint32(4, 36 + pcm.byteLength, true);
  tag(8, 'WAVEfmt ');
  h.setUint32(16, 16, true);
  h.setUint16(20, 1, true);
  h.setUint16(22, 1, true);
  h.setUint32(24, 24000, true);
  h.setUint32(28, 48000, true);
  h.setUint16(32, 2, true);
  h.setUint16(34, 16, true);
  tag(36, 'data');
  h.setUint32(40, pcm.byteLength, true);
  const out = new Uint8Array(44 + pcm.byteLength);
  out.set(new Uint8Array(h.buffer), 0);
  out.set(pcm, 44);
  return out;
}

// Kho tệp của dự án nhận mỗi tệp tối đa khoảng 5 MB (≈ 100 giây WAV 24 kHz): đoạn dài hơn chia thành nhiều tệp
// <tên>-1.wav, <tên>-2.wav… nối lại khi nghe và khi đóng gói. audio_path ghi các tên, cách nhau dấu phẩy.
const MAX_FILE = 4_800_000;

async function uploadPcm(base: string, pcm: Uint8Array): Promise<string> {
  const size = MAX_FILE - 44;
  const n = Math.ceil(pcm.byteLength / size);
  const paths: string[] = [];
  for (let i = 0; i < n; i++) {
    const path = n === 1 ? `${base}.wav` : `${base}-${i + 1}.wav`;
    const part = pcm.subarray(i * size, Math.min(pcm.byteLength, (i + 1) * size));
    const up = await db.storage
      .from(BUCKET)
      .upload(path, wav(part), { contentType: 'audio/wav', upsert: true, cacheControl: '31536000' });
    if (up.error) throw new Error(`upload: ${up.error.message}`);
    paths.push(path);
  }
  return paths.join(',');
}

async function downloadPcm(paths: string): Promise<Uint8Array | null> {
  const parts: Uint8Array[] = [];
  for (const path of paths.split(',')) {
    const file = await db.storage.from(BUCKET).download(path);
    if (file.error || !file.data) return null;
    parts.push(new Uint8Array(await file.data.arrayBuffer()).subarray(44));
  }
  const out = new Uint8Array(parts.reduce((a, p) => a + p.byteLength, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.byteLength;
  }
  return out;
}

/** Ghi <app>/jobs.json (công khai) để CI biết đoạn nào đã xong mà không cần khóa. */
async function writeManifest(app: string) {
  const { data, error } = await db.rpc('nc_voice_manifest', { p_app: app });
  if (error) throw new Error(`manifest: ${error.message}`);
  const body = new TextEncoder().encode(JSON.stringify(data));
  const up = await db.storage
    .from(BUCKET)
    .upload(`${app}/jobs.json`, body, { contentType: 'application/json', upsert: true, cacheControl: '60' });
  if (up.error) throw new Error(`manifest upload: ${up.error.message}`);
}
