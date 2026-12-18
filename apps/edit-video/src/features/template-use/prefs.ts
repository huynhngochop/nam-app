/** Danh sách mẫu yêu thích và mẫu mới dùng: hàm thuần cho store `useTemplatePrefs` (src/store/projects.ts). */

export const MAX_FAVOURITES = 500;
export const MAX_RECENT = 30;

/** Thêm vào đầu danh sách nếu chưa có, bỏ ra nếu đã có. */
export function toggleId(list: readonly string[], id: string, max = MAX_FAVOURITES): string[] {
  if (list.includes(id)) return list.filter((x) => x !== id);
  return [id, ...list].slice(0, max);
}

/** Đưa mẫu vừa dùng lên đầu, không trùng, giữ tối đa `max`. */
export function pushRecent(list: readonly string[], id: string, max = MAX_RECENT): string[] {
  return [id, ...list.filter((x) => x !== id)].slice(0, max);
}
