/** Quy tắc tiến độ và an toàn: hàm thuần, không phụ thuộc React hay bộ lưu, có kiểm thử. */
/** Kiểm tra an toàn còn hiệu lực 7 ngày; sau đó hỏi lại (triệu chứng có thể đã đổi). */
export function safetyFresh(day: string | undefined, now = new Date()) {
  if (!day) return false;
  const [y, m, d] = day.split('-').map(Number);
  const ms = now.getTime() - new Date(y, m - 1, d).getTime();
  return ms < 7 * 86400000;
}

/** Đau ≥ 7 hôm nay: chỉ tập bài nhẹ của giai đoạn 1. */
export const HIGH_PAIN = 7;

/**
 * Gợi ý lên giai đoạn: đã tập ≥ 5 ngày ở giai đoạn hiện tại, mức đau gần nhất ≤ 3, không phải giai đoạn cuối,
 * không bấm "Chưa" trong 3 ngày qua. Hàm thuần, có kiểm thử.
 */
export function canStepUp(
  s: {
    sessions: { day: string; conditionId: string; stage: number; done: number; total: number }[];
    painLogs: { day: string; level: number }[];
    conditionId: string;
    stage: number;
    stageHintDismissed: string | null;
  },
  stages: number,
  now = new Date(),
) {
  if (s.stage >= stages - 1) return false;
  const days = new Set(
    s.sessions
      .filter((x) => x.conditionId === s.conditionId && x.stage === s.stage && x.done >= x.total)
      .map((x) => x.day),
  );
  if (days.size < 5) return false;
  const last = s.painLogs[s.painLogs.length - 1];
  if (!last || last.level > 3) return false;
  if (s.stageHintDismissed) {
    const [y, m, d] = s.stageHintDismissed.split('-').map(Number);
    if (now.getTime() - new Date(y, m - 1, d).getTime() < 3 * 86400000) return false;
  }
  return true;
}
