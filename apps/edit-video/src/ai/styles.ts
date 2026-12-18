/**
 * Mẫu phong cách tranh cho `styleImage`. Véc-tơ phong cách (100 số) của từng mẫu nằm trong
 * `modules/ai-vision/android/src/main/assets/ai-vision/styles.json`, tính sẵn bằng mạng dự đoán Magenta từ:
 * - tranh thuộc phạm vi công cộng (tác giả mất trên 70 năm, tranh in trước 1929): `source` ghi tên tranh;
 * - ảnh nhóm tự vẽ bằng máy (kính màu, pop art, sơn mài, mực tàu): không thuộc bản quyền của ai khác.
 * Ảnh nhỏ xem trước ở `src/ai/style-thumbs/` (`styleThumbs.ts`). Mã `id` phải khớp khoá trong styles.json.
 */
export interface StylePreset {
  id: string;
  /** Tên hiện trên giao diện. */
  name: string;
  /** Nguồn của mẫu: tranh công cộng hoặc tự vẽ. */
  source: string;
}

export const STYLE_PRESETS: readonly StylePreset[] = [
  { id: 'starry-night', name: 'Đêm đầy sao', source: 'Vincent van Gogh, "Đêm đầy sao" (1889), phạm vi công cộng' },
  {
    id: 'great-wave',
    name: 'Sóng lừng',
    source: 'Katsushika Hokusai, "Sóng lừng ngoài khơi Kanagawa" (~1831), phạm vi công cộng',
  },
  { id: 'scream', name: 'Tiếng thét', source: 'Edvard Munch, "Tiếng thét" (1893), phạm vi công cộng' },
  { id: 'kandinsky', name: 'Trừu tượng', source: 'Wassily Kandinsky, "Composition VII" (1913), phạm vi công cộng' },
  { id: 'turner', name: 'Bão biển', source: 'J. M. W. Turner, "Đắm tàu Minotaur" (~1810), phạm vi công cộng' },
  { id: 'udnie', name: 'Lập thể', source: 'Francis Picabia, "Udnie" (1913), phạm vi công cộng' },
  { id: 'matisse', name: 'Dã thú', source: 'Henri Matisse, "Người đàn bà đội mũ" (1905), phạm vi công cộng' },
  { id: 'stained-glass', name: 'Kính màu', source: 'Ảnh tự vẽ bằng máy' },
  { id: 'pop-art', name: 'Pop art', source: 'Ảnh tự vẽ bằng máy' },
  { id: 'lacquer', name: 'Sơn mài', source: 'Ảnh tự vẽ bằng máy' },
  { id: 'ink', name: 'Mực tàu', source: 'Ảnh tự vẽ bằng máy' },
];

export const DEFAULT_STYLE_ID = 'starry-night';

export function findStyle(id: string | undefined): StylePreset | undefined {
  return STYLE_PRESETS.find((s) => s.id === id);
}
