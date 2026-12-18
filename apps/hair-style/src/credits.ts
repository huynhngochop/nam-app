import { HAIR3D, type Hair3D } from './data/hair3d';

export const licenseName = (l: Hair3D['license']) =>
  l === 'CC0-1.0' ? 'CC0 (tự do dùng)' : 'CC BY (ghi công tác giả)';

export type CreditGroup = { author: string; license: Hair3D['license']; styles: string[]; pages: string[] };

/** Gom mẫu 3D theo tác giả và giấy phép, để màn ghi công liệt kê gọn. */
export function creditGroups(): CreditGroup[] {
  const map = new Map<string, CreditGroup>();
  for (const e of Object.values(HAIR3D)) {
    const key = `${e.author}|${e.license}`;
    const g = map.get(key) ?? { author: e.author, license: e.license, styles: [], pages: [] };
    g.styles.push(e.src);
    g.pages.push(e.page);
    map.set(key, g);
  }
  // CC BY trước (bắt buộc ghi công), rồi theo tên tác giả.
  return [...map.values()].sort(
    (a, b) => Number(a.license === 'CC0-1.0') - Number(b.license === 'CC0-1.0') || a.author.localeCompare(b.author),
  );
}
