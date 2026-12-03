/**
 * Tạo giọng đọc mẫu cho Bundoori bằng Google Cloud Text-to-Speech (Chirp 3: HD) rồi tải lên Supabase Storage.
 *
 *   npx tsx apps/bundoori/scripts/tts.ts [--limit 20] [--dry]
 *
 * Biến môi trường:
 *   GOOGLE_TTS_API_KEY        khoá API Google Cloud (bật Text-to-Speech API)
 *   NAM_CLOUD_URL             URL dự án Supabase dùng chung (nam-cloud)
 *   NAM_CLOUD_SERVICE_KEY     khoá service role, chỉ dùng trong CI để ghi vào Storage
 *   TTS_MAX_CHARS             trần ký tự mỗi lần chạy (mặc định 300000, để nằm trong 1 triệu ký tự miễn phí/tháng)
 *
 * Chỉ tạo lại mục có chữ hoặc giọng thay đổi (so mã băm với manifest.json đã tải lên trước đó).
 * File: AAC .m4a mono 32 kbps (docs/lean-app.md), đường dẫn <loại>/<id>.m4a khớp audioPath() trong app.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { audioPath, sentences, templates, words } from '../src/content';
import { kanaBasic, kanaVoiced } from '../src/kana';
import { plainOf } from '../src/ruby';

const VOICE_A = 'ja-JP-Chirp3-HD-Kore'; // nữ, giọng chính
const VOICE_B = 'ja-JP-Chirp3-HD-Charon'; // nam, vai thứ hai trong hội thoại
const BUCKET = 'bundoori-audio';

type Job = { path: string; text: string; voice: string };

function jobs(): Job[] {
  const out: Job[] = [];
  let alt = 0;
  for (const s of sentences())
    out.push({ path: audioPath('sentence', s.id), text: plainOf(s.ruby), voice: alt++ % 2 ? VOICE_B : VOICE_A });
  for (const w of words()) out.push({ path: audioPath('word', w.id), text: plainOf(w.ruby), voice: VOICE_A });
  const seen = new Set<string>();
  for (const cell of [...kanaBasic('hira'), ...kanaVoiced('hira')]) {
    if (!cell.ch || seen.has(cell.ro)) continue; // じ/ぢ, ず/づ đọc giống nhau: một file theo romaji
    seen.add(cell.ro);
    out.push({ path: audioPath('kana', cell.ro), text: cell.ch, voice: VOICE_A });
  }
  for (const t of templates())
    t.lines.forEach((l, i) =>
      out.push({
        path: audioPath('line', `${t.id}-${i}`),
        text: plainOf(l.ruby),
        voice: l.speaker === 'B' ? VOICE_B : VOICE_A,
      }),
    );
  return out;
}

const hash = (j: Job) => createHash('sha1').update(`${j.voice}\n${j.text}`).digest('hex').slice(0, 12);

async function synthesize(j: Job, key: string): Promise<Buffer> {
  const res = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${key}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      input: { text: j.text },
      voice: { languageCode: 'ja-JP', name: j.voice },
      audioConfig: { audioEncoding: 'MP3' },
    }),
  });
  if (!res.ok) throw new Error(`TTS ${j.path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as { audioContent: string };
  return Buffer.from(body.audioContent, 'base64');
}

function toM4a(mp3: Buffer): Buffer {
  const dir = join(tmpdir(), 'bundoori-tts');
  mkdirSync(dir, { recursive: true });
  const src = join(dir, 'in.mp3');
  const dst = join(dir, 'out.m4a');
  writeFileSync(src, mp3);
  rmSync(dst, { force: true });
  execFileSync('ffmpeg', ['-loglevel', 'error', '-i', src, '-c:a', 'aac', '-b:a', '32k', '-ac', '1', dst]);
  return readFileSync(dst);
}

async function upload(base: string, svc: string, path: string, body: Buffer, type: string) {
  const res = await fetch(`${base}/storage/v1/object/${BUCKET}/${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${svc}`, 'x-upsert': 'true', 'content-type': type },
    body: new Uint8Array(body),
  });
  if (!res.ok) throw new Error(`upload ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
}

async function main() {
  const args = process.argv.slice(2);
  const limit = Number(args[args.indexOf('--limit') + 1]) || Infinity;
  const dry = args.includes('--dry');
  const key = process.env.GOOGLE_TTS_API_KEY ?? '';
  const base = (process.env.NAM_CLOUD_URL ?? '').replace(/\/$/, '');
  const svc = process.env.NAM_CLOUD_SERVICE_KEY ?? '';
  const maxChars = Number(process.env.TTS_MAX_CHARS) || 300_000;

  const all = jobs();
  let manifest: Record<string, string> = {};
  if (base) {
    const r = await fetch(`${base}/storage/v1/object/public/${BUCKET}/manifest.json`).catch(() => null);
    if (r?.ok) manifest = (await r.json()) as Record<string, string>;
  }
  const todo = all.filter((j) => manifest[j.path] !== hash(j)).slice(0, limit);
  const chars = todo.reduce((n, j) => n + j.text.length, 0);
  console.log(`Tổng ${all.length} mục · cần tạo ${todo.length} · ${chars} ký tự`);
  if (dry) {
    for (const j of todo.slice(0, 30)) console.log(`  ${j.path}  ${j.voice.split('-').pop()}  ${j.text}`);
    return;
  }
  if (!key || !base || !svc) {
    console.log(
      '::warning title=Bundoori TTS::Thiếu GOOGLE_TTS_API_KEY / NAM_CLOUD_URL / NAM_CLOUD_SERVICE_KEY, bỏ qua.',
    );
    return;
  }
  if (chars > maxChars) throw new Error(`Vượt trần ${maxChars} ký tự mỗi lần chạy (${chars}). Chạy với --limit.`);

  let done = 0;
  for (const j of todo) {
    const m4a = toM4a(await synthesize(j, key));
    await upload(base, svc, j.path, m4a, 'audio/mp4');
    manifest[j.path] = hash(j);
    done++;
    if (done % 25 === 0) {
      await upload(base, svc, 'manifest.json', Buffer.from(JSON.stringify(manifest)), 'application/json');
      console.log(`  ${done}/${todo.length}`);
    }
  }
  await upload(base, svc, 'manifest.json', Buffer.from(JSON.stringify(manifest)), 'application/json');
  console.log(`Xong ${done} file. URL gói âm thanh: ${base}/storage/v1/object/public/${BUCKET}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
