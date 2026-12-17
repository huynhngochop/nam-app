import { CONDITIONS, slugify } from '../data/conditions';
import { EXERCISES, REGION_LABEL } from '../data/exercises';

/** Chỉ mục tìm kiếm không dấu, dựng một lần khi cần. */
let condIdx: { id: string; key: string }[] | null = null;
let exIdx: { id: string; key: string }[] | null = null;

const norm = (s: string) => slugify(s).replace(/-/g, ' ');

export function searchConditions(q: string) {
  condIdx ??= CONDITIONS.map((c) => ({ id: c.id, key: norm(`${c.name} ${c.group}`) }));
  const n = norm(q);
  if (!n) return CONDITIONS;
  const words = n.split(' ');
  const ids = new Set(condIdx.filter((x) => words.every((w) => x.key.includes(w))).map((x) => x.id));
  return CONDITIONS.filter((c) => ids.has(c.id));
}

export function searchExercises(q: string) {
  exIdx ??= EXERCISES.map((e) => ({ id: e.id, key: norm(`${e.name} ${REGION_LABEL[e.region]}`) }));
  const n = norm(q);
  if (!n) return EXERCISES;
  const words = n.split(' ');
  const ids = new Set(exIdx.filter((x) => words.every((w) => x.key.includes(w))).map((x) => x.id));
  return EXERCISES.filter((e) => ids.has(e.id));
}
