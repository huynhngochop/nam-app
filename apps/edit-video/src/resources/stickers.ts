/**
 * 120 nhãn dán vector (đợt 3), 8 nhóm × 15: hình khối, mũi tên, trái tim, lấp lánh, bóng thoại, huy hiệu, khung, vẽ tay.
 * Mỗi nhãn là vài đường SVG (khung 0..100) dựng bằng hàm hình học ngay trong file này, nên gần như không tốn dung lượng
 * và không có ảnh mẫu trong APK. File thuần, chạy được trong test Node.
 *
 * Bộ máy video vẽ `StickerOverlay` từ ảnh PNG, nên khi người dùng chọn, giao diện dựng nhãn ra PNG 512×512 một lần
 * (`src/resources/StickerArt.tsx`, `react-native-svg` toDataURL) rồi lưu ở `document/stickers/<mã>.png`.
 *
 * Kèm 8 kiểu chuyển động lặp cho nhãn dán động (`OverlayLoop`).
 */
import type { OverlayLoop, OverlayLoopType } from '../engine/types';

/** Một nét hoặc một hình của nhãn. Không có fill mà có stroke thì không tô. */
export type StickerPart =
  | {
      d: string;
      fill?: string;
      stroke?: string;
      width?: number;
      /** Xoay quanh tâm khung (50, 50), độ. */
      rotate?: number;
      dash?: string;
    }
  | { text: string; x: number; y: number; size: number; fill: string; stroke?: string };

export type VectorStickerGroup =
  'shapes' | 'arrows' | 'hearts' | 'sparkles' | 'bubbles' | 'badges' | 'frames' | 'doodles';

export interface VectorSticker {
  /** Mã ổn định, dạng `vs-<nhóm>-<số>`. */
  id: string;
  group: VectorStickerGroup;
  name: string;
  parts: readonly StickerPart[];
}

export const VECTOR_STICKER_GROUPS: readonly { id: VectorStickerGroup; name: string }[] = [
  { id: 'shapes', name: 'Hình khối' },
  { id: 'arrows', name: 'Mũi tên' },
  { id: 'hearts', name: 'Trái tim' },
  { id: 'sparkles', name: 'Lấp lánh' },
  { id: 'bubbles', name: 'Bóng thoại' },
  { id: 'badges', name: 'Huy hiệu' },
  { id: 'frames', name: 'Khung' },
  { id: 'doodles', name: 'Vẽ tay' },
];

/* ------------------------------------------------------------------ Hình học (khung 0..100) */

const r1 = (v: number) => Math.round(v * 10) / 10;

function poly(pts: readonly (readonly [number, number])[]): string {
  return `M${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join(' L')} Z`;
}

/** Đa giác đều n cạnh, đỉnh đầu ở trên. */
function regular(n: number, r: number, cx = 50, cy = 50, rot = -90): string {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = ((rot + (360 / n) * i) * Math.PI) / 180;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return poly(pts);
}

/** Ngôi sao n cánh. */
function star(n: number, outer: number, inner: number, cx = 50, cy = 50): string {
  const pts: [number, number][] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = ((-90 + (180 / n) * i) * Math.PI) / 180;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return poly(pts);
}

function circle(r: number, cx = 50, cy = 50): string {
  return `M${r1(cx - r)} ${cy} A${r} ${r} 0 1 0 ${r1(cx + r)} ${cy} A${r} ${r} 0 1 0 ${r1(cx - r)} ${cy} Z`;
}

function rrect(x: number, y: number, w: number, h: number, r: number): string {
  return (
    `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h}` +
    ` H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`
  );
}

/** Trái tim, phóng `s` quanh tâm (50, 50) rồi dời (dx, dy). */
function heart(s = 1, dx = 0, dy = 0): string {
  const P = (x: number, y: number) => `${r1(50 + (x - 50) * s + dx)} ${r1(50 + (y - 50) * s + dy)}`;
  return (
    `M${P(50, 88)} C${P(20, 68)} ${P(6, 50)} ${P(6, 32)} C${P(6, 18)} ${P(17, 8)} ${P(30, 8)}` +
    ` C${P(40, 8)} ${P(47, 14)} ${P(50, 22)} C${P(53, 14)} ${P(60, 8)} ${P(70, 8)}` +
    ` C${P(83, 8)} ${P(94, 18)} ${P(94, 32)} C${P(94, 50)} ${P(80, 68)} ${P(50, 88)} Z`
  );
}

/** Ngôi sao lấp lánh 4 cánh cong. */
function sparkle(r = 45, cx = 50, cy = 50, waist = 0.12): string {
  const w = r * waist;
  return (
    `M${cx} ${cy - r} Q${r1(cx + w)} ${r1(cy - w)} ${cx + r} ${cy} Q${r1(cx + w)} ${r1(cy + w)} ${cx} ${cy + r}` +
    ` Q${r1(cx - w)} ${r1(cy + w)} ${cx - r} ${cy} Q${r1(cx - w)} ${r1(cy - w)} ${cx} ${cy - r} Z`
  );
}

/** Tia toả quanh tâm (n tia, từ bán kính a tới b). */
function rays(n: number, a: number, b: number, cx = 50, cy = 50): string {
  const segs: string[] = [];
  for (let i = 0; i < n; i++) {
    const t = ((360 / n) * i * Math.PI) / 180;
    segs.push(
      `M${r1(cx + a * Math.cos(t))} ${r1(cy + a * Math.sin(t))} L${r1(cx + b * Math.cos(t))} ${r1(cy + b * Math.sin(t))}`,
    );
  }
  return segs.join(' ');
}

const ARROW = 'M8 40 H58 V20 L92 50 L58 80 V60 H8 Z';
const CHECK = 'M18 52 L40 74 L84 28';
const CLOUD =
  'M28 74 C14 74 8 64 10 56 C12 46 22 42 30 44 C30 30 42 22 54 24 C64 26 70 32 72 40 C84 38 92 46 92 56 C92 66 84 74 74 74 Z';

/* ------------------------------------------------------------------ Màu */

const PINK = '#FF4D8D';
const RED = '#FF3B30';
const ORANGE = '#FF8A00';
const YELLOW = '#FFD60A';
const GREEN = '#34C759';
const TEAL = '#2EC4B6';
const BLUE = '#0A84FF';
const PURPLE = '#8E5CF7';
const WHITE = '#FFFFFF';
const BLACK = '#111111';

type Def = [name: string, parts: StickerPart[]];

const fill = (d: string, c: string, extra: Partial<{ stroke: string; width: number; rotate: number }> = {}) => ({
  d,
  fill: c,
  ...extra,
});
const line = (d: string, c: string, width = 6, extra: Partial<{ rotate: number; dash: string }> = {}) => ({
  d,
  stroke: c,
  width,
  ...extra,
});
const txt = (text: string, size: number, color: string, y = 56, stroke?: string): StickerPart => ({
  text,
  x: 50,
  y,
  size,
  fill: color,
  stroke,
});

/* ------------------------------------------------------------------ 8 nhóm × 15 */

const SHAPES: Def[] = [
  ['Tròn', [fill(circle(44), YELLOW)]],
  ['Vuông bo', [fill(rrect(8, 8, 84, 84, 18), BLUE)]],
  ['Tam giác', [fill(regular(3, 48, 50, 58), ORANGE)]],
  ['Thoi', [fill(regular(4, 46), PINK)]],
  ['Ngũ giác', [fill(regular(5, 46), GREEN)]],
  ['Lục giác', [fill(regular(6, 46), TEAL)]],
  ['Bát giác', [fill(regular(8, 46, 50, 50, -67.5), RED)]],
  ['Sao năm cánh', [fill(star(5, 47, 20), YELLOW)]],
  ['Sao sáu cánh', [fill(star(6, 46, 26), PURPLE)]],
  ['Nổ tung', [fill(star(12, 48, 34), ORANGE, { stroke: BLACK, width: 3 })]],
  ['Vòng tròn', [line(circle(40), WHITE, 9)]],
  ['Dấu cộng', [fill('M38 8 H62 V38 H92 V62 H62 V92 H38 V62 H8 V38 H38 Z', RED)]],
  ['Trăng khuyết', [fill('M62 8 A42 42 0 1 0 92 70 A34 34 0 1 1 62 8 Z', YELLOW)]],
  ['Giọt nước', [fill('M50 6 C50 6 18 46 18 64 C18 82 32 94 50 94 C68 94 82 82 82 64 C82 46 50 6 50 6 Z', BLUE)]],
  ['Đám mây', [fill(CLOUD, WHITE)]],
];

const ARROWS: Def[] = [
  ['Mũi tên phải', [fill(ARROW, YELLOW, { stroke: BLACK, width: 3 })]],
  ['Mũi tên trái', [fill(ARROW, YELLOW, { stroke: BLACK, width: 3, rotate: 180 })]],
  ['Mũi tên lên', [fill(ARROW, GREEN, { stroke: BLACK, width: 3, rotate: -90 })]],
  ['Mũi tên xuống', [fill(ARROW, RED, { stroke: BLACK, width: 3, rotate: 90 })]],
  ['Mũi tên chéo', [fill(ARROW, PINK, { stroke: WHITE, width: 3, rotate: -45 })]],
  ['Mũi tên mảnh', [line('M10 50 H86 M66 30 L88 50 L66 70', WHITE, 7)]],
  ['Mũi tên cong', [line('M14 70 C24 30 60 20 80 40 M64 38 L82 42 L80 24', WHITE, 7)]],
  ['Mũi tên vòng', [line('M78 30 A32 32 0 1 0 82 58 M66 28 L80 30 L82 16', BLUE, 8)]],
  ['Hai đầu', [line('M12 50 H88 M28 32 L10 50 L28 68 M72 32 L90 50 L72 68', YELLOW, 7)]],
  ['Mũi nhọn', [line('M30 14 L66 50 L30 86', WHITE, 12), line('M52 14 L88 50 L52 86', PINK, 12)]],
  ['Zíc zắc', [line('M8 70 L30 40 L48 62 L70 30 M58 28 L72 28 L72 42', ORANGE, 7)]],
  ['Vẽ tay', [line('M10 62 C30 58 46 44 60 46 C70 48 74 52 84 44 M72 34 L86 44 L74 56', WHITE, 6)]],
  ['Chỉ vào', [fill('M6 50 L40 16 V36 H94 V64 H40 V84 Z', BLUE, { stroke: WHITE, width: 4 })]],
  ['Mũi tên đôi', [fill('M8 30 L36 50 L8 70 Z M38 30 L66 50 L38 70 Z M68 30 L96 50 L68 70 Z', RED)]],
  ['Chú ý', [fill(regular(3, 44, 50, 56), YELLOW, { stroke: BLACK, width: 4 }), txt('!', 46, BLACK, 74)]],
];

const HEARTS: Def[] = [
  ['Tim đỏ', [fill(heart(), RED)]],
  ['Tim hồng', [fill(heart(), PINK)]],
  ['Tim tím', [fill(heart(), PURPLE)]],
  ['Tim vàng', [fill(heart(), YELLOW)]],
  ['Tim trắng', [fill(heart(), WHITE)]],
  ['Tim viền', [line(heart(0.9), PINK, 7)]],
  ['Tim viền trắng', [line(heart(0.9), WHITE, 6)]],
  ['Đôi tim', [fill(heart(0.62, -16, 8), RED), fill(heart(0.62, 18, -10), PINK)]],
  ['Ba tim', [fill(heart(0.4, -26, 18), PINK), fill(heart(0.48, 0, -6), RED), fill(heart(0.4, 26, 18), PINK)]],
  ['Tim lấp lánh', [fill(heart(0.85, -4, 4), RED), fill(sparkle(16, 80, 18), YELLOW)]],
  ['Tim vỡ', [fill(heart(), RED), line('M50 22 L42 40 L56 52 L44 68 L50 86', WHITE, 4)]],
  ['Bóng bay tim', [fill(heart(0.7, 0, -12), RED), line('M50 70 C44 80 56 86 50 96', WHITE, 3)]],
  ['Tim mũi tên', [fill(heart(0.8), PINK), line('M8 80 L92 18', YELLOW, 5), fill('M92 18 L78 20 L88 30 Z', YELLOW)]],
  ['Huy hiệu tim', [fill(circle(46), WHITE), fill(heart(0.62), RED)]],
  [
    'Tim điểm ảnh',
    [
      fill(
        poly([
          [20, 20],
          [40, 20],
          [40, 26],
          [60, 26],
          [60, 20],
          [80, 20],
          [80, 26],
          [88, 26],
          [88, 50],
          [80, 50],
          [80, 60],
          [70, 60],
          [70, 70],
          [60, 70],
          [60, 80],
          [40, 80],
          [40, 70],
          [30, 70],
          [30, 60],
          [20, 60],
          [20, 50],
          [12, 50],
          [12, 26],
          [20, 26],
        ]),
        RED,
      ),
    ],
  ],
];

const SPARKLES: Def[] = [
  ['Lấp lánh vàng', [fill(sparkle(), YELLOW)]],
  ['Lấp lánh trắng', [fill(sparkle(), WHITE)]],
  ['Lấp lánh hồng', [fill(sparkle(), PINK)]],
  ['Lấp lánh xanh', [fill(sparkle(), TEAL)]],
  [
    'Chùm sao',
    [fill(sparkle(30, 38, 42), YELLOW), fill(sparkle(16, 76, 72), WHITE), fill(sparkle(10, 74, 22), YELLOW)],
  ],
  [
    'Lung linh',
    [fill(sparkle(40, 50, 50, 0.08), WHITE), fill(circle(4, 20, 20), WHITE), fill(circle(3, 82, 80), WHITE)],
  ],
  ['Tia sáng', [line(rays(12, 22, 46), YELLOW, 5)]],
  ['Mặt trời', [fill(circle(20), YELLOW), line(rays(10, 28, 44), ORANGE, 6)]],
  ['Sao băng', [fill(star(5, 18, 8, 72, 28), YELLOW), line('M60 38 L12 86 M52 32 L20 64 M68 46 L36 78', YELLOW, 4)]],
  ['Bùm', [fill(star(16, 48, 32), YELLOW, { stroke: RED, width: 4 }), txt('BÙM', 22, RED, 58)]],
  ['Lấp lánh tám tia', [fill(sparkle(44), YELLOW), fill(sparkle(30, 50, 50, 0.1), WHITE, { rotate: 45 })]],
  [
    'Kim tuyến',
    [
      fill(circle(6, 24, 30), YELLOW),
      fill(circle(4, 60, 18), PINK),
      fill(circle(5, 78, 52), TEAL),
      fill(circle(3, 40, 70), WHITE),
      fill(circle(6, 66, 82), PURPLE),
      fill(sparkle(12, 44, 46), YELLOW),
    ],
  ],
  ['Lấp lánh viền', [line(sparkle(40), WHITE, 4)]],
  [
    'Tia chớp sáng',
    [
      line('M30 10 L38 28 M70 10 L62 28 M10 50 H28 M72 50 H90 M30 90 L38 72 M70 90 L62 72', WHITE, 6),
      fill(sparkle(18), YELLOW),
    ],
  ],
  ['Sao nháy', [fill(star(4, 46, 10), WHITE), fill(star(4, 26, 6), YELLOW, { rotate: 45 })]],
];

const bubble = (color: string, ink: string, text?: string): StickerPart[] => {
  const parts: StickerPart[] = [
    fill(`${rrect(6, 12, 88, 58, 16)} M26 68 L20 92 L46 70 Z`, color, { stroke: ink, width: 3 }),
  ];
  if (text) parts.push(txt(text, text.length > 6 ? 15 : 22, ink, 48));
  return parts;
};

const BUBBLES: Def[] = [
  ['Bóng thoại trắng', bubble(WHITE, BLACK)],
  ['Bóng thoại đen', bubble(BLACK, WHITE)],
  ['Bóng thoại vàng', bubble(YELLOW, BLACK)],
  ['Wow', bubble(WHITE, BLACK, 'WOW!')],
  ['Haha', bubble(YELLOW, BLACK, 'HAHA')],
  ['Xin chào', bubble(WHITE, BLACK, 'Xin chào!')],
  ['Yêu quá', bubble(PINK, WHITE, 'Yêu quá')],
  [
    'Bóng thoại tròn',
    [
      fill(
        'M50 10 C76 10 94 26 94 44 C94 62 76 78 50 78 C44 78 38 77 33 75 L14 90 L20 70 C10 63 6 54 6 44 C6 26 24 10 50 10 Z',
        WHITE,
        { stroke: BLACK, width: 3 },
      ),
    ],
  ],
  [
    'Suy nghĩ',
    [
      fill(CLOUD, WHITE, { stroke: BLACK, width: 3 }),
      fill(circle(6, 26, 86), WHITE, { stroke: BLACK, width: 2 }),
      fill(circle(3.5, 14, 95), WHITE, { stroke: BLACK, width: 2 }),
    ],
  ],
  ['Hét to', [fill(star(14, 48, 34), WHITE, { stroke: BLACK, width: 3 }), txt('Á!', 26, RED, 60)]],
  [
    'Thì thầm',
    [
      fill(rrect(6, 14, 88, 56, 28), WHITE, { stroke: BLACK, width: 3 }),
      { d: `${rrect(10, 18, 80, 48, 24)}`, stroke: BLACK, width: 2, dash: '4 4' },
      fill('M70 68 L80 92 L58 70 Z', WHITE, { stroke: BLACK, width: 3 }),
    ],
  ],
  ['OMG', bubble(PURPLE, WHITE, 'OMG')],
  ['Đúng rồi', bubble(GREEN, WHITE, 'Đúng rồi')],
  ['Hả?', bubble(ORANGE, WHITE, 'HẢ?')],
  [
    'Bình luận',
    [fill(`${rrect(8, 14, 84, 56, 10)} M30 68 L30 88 L50 70 Z`, BLUE), line('M22 32 H78 M22 46 H66', WHITE, 6)],
  ],
];

const seal = (color: string, text: string, ink = WHITE, size = 22): StickerPart[] => [
  fill(star(18, 48, 42), color),
  line(circle(34), ink, 2),
  txt(text, size, ink, 57),
];

const BADGES: Def[] = [
  ['Mới', seal(RED, 'MỚI')],
  ['Hot', seal(ORANGE, 'HOT')],
  ['Giảm giá', seal(PINK, 'SALE')],
  ['Giảm 50%', seal(RED, '-50%', WHITE, 20)],
  ['Top 1', seal(YELLOW, 'TOP 1', BLACK, 18)],
  ['Đã xác minh', [fill(star(12, 46, 40), BLUE), line(CHECK, WHITE, 9)]],
  ['Trực tiếp', [fill(rrect(6, 30, 88, 40, 8), RED), fill(circle(6, 22, 50), WHITE), txt('LIVE', 22, WHITE, 58)]],
  ['Đăng ký', [fill(rrect(4, 30, 92, 40, 10), RED), txt('ĐĂNG KÝ', 16, WHITE, 56)]],
  ['Thích', [fill(rrect(10, 30, 80, 40, 20), BLUE), txt('THÍCH', 18, WHITE, 57)]],
  [
    'Huy chương',
    [
      fill('M32 8 L44 40 L56 40 L68 8 Z', RED),
      fill(circle(26, 50, 64), YELLOW, { stroke: ORANGE, width: 4 }),
      fill(star(5, 14, 6, 50, 64), ORANGE),
    ],
  ],
  [
    'Vương miện',
    [
      fill('M10 74 L16 30 L34 50 L50 20 L66 50 L84 30 L90 74 Z', YELLOW, { stroke: ORANGE, width: 3 }),
      fill(rrect(10, 74, 80, 12, 3), ORANGE),
    ],
  ],
  [
    'Khiên',
    [
      fill('M50 6 L88 18 C88 56 74 80 50 94 C26 80 12 56 12 18 Z', BLUE, { stroke: WHITE, width: 4 }),
      fill(star(5, 20, 9, 50, 48), WHITE),
    ],
  ],
  [
    'Dải băng',
    [
      fill('M4 36 H24 V64 H4 L12 50 Z M96 36 H76 V64 H96 L88 50 Z', RED),
      fill(rrect(16, 28, 68, 34, 4), PINK),
      txt('ƯU ĐÃI', 14, WHITE, 50),
    ],
  ],
  ['Miễn phí', seal(GREEN, 'FREE', WHITE, 20)],
  ['Số 1', [fill(circle(44), PURPLE), line(circle(36), WHITE, 3), txt('Nº1', 28, WHITE, 60)]],
];

const FRAMES: Def[] = [
  ['Khung vuông', [line('M6 6 H94 V94 H6 Z', WHITE, 5)]],
  ['Khung bo góc', [line(rrect(6, 6, 88, 88, 14), WHITE, 5)]],
  ['Khung tròn', [line(circle(44), WHITE, 5)]],
  ['Khung đôi', [line('M4 4 H96 V96 H4 Z', WHITE, 3), line('M12 12 H88 V88 H12 Z', WHITE, 2)]],
  ['Góc khung', [line('M6 26 V6 H26 M74 6 H94 V26 M94 74 V94 H74 M26 94 H6 V74', WHITE, 6)]],
  [
    'Máy quay',
    [
      line('M6 22 V6 H22 M78 6 H94 V22 M94 78 V94 H78 M22 94 H6 V78', WHITE, 4),
      fill(circle(4, 16, 16), RED),
      txt('REC', 9, WHITE, 19),
    ],
  ],
  [
    'Cuộn phim',
    [
      fill('M4 10 H96 V90 H4 Z M14 22 V78 H86 V22 Z', BLACK),
      fill(
        'M6 12 h6 v6 h-6 Z M6 30 h6 v6 h-6 Z M6 48 h6 v6 h-6 Z M6 66 h6 v6 h-6 Z M6 82 h6 v6 h-6 Z M88 12 h6 v6 h-6 Z M88 30 h6 v6 h-6 Z M88 48 h6 v6 h-6 Z M88 66 h6 v6 h-6 Z M88 82 h6 v6 h-6 Z',
        WHITE,
      ),
    ],
  ],
  ['Ảnh lấy liền', [fill('M6 4 H94 V96 H6 Z M14 12 V76 H86 V12 Z', WHITE)]],
  ['Khung nét đứt', [line(rrect(6, 6, 88, 88, 8), WHITE, 4, { dash: '8 6' })]],
  ['Khung tim', [line(heart(1.02), PINK, 6)]],
  ['Khung sao', [line(star(5, 48, 22), YELLOW, 5)]],
  ['Khung neon', [line(rrect(8, 8, 84, 84, 10), PINK, 8), line(rrect(8, 8, 84, 84, 10), WHITE, 2)]],
  ['Khung vòm', [line('M10 94 V40 A40 40 0 0 1 90 40 V94 Z', WHITE, 5)]],
  ['Khung hoa văn', [line(star(24, 47, 42), YELLOW, 3), line(circle(36), YELLOW, 2)]],
  ['Khung màu', [fill('M2 2 H98 V98 H2 Z M10 10 V90 H90 V10 Z', TEAL)]],
];

const DOODLES: Def[] = [
  ['Gạch chân', [line('M6 60 C20 50 34 70 50 58 C64 48 78 66 94 54', YELLOW, 7)]],
  [
    'Lò xo',
    [
      line(
        'M8 50 C14 30 26 30 24 50 C22 70 36 70 40 50 C44 30 56 30 54 50 C52 70 66 70 70 50 C74 30 86 30 92 50',
        WHITE,
        5,
      ),
    ],
  ],
  [
    'Xoắn ốc',
    [
      line(
        'M50 50 C50 44 58 44 58 50 C58 60 44 60 42 50 C40 36 62 34 66 50 C70 68 40 72 34 50 C28 28 70 22 76 50',
        WHITE,
        5,
      ),
    ],
  ],
  ['Vòng khoanh', [line('M70 18 C40 8 10 26 12 52 C14 78 52 88 76 72 C94 60 88 30 62 22', RED, 5)]],
  ['Vương miện vẽ', [line('M14 70 L18 32 L34 50 L50 24 L66 50 L82 32 L86 70 Z', YELLOW, 5)]],
  ['Tia chớp', [fill('M58 4 L18 56 H44 L36 96 L82 40 H56 Z', YELLOW, { stroke: BLACK, width: 3 })]],
  ['Mây vẽ', [line(CLOUD, WHITE, 5)]],
  [
    'Bông hoa',
    [
      fill(
        `${circle(14, 50, 24)} ${circle(14, 76, 44)} ${circle(14, 66, 74)} ${circle(14, 34, 74)} ${circle(14, 24, 44)}`,
        PINK,
      ),
      fill(circle(12), YELLOW),
    ],
  ],
  ['Nốt nhạc', [fill(`${circle(12, 30, 76)} ${circle(12, 74, 66)}`, WHITE), line('M40 76 V20 L84 10 V66', WHITE, 6)]],
  [
    'Mặt cười',
    [
      fill(circle(44), YELLOW, { stroke: BLACK, width: 3 }),
      fill(`${circle(6, 34, 40)} ${circle(6, 66, 40)}`, BLACK),
      line('M28 60 C40 76 60 76 72 60', BLACK, 5),
    ],
  ],
  ['Dấu tích', [line(CHECK, GREEN, 12)]],
  ['Dấu X', [line('M20 20 L80 80 M80 20 L20 80', RED, 12)]],
  ['Chấm than', [fill(rrect(40, 8, 20, 58, 10), RED), fill(circle(10, 50, 84), RED)]],
  ['Chấm hỏi', [line('M30 32 C30 14 70 10 70 32 C70 48 50 48 50 64', BLUE, 11), fill(circle(7, 50, 86), BLUE)]],
  ['Ngôi sao vẽ', [line('M50 8 L60 38 L92 38 L66 58 L76 90 L50 70 L24 90 L34 58 L8 38 L40 38 Z', YELLOW, 5)]],
];

const DEFS: Record<VectorStickerGroup, Def[]> = {
  shapes: SHAPES,
  arrows: ARROWS,
  hearts: HEARTS,
  sparkles: SPARKLES,
  bubbles: BUBBLES,
  badges: BADGES,
  frames: FRAMES,
  doodles: DOODLES,
};

export const VECTOR_STICKERS: readonly VectorSticker[] = VECTOR_STICKER_GROUPS.flatMap((g) =>
  DEFS[g.id].map(([name, parts], i) => ({ id: `vs-${g.id}-${i + 1}`, group: g.id, name, parts })),
);

export function vectorStickersIn(group: VectorStickerGroup): readonly VectorSticker[] {
  return VECTOR_STICKERS.filter((s) => s.group === group);
}

export function findVectorSticker(id: string | undefined): VectorSticker | undefined {
  return id ? VECTOR_STICKERS.find((s) => s.id === id) : undefined;
}

/** Tỉ lệ cỡ mặc định của nhãn vector trên khung (theo bề rộng khung). Khung (frames) phủ gần kín. */
export function vectorStickerWidth(s: VectorSticker): number {
  return s.group === 'frames' ? 0.9 : 0.3;
}

/* ------------------------------------------------------------------ Nhãn dán động (OverlayLoop) */

export interface LoopPreset {
  type: OverlayLoopType;
  name: string;
  /** Mặc định khi chọn. */
  speed: number;
  amount: number;
}

export const LOOP_PRESETS: readonly LoopPreset[] = [
  { type: 'bounce', name: 'Nảy', speed: 1.5, amount: 0.5 },
  { type: 'pulse', name: 'Phập phồng', speed: 1, amount: 0.4 },
  { type: 'spin', name: 'Xoay tròn', speed: 0.5, amount: 1 },
  { type: 'wiggle', name: 'Lắc lư', speed: 2, amount: 0.5 },
  { type: 'float', name: 'Bồng bềnh', speed: 0.5, amount: 0.5 },
  { type: 'swing', name: 'Đung đưa', speed: 1, amount: 0.5 },
  { type: 'heartbeat', name: 'Nhịp tim', speed: 1.2, amount: 0.6 },
  { type: 'blink', name: 'Nhấp nháy', speed: 2, amount: 1 },
];

export const LOOP_SPEED_MIN = 0.25;
export const LOOP_SPEED_MAX = 4;

export function loopPreset(type: OverlayLoopType): LoopPreset {
  return LOOP_PRESETS.find((l) => l.type === type) ?? LOOP_PRESETS[0];
}

/** OverlayLoop mặc định của một kiểu. */
export function defaultLoop(type: OverlayLoopType): OverlayLoop {
  const p = loopPreset(type);
  return { type, speed: p.speed, amount: p.amount };
}
