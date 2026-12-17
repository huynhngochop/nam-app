import { EXERCISES, exerciseById } from '../data/exercises';
import type { Condition, Exercise, Stage } from '../data/types';

const memo = new Map<string, Stage[]>();

/**
 * Lộ trình 4 giai đoạn của một bệnh. Có lộ trình viết riêng thì dùng; không thì dựng từ bài của các vùng:
 * giai đoạn 1 bài mức 1, giai đoạn 2 mức 1–2, giai đoạn 3 mức 2–3 (thiếu thì lấy mức thấp hơn), giai đoạn 4 trộn.
 * Bài dân gian không bao giờ tự vào lộ trình. Kết quả được lưu để không tính lại.
 */
export function programOf(c: Condition): Stage[] {
  if (c.program) return c.program;
  const hit = memo.get(c.id);
  if (hit) return hit;
  const pool = EXERCISES.filter((e) => !e.folk && c.regions.includes(e.region));
  const extra = EXERCISES.filter((e) => !e.folk && e.region === 'toan-than' && !c.regions.includes('toan-than'));
  const pick = (levels: number[], n: number, from: Exercise[] = pool) => {
    const a = from.filter((e) => levels.includes(e.level));
    return a.slice(0, n).map((e) => e.id);
  };
  const lv1 = pick([1], 5);
  const lv12 = pick([1, 2], 6)
    .filter((id) => !lv1.slice(0, 2).includes(id))
    .slice(0, 5);
  let lv23 = pick([2, 3], 5);
  if (lv23.length < 3) lv23 = [...lv23, ...pick([1], 5).filter((id) => !lv23.includes(id))].slice(0, 5);
  const keep = [...new Set([...lv23.slice(0, 2), ...lv1.slice(0, 1), ...pick([1], 1, extra)])];
  const stages: Stage[] = [
    { name: 'Giảm đau', weeks: 'Tuần 1', exercises: lv1 },
    { name: 'Vận động', weeks: 'Tuần 2–3', exercises: lv12.length ? lv12 : lv1 },
    { name: 'Sức mạnh', weeks: 'Tuần 4–6', exercises: lv23 },
    { name: 'Phòng tái phát', weeks: 'Duy trì', exercises: keep },
  ];
  memo.set(c.id, stages);
  return stages;
}

export function stageMinutes(s: Stage) {
  return s.exercises.reduce((m, id) => m + (exerciseById(id)?.minutes ?? 0), 0);
}
