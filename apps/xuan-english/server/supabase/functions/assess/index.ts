// POST /functions/v1/assess — chấm Viết, nhận xét tổng, gợi ý khi nói.
//   {kind:"writing", prompt, text}  → AI chấm bài viết đầu vào theo 4 tiêu chí IELTS Writing (TR, CC, LR, GRA)
//   {kind:"writing", prompt, text, task:1|2, target, data?} → bài luyện Task 1/2 đủ thời gian + bản viết lại ở band mục tiêu
//   {kind:"hint", question, part, target} → ý để nói, câu mở đầu, câu trả lời mẫu kiểu người bản xứ ở band mục tiêu
//   {kind:"summary", bands, overall, notes, target?} → AI viết nhận xét tổng 4 kỹ năng và 3 việc nên ưu tiên
// Mỗi lần gọi tốn 1 lượt AI trong hạn mức ngày (cùng hạn mức với luyện nói).
import { admin, aiErrorResponse, cors, FREE_DAILY_TURNS, json, PRO_DAILY_TURNS, requireUser } from "../_shared/http.ts";
import { chatJSON } from "../_shared/llm.ts";

const MIN_WORDS = 80;
/** Bài luyện: chấm cả bài ngắn (người mới viết vài câu), điểm tiêu chí đầu tự hạ khi thiếu số từ. */
const PRACTICE_MIN_WORDS = 40;
const MAX_CHARS = 6000;

const band = (x: unknown) => {
  const n = Math.round(Number(x) * 2) / 2;
  return Number.isFinite(n) && n >= 1 && n <= 9 ? n : null;
};
const round = (x: number) => Math.floor(x * 2 + 0.5) / 2;
const clip = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");
const list = (v: unknown, n: number, len = 160) =>
  (Array.isArray(v) ? v : []).map((x) => clip(x, len)).filter(Boolean).slice(0, n);

function parse(raw: string): Record<string, unknown> {
  try {
    return JSON.parse(raw.match(/\{[\s\S]*\}/)?.[0] ?? raw);
  } catch {
    return {};
  }
}

const WRITING_SYSTEM = `You are a certified IELTS Writing examiner. Score this Task 2 essay with the public IELTS Writing band descriptors:
Task Response (tr), Coherence and Cohesion (cc), Lexical Resource (lr), Grammatical Range and Accuracy (gra).
This is a shortened placement essay written in 20 minutes: do not penalise length unless it is under 150 words; under 150 words, Task Response may drop by up to 1 band.
Bands in 0.5 steps, full range 1–9. Be calibrated: give 8+ only to essays that truly deserve it.
Return ONLY JSON:
{"tr":n,"cc":n,"lr":n,"gra":n,"strengths_vi":["..."],"priorities_vi":["...","..."],"fixes":[{"wrong":"<learner's exact words>","right":"<corrected>","vi":"<Vietnamese explanation, max 20 words>"}]}
strengths_vi: 1–2 items, priorities_vi: 2–3 items, fixes: the 3–5 most important mistakes. Vietnamese texts short and concrete about this essay.`;

const practiceSystem = (task: 1 | 2, target: number) => `You are a certified IELTS Writing examiner. Score this full Task ${task} answer with the public IELTS Writing band descriptors:
${task === 1 ? "Task Achievement" : "Task Response"} (tr), Coherence and Cohesion (cc), Lexical Resource (lr), Grammatical Range and Accuracy (gra).
${task === 1 ? "Task 1 needs at least 150 words, a clear overview and accurate data comparisons." : "Task 2 needs at least 250 words, a clear position, developed and supported ideas."}
Under the minimum word count, the first criterion drops by up to 1 band. Bands in 0.5 steps, full range 1–9. Be calibrated.
Also rewrite the learner's answer at band ${target.toFixed(1)}: keep their ideas, structure and paragraphs, only upgrade language, accuracy and cohesion. Natural, not over-decorated.
Return ONLY JSON:
{"tr":n,"cc":n,"lr":n,"gra":n,"strengths_vi":["..."],"priorities_vi":["...","...","..."],"fixes":[{"wrong":"<learner's exact words>","right":"<corrected>","vi":"<Vietnamese explanation, max 20 words>"}],"rewrite":"<full rewritten answer>"}
priorities_vi: exactly the 3 most useful things to reach the next half band, each starting with the criterion in brackets, e.g. "(GRA) ...". fixes: 3–5 most important mistakes.`;

const HINT_SYSTEM = (part: number, target: number) => `You help a Vietnamese learner who is stuck on an IELTS Speaking Part ${part} question.
Write a natural answer like an educated native speaker at band ${target.toFixed(1)}: relaxed spoken English, contractions, 1 concrete personal detail, no memorised-sounding idioms.
Length: Part 1 = 2–3 sentences; Part 2 = 6–8 sentences; Part 3 = 3–4 sentences with a reason and an example.
Return ONLY JSON:
{"ideas_vi":["<3 short idea bullets in Vietnamese, max 12 words>"],"opener":"<first words to start the answer, ending with …>","sample":"<the answer>","phrases":[{"en":"<useful phrase used in the sample>","vi":"<Vietnamese meaning>"}]}
phrases: 3–4 items that appear exactly in the sample.`;

const SUMMARY_SYSTEM = `You are an IELTS teacher for Vietnamese learners. You receive estimated bands for Listening (L), Reading (R), Writing (W), Speaking (S) from a placement test, plus notes.
Write in Vietnamese, friendly and concrete. Return ONLY JSON:
{"summary_vi":"<2-3 sentences: overall level in plain words, strongest and weakest skill>","priorities_vi":["<3 concrete things to focus on first, max 20 words each>"]}
Do not invent scores. If a skill is missing, say it was not tested.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const user = await requireUser(req);
  if (user instanceof Response) return user;
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const kind = body.kind;
  if (kind !== "writing" && kind !== "summary" && kind !== "hint") return json({ error: "bad kind" }, 400);
  const task = body.task === 1 || body.task === 2 ? body.task : null;
  const target = band(body.target) ?? 7;
  const question = clip(body.question, 400);
  if (kind === "hint" && !question) return json({ error: "question required" }, 400);

  // kiểm tra đầu vào trước khi tốn lượt
  const prompt = clip(body.prompt, 600);
  const text = typeof body.text === "string" ? body.text.trim().slice(0, MAX_CHARS) : "";
  if (kind === "writing") {
    const words = text ? text.split(/\s+/).length : 0;
    if (!prompt) return json({ error: "prompt required" }, 400);
    const min = task ? PRACTICE_MIN_WORDS : MIN_WORDS;
    if (words < min) {
      return json({ error: "too_short", message_vi: `Bài cần ít nhất ${min} từ để chấm (hiện ${words} từ).` }, 422);
    }
  }

  const { data: profile } = await admin.from("profiles").select("plan").eq("id", user.id).maybeSingle();
  const limit = profile?.plan === "pro" ? PRO_DAILY_TURNS : FREE_DAILY_TURNS;
  const { data: left, error: qErr } = await admin.rpc("consume_turn", { p_user: user.id, p_daily_limit: limit });
  if (qErr) return json({ error: qErr.message }, 500);
  if (left === -1) return json({ error: "quota", message_vi: "Bạn đã dùng hết lượt AI hôm nay." }, 429);

  if (kind === "writing") {
    let raw: string;
    try {
      const data = clip(body.data, 800);
      raw = (await chatJSON([
        { role: "system", content: task ? practiceSystem(task, target) : WRITING_SYSTEM },
        { role: "user", content: `Question: ${prompt}${data ? `\nData: ${data}` : ""}\n\nAnswer:\n${text}` },
      ], "grade")).text;
    } catch (e) {
      return aiErrorResponse(e);
    }
    const j = parse(raw);
    const tr = band(j.tr), cc = band(j.cc), lr = band(j.lr), gra = band(j.gra);
    if ([tr, cc, lr, gra].some((x) => x === null)) return json({ error: "grading_failed" }, 502);
    const fixes = (Array.isArray(j.fixes) ? j.fixes : [])
      .map((f: Record<string, unknown>) => ({ wrong: clip(f?.wrong, 200), right: clip(f?.right, 200), vi: clip(f?.vi, 200) }))
      .filter((f) => f.wrong && f.right && f.wrong.toLowerCase() !== f.right.toLowerCase())
      .slice(0, 5);
    const scores = {
      tr, cc, lr, gra,
      overall: round((tr! + cc! + lr! + gra!) / 4),
      strengths_vi: list(j.strengths_vi, 2),
      priorities_vi: list(j.priorities_vi, 3),
      fixes,
      ...(task ? { rewrite: clip(j.rewrite, MAX_CHARS) } : {}),
    };
    await admin.from("writing_attempts").insert({ user_id: user.id, prompt, body: text, scores });
    return json(scores);
  }

  if (kind === "hint") {
    const part = body.part === 2 || body.part === 3 ? body.part : 1;
    let raw: string;
    try {
      raw = (await chatJSON([
        { role: "system", content: HINT_SYSTEM(part, target) },
        { role: "user", content: question },
      ], "chat")).text;
    } catch (e) {
      return aiErrorResponse(e);
    }
    const j = parse(raw);
    const sample = clip(j.sample, 1500);
    if (!sample) return json({ error: "hint_failed" }, 502);
    const phrases = (Array.isArray(j.phrases) ? j.phrases : [])
      .map((p: Record<string, unknown>) => ({ en: clip(p?.en, 80), vi: clip(p?.vi, 80) }))
      .filter((p) => p.en && sample.toLowerCase().includes(p.en.toLowerCase()))
      .slice(0, 4);
    return json({ ideas_vi: list(j.ideas_vi, 3, 80), opener: clip(j.opener, 120), sample, phrases });
  }

  // summary
  const b = (body.bands ?? {}) as Record<string, unknown>;
  const bands = Object.fromEntries(["L", "R", "W", "S"].map((k) => [k, band(b[k])]));
  const overall = band(body.overall);
  const target = band(body.target);
  const notes = list(body.notes, 6, 200);
  const input = `Bands: ${JSON.stringify(bands)}. Overall: ${overall ?? "not available"}.${target ? ` Target band: ${target}.` : ""}
Notes from the sections:\n${notes.map((n) => `- ${n}`).join("\n") || "(none)"}`;
  let raw: string;
  try {
    raw = (await chatJSON([{ role: "system", content: SUMMARY_SYSTEM }, { role: "user", content: input }], "chat")).text;
  } catch (e) {
    return aiErrorResponse(e);
  }
  const j = parse(raw);
  const summary_vi = clip(j.summary_vi, 500);
  if (!summary_vi) return json({ error: "summary_failed" }, 502);
  return json({ summary_vi, priorities_vi: list(j.priorities_vi, 3) });
});
