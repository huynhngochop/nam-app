/**
 * Hiệu ứng âm thanh đóng sẵn (E3): 64 tiếng tổng hợp bằng tools/sfx-gen.py, không phải âm thanh của ai. Hàm thuần, có
 * test; file của từng tiếng ở `sfx.ts` (cần Metro).
 */
import { SFX_GROUPS, SFX_SOUNDS } from './sfxCatalog.gen';

export type SfxGroup = { id: string; label: string };
export type SfxSound = { id: string; name: string; group: string; durationMs: number };

export { SFX_GROUPS, SFX_SOUNDS };

export const SFX_BY_ID = new Map(SFX_SOUNDS.map((x) => [x.id, x]));

/** Tiếng trong một nhóm (null = mọi nhóm), lọc theo chữ không dấu. */
export function sfxIn(group: string | null, query = ''): SfxSound[] {
  const q = fold(query.trim());
  return SFX_SOUNDS.filter((s) => (!group || s.group === group) && (!q || fold(s.name).includes(q)));
}

function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}
