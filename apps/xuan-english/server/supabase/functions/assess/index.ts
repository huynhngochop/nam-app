// POST /functions/v1/assess — bài kiểm tra đầu vào.
//   {kind:"writing", prompt, text}  → AI chấm bài viết theo 4 tiêu chí IELTS Writing (TR, CC, LR, GRA)
//   {kind:"summary", bands, overall, notes, target?} → AI viết nhận xét tổng 4 kỹ năng và 3 việc nên ưu tiên
// Mỗi lần gọi tốn 1 lượt AI trong hạn mức ngày (cùng hạn mức với luyện nói).
import { admin, aiErrorResponse, cors, FREE_DAILY_TURNS, json, PRO_DAILY_TURNS, requireUser } from "../_shared/http.ts";
import { chatJSON } from "../_shared/llm.ts";

const MIN_WORDS = 80;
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
  if (kind !== "writing" && kind !== "summary") return json({ error: "bad kind" }, 400);

  // kiểm tra đầu vào trước khi tốn lượt
  const prompt = clip(body.prompt, 600);
  const text = typeof body.text === "string" ? body.text.trim().slice(0, MAX_CHARS) : "";
  if (kind === "writing") {
    const words = text ? text.split(/\s+/).length : 0;
    if (!prompt) return json({ error: "prompt required" }, 400);
    if (words < MIN_WORDS) {
      return json({ error: "too_short", message_vi: `Bài cần ít nhất ${MIN_WORDS} từ để chấm (hiện ${words} từ).` }, 422);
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
      raw = (await chatJSON([
        { role: "system", content: WRITING_SYSTEM },
        { role: "user", content: `Question: ${prompt}\n\nEssay:\n${text}` },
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
    };
    await admin.from("writing_attempts").insert({ user_id: user.id, prompt, body: text, scores });
    return json(scores);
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
