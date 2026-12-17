/** Bỏ dấu tiếng Việt, viết thường (giống `fold` của @nam/core, viết lại để thư mục template không phụ thuộc gói khác). */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}
