/**
 * Khung hoá thân: mỗi khung là dữ liệu vector (đường vẽ SVG + màu) trên khung 1080×1920 và một ô mặt. Native
 * (Costume.kt) vẽ nền, lớp sau, mặt người dùng, rồi lớp trước (mũ, tóc, mũ bảo hiểm đè lên mặt). Không có ảnh nào
 * trong APK: toàn bộ khung chỉ vài chục KB mã.
 *
 * Màu 'skin' được thay bằng màu da lấy từ mặt người dùng (resolveSkin) để cổ khớp với mặt.
 */
import {
  circle,
  confetti,
  dots,
  ellipse,
  flower,
  merge,
  poly,
  rect,
  roundRect,
  smooth,
  sparkle,
  star,
  type Pt,
} from './draw';
import type { CostumeScene, FaceSlot, SceneFill, SceneShape } from './types';

const W = 1080;
const H = 1920;
const CX = 540;

/** Ô mặt mặc định: viền mặt (gồm trán) rộng 330, cao 430, cằm ở y ≈ 775. */
const FACE: FaceSlot = { cx: CX, cy: 560, w: 330, h: 430, rotation: 0 };

const lin = (colors: string[], x0 = 0, y0 = 0, x1 = 0, y1 = H, stops?: number[]): SceneFill => ({
  type: 'linear',
  x0,
  y0,
  x1,
  y1,
  colors,
  ...(stops ? { stops } : {}),
});
const rad = (colors: string[], cx: number, cy: number, r: number, stops?: number[]): SceneFill => ({
  type: 'radial',
  cx,
  cy,
  r,
  colors,
  ...(stops ? { stops } : {}),
});

/** Thân người: vai xuôi, cổ áo trũng nhẹ. `sh` là nửa bề ngang vai. */
function torso(sh = 330, top = 950): string {
  const l = CX - sh;
  const r = CX + sh;
  return (
    `M${l} ${H} L${l} 1250 C${l} 1060 ${l + 80} 990 420 ${top} Q${CX} ${top + 60} 660 ${top} ` +
    `C${r - 80} 990 ${r} 1060 ${r} 1250 L${r} ${H} Z`
  );
}

/** Cổ (màu da) và bóng dưới cằm. */
function neck(): SceneShape[] {
  return [
    { d: roundRect(470, 700, 140, 300, 55), fill: 'skin' },
    { d: ellipse(CX, 800, 72, 38), fill: '#000000', opacity: 0.18 },
  ];
}

/** Tóc dài phía sau đầu (khung công chúa, nữ hoàng, nàng tiên cá). */
function longHair(color: string): SceneShape {
  return {
    d: smooth([
      [CX, 300],
      [700, 360],
      [760, 560],
      [790, 820],
      [850, 1080],
      [720, 1120],
      [CX, 1000],
      [360, 1120],
      [230, 1080],
      [290, 820],
      [320, 560],
      [380, 360],
    ]),
    fill: color,
  };
}

function scene(s: Omit<CostumeScene, 'face'> & { face?: Partial<FaceSlot> }): CostumeScene {
  return { ...s, face: { ...FACE, ...s.face } };
}

const SKY_AVOID = { x: 200, y: 250, w: 680, h: 1700 };

// ---------------------------------------------------------------------------------------------

const astronaut = scene({
  id: 'astronaut',
  name: 'Phi hành gia',
  group: 'adventure',
  accent: '#7aa2ff',
  title: 'Bay vào vũ trụ',
  background: rad(['#2b2a6b', '#0b0b25', '#05050f'], CX, 700, 1500),
  back: [
    { d: dots(11, 70, { x: 0, y: 0, w: W, h: H }, 1.5, 4.5, SKY_AVOID), fill: '#ffffff', opacity: 0.9 },
    { d: merge(sparkle(140, 220, 22), sparkle(960, 620, 18), sparkle(110, 1180, 16)), fill: '#fff6c8' },
    { d: circle(880, 300, 120), fill: lin(['#ffb36b', '#e3533a'], 760, 180, 1000, 420) },
    { d: merge(ellipse(880, 300, 200, 42), ellipse(880, 300, 160, 28)), fill: '#f5d0a0', opacity: 0.85, evenOdd: true },
    { d: circle(170, 1500, 70), fill: lin(['#4dd0e1', '#1565c0'], 100, 1430, 240, 1570) },
    { d: torso(350), fill: lin(['#ffffff', '#cfd6e2'], 0, 950, 0, H) },
    {
      d: merge(`M260 1150 C360 1200 420 1210 470 1200`, `M820 1150 C720 1200 660 1210 610 1200`),
      stroke: '#aab3c2',
      strokeWidth: 8,
    },
    { d: roundRect(420, 1230, 240, 170, 26), fill: '#dfe4ec', stroke: '#aab3c2', strokeWidth: 6 },
    { d: circle(475, 1290, 20), fill: '#e63946' },
    { d: circle(540, 1290, 20), fill: '#2a9df4' },
    { d: circle(605, 1290, 20), fill: '#ffd166' },
    { d: roundRect(460, 1340, 160, 26, 13), fill: '#8d99ae' },
    { d: roundRect(250, 1150, 120, 76, 12), fill: '#3a56d4' },
    { d: merge(star(290, 1188, 16, 7), star(335, 1188, 16, 7)), fill: '#ffffff' },
    { d: ellipse(CX, 900, 230, 70), fill: '#b8c0cc' },
    // Lòng mũ tối phía sau mặt.
    { d: ellipse(CX, 575, 215, 268), fill: '#0d1b2a' },
  ],
  front: [
    {
      d: merge(circle(CX, 570, 335), ellipse(CX, 575, 215, 268)),
      fill: lin(['#ffffff', '#d7dde7', '#aeb7c6'], 200, 240, 880, 900),
      stroke: '#8d99ae',
      strokeWidth: 6,
      evenOdd: true,
    },
    { d: `M370 430 C380 360 430 320 490 310 C440 350 410 390 400 450 Z`, fill: '#ffffff', opacity: 0.45 },
    { d: merge(circle(232, 570, 16), circle(848, 570, 16)), fill: '#ff6b6b' },
  ],
});

const superhero = scene({
  id: 'superhero',
  name: 'Siêu anh hùng',
  group: 'adventure',
  accent: '#ffd23f',
  title: 'Siêu anh hùng xuất hiện',
  background: lin(['#5b247a', '#fc6076', '#ff9a44']),
  back: [
    {
      d: merge(
        ...Array.from({ length: 12 }, (_, i) => {
          const a1 = (i * 30 * Math.PI) / 180;
          const a2 = ((i * 30 + 12) * Math.PI) / 180;
          return poly([
            [CX, 560],
            [CX + Math.cos(a1) * 1600, 560 + Math.sin(a1) * 1600],
            [CX + Math.cos(a2) * 1600, 560 + Math.sin(a2) * 1600],
          ]);
        }),
      ),
      fill: '#ffffff',
      opacity: 0.08,
    },
    {
      d: poly([
        [0, H],
        [0, 1420],
        [90, 1420],
        [90, 1300],
        [170, 1300],
        [170, 1480],
        [240, 1480],
        [240, 1360],
        [300, 1360],
        [300, H],
        [780, H],
        [780, 1340],
        [860, 1340],
        [860, 1250],
        [930, 1250],
        [930, 1440],
        [1000, 1440],
        [1000, 1380],
        [W, 1380],
        [W, H],
      ]),
      fill: '#2a1a40',
    },
    {
      d: `M300 960 C160 1300 100 1700 50 ${H} L1030 ${H} C980 1700 920 1300 780 960 Z`,
      fill: lin(['#e63946', '#9d0208'], 0, 960, 0, H),
    },
    { d: torso(320), fill: lin(['#2f6bff', '#1b3fa8'], 0, 950, 0, H) },
    {
      d: poly([
        [CX, 1080],
        [690, 1200],
        [CX, 1360],
        [390, 1200],
      ]),
      fill: '#ffd23f',
      stroke: '#c99700',
      strokeWidth: 8,
    },
    { d: star(CX, 1210, 80, 34), fill: '#e63946' },
    { d: rect(220, 1680, 640, 70), fill: '#ffd23f' },
    { d: roundRect(490, 1670, 100, 90, 14), fill: '#c99700' },
  ],
  front: [],
});

const santa = scene({
  id: 'santa',
  name: 'Ông già Noel',
  group: 'holiday',
  accent: '#e63946',
  title: 'Giáng sinh an lành',
  background: lin(['#0b1d3a', '#1f4e79', '#4a7fb0']),
  back: [
    { d: dots(21, 90, { x: 0, y: 0, w: W, h: 1500 }, 3, 9, SKY_AVOID), fill: '#ffffff', opacity: 0.85 },
    {
      d: merge(
        poly([
          [40, 1500],
          [130, 1200],
          [220, 1500],
        ]),
        poly([
          [60, 1300],
          [130, 1080],
          [200, 1300],
        ]),
        poly([
          [860, 1500],
          [950, 1180],
          [1040, 1500],
        ]),
        poly([
          [880, 1290],
          [950, 1060],
          [1020, 1290],
        ]),
      ),
      fill: '#1b5e20',
    },
    { d: `M0 1560 C300 1480 780 1480 ${W} 1560 L${W} ${H} L0 ${H} Z`, fill: '#eef4fb' },
    ...neck(),
    { d: torso(340), fill: lin(['#e63946', '#a4161a'], 0, 950, 0, H) },
    { d: roundRect(490, 1000, 100, 920, 46), fill: '#fbfbf8' },
    { d: rect(200, 1500, 680, 100), fill: '#1b1b1b' },
    { d: roundRect(470, 1490, 140, 120, 14), fill: '#1b1b1b', stroke: '#ffd166', strokeWidth: 12 },
    {
      d: smooth([
        [330, 1010],
        [430, 940],
        [CX, 990],
        [650, 940],
        [750, 1010],
        [650, 1080],
        [CX, 1050],
        [430, 1080],
      ]),
      fill: '#fbfbf8',
    },
  ],
  front: [
    {
      d: smooth([
        [360, 440],
        [400, 270],
        [520, 180],
        [690, 200],
        [820, 290],
        [880, 380],
        [800, 350],
        [720, 300],
        [720, 440],
      ]),
      fill: lin(['#e63946', '#a4161a'], 360, 180, 880, 440),
    },
    { d: roundRect(330, 375, 420, 100, 50), fill: '#fbfbf8' },
    { d: circle(870, 385, 52), fill: '#fbfbf8' },
  ],
});

const aoDai = scene({
  id: 'ao-dai-tet',
  name: 'Áo dài Tết',
  group: 'holiday',
  accent: '#ffd400',
  title: 'Chúc mừng năm mới',
  background: rad(['#ffcf5c', '#e8492b', '#8f0f1a'], CX, 520, 1500),
  back: [
    { d: `M0 260 C120 240 220 300 330 260 M60 250 C90 180 150 150 200 160`, stroke: '#5d3a1a', strokeWidth: 10 },
    { d: `M${W} 360 C960 330 870 390 760 350 M1010 350 C990 280 930 250 880 260`, stroke: '#5d3a1a', strokeWidth: 10 },
    {
      d: merge(
        flower(90, 240, 46),
        flower(230, 280, 40),
        flower(310, 250, 30),
        flower(940, 330, 46),
        flower(820, 360, 38),
      ),
      fill: '#ffd400',
    },
    {
      d: merge(
        circle(90, 240, 12),
        circle(230, 280, 10),
        circle(310, 250, 8),
        circle(940, 330, 12),
        circle(820, 360, 10),
      ),
      fill: '#ff8c00',
    },
    { d: merge(`M150 0 L150 520`, `M930 0 L930 700`), stroke: '#ffd166', strokeWidth: 4 },
    {
      d: merge(ellipse(150, 600, 85, 100), ellipse(930, 780, 85, 100)),
      fill: lin(['#ff4d4d', '#b30000'], 0, 500, 0, 880),
    },
    {
      d: merge(rect(110, 495, 80, 20), rect(110, 690, 80, 20), rect(890, 675, 80, 20), rect(890, 870, 80, 20)),
      fill: '#ffd166',
    },
    { d: merge(`M150 710 L150 790`, `M930 890 L930 970`), stroke: '#ffd166', strokeWidth: 6 },
    ...neck(),
    { d: torso(300), fill: lin(['#e5383b', '#a4161a'], 0, 950, 0, H) },
    {
      d: merge(flower(360, 1300, 34), flower(720, 1420, 30), flower(420, 1620, 28), flower(680, 1760, 34)),
      fill: '#ffd166',
      opacity: 0.9,
    },
    { d: `M600 960 C640 1050 700 1110 820 1160`, stroke: '#ffd166', strokeWidth: 8 },
    { d: merge(circle(640, 1040, 9), circle(690, 1095, 9), circle(750, 1135, 9)), fill: '#ffd166' },
    { d: roundRect(455, 880, 170, 110, 24), fill: '#d62828', stroke: '#ffd166', strokeWidth: 8 },
  ],
  front: [
    {
      d: merge(ellipse(CX, 385, 210, 78), ellipse(CX, 400, 150, 40)),
      fill: lin(['#ffd166', '#e09f3e'], 330, 310, 750, 460),
      stroke: '#b5651d',
      strokeWidth: 6,
      evenOdd: true,
    },
    {
      d: merge(`M360 360 C460 330 620 330 720 360`, `M350 405 C460 440 620 440 730 405`),
      stroke: '#d62828',
      strokeWidth: 6,
    },
  ],
});

const chef = scene({
  id: 'chef',
  name: 'Đầu bếp',
  group: 'job',
  accent: '#e63946',
  title: 'Vua đầu bếp',
  background: lin(['#f6efe6', '#e9dccb']),
  back: [
    {
      d: merge(
        ...Array.from({ length: 9 }, (_, i) => `M0 ${i * 220 + 80} L${W} ${i * 220 + 80}`),
        ...Array.from({ length: 6 }, (_, i) => `M${i * 220 + 30} 0 L${i * 220 + 30} ${H}`),
      ),
      stroke: '#d6c6b0',
      strokeWidth: 5,
    },
    { d: merge(circle(150, 1500, 60), circle(930, 1450, 70)), fill: '#f4a261', opacity: 0.5 },
    ...neck(),
    { d: torso(330), fill: '#ffffff', stroke: '#dcdcdc', strokeWidth: 6 },
    { d: `M420 950 L620 1950`, stroke: '#e5e5e5', strokeWidth: 6 },
    {
      d: merge(
        circle(470, 1200, 16),
        circle(470, 1350, 16),
        circle(470, 1500, 16),
        circle(640, 1200, 16),
        circle(640, 1350, 16),
        circle(640, 1500, 16),
      ),
      fill: '#2b2d42',
    },
    {
      d: poly([
        [450, 935],
        [630, 935],
        [CX, 1040],
      ]),
      fill: '#e63946',
    },
  ],
  front: [
    {
      d: merge(circle(440, 250, 92), circle(CX, 200, 115), circle(640, 250, 92), roundRect(395, 240, 290, 170, 20)),
      fill: '#ffffff',
      stroke: '#e3e3e3',
      strokeWidth: 6,
    },
    { d: roundRect(380, 365, 320, 75, 18), fill: '#ffffff', stroke: '#d0d0d0', strokeWidth: 6 },
  ],
});

const doctor = scene({
  id: 'doctor',
  name: 'Bác sĩ',
  group: 'job',
  accent: '#2a9d8f',
  title: 'Bác sĩ tương lai',
  background: lin(['#e0f7f4', '#a8dadc']),
  back: [
    { d: merge(rect(870, 160, 60, 180), rect(810, 220, 180, 60)), fill: '#2a9d8f', opacity: 0.25 },
    { d: merge(rect(120, 1300, 40, 120), rect(80, 1340, 120, 40)), fill: '#2a9d8f', opacity: 0.18 },
    ...neck(),
    { d: torso(330), fill: '#3a7ca5' },
    {
      d: `M210 ${H} L210 1250 C210 1060 290 990 420 950 L500 1160 L470 ${H} Z`,
      fill: '#ffffff',
      stroke: '#d9e2ec',
      strokeWidth: 5,
    },
    {
      d: `M870 ${H} L870 1250 C870 1060 790 990 660 950 L580 1160 L610 ${H} Z`,
      fill: '#ffffff',
      stroke: '#d9e2ec',
      strokeWidth: 5,
    },
    { d: `M450 950 C410 1110 460 1260 ${CX} 1270 C620 1260 670 1110 630 950`, stroke: '#4a4e69', strokeWidth: 12 },
    { d: circle(CX, 1310, 38), fill: '#c0c6cf', stroke: '#4a4e69', strokeWidth: 8 },
    { d: roundRect(660, 1320, 130, 150, 12), fill: '#f1f5f9', stroke: '#c9d4df', strokeWidth: 5 },
    { d: merge(rect(690, 1290, 14, 80), rect(720, 1300, 14, 70)), fill: '#264653' },
    { d: roundRect(270, 1300, 150, 50, 10), fill: '#2a9d8f' },
  ],
  front: [],
});

const graduate = scene({
  id: 'graduate',
  name: 'Tân cử nhân',
  group: 'job',
  accent: '#f1c40f',
  title: 'Ngày tốt nghiệp',
  background: lin(['#1e3c72', '#2a5298', '#4facfe']),
  back: [
    ...confetti(31, 120, ['#f1c40f', '#ff6b6b', '#4ecdc4', '#ffffff']),
    ...neck(),
    { d: torso(340), fill: lin(['#2b2b3d', '#111118'], 0, 950, 0, H) },
    { d: `M420 950 L470 ${H} L380 ${H} L330 990 Z`, fill: '#f1c40f' },
    { d: `M660 950 L610 ${H} L700 ${H} L750 990 Z`, fill: '#f1c40f' },
    {
      d: poly([
        [430, 940],
        [650, 940],
        [CX, 1080],
      ]),
      fill: '#ffffff',
    },
  ],
  front: [
    { d: `M395 355 L395 450 C470 485 610 485 685 450 L685 355 Z`, fill: '#2b2b3d' },
    {
      d: poly([
        [290, 330],
        [CX, 240],
        [790, 330],
        [CX, 420],
      ]),
      fill: lin(['#3a3a52', '#15151f'], 290, 240, 790, 420),
    },
    { d: `M${CX} 330 L770 370 L770 480`, stroke: '#f1c40f', strokeWidth: 8 },
    { d: roundRect(752, 470, 36, 70, 12), fill: '#f1c40f' },
    { d: circle(CX, 330, 14), fill: '#f1c40f' },
  ],
});

const king = scene({
  id: 'king',
  name: 'Nhà vua',
  group: 'fairy',
  accent: '#ffd166',
  title: 'Bệ hạ giá lâm',
  background: rad(['#7b2ff7', '#3c0d6e', '#1a0533'], CX, 600, 1500),
  back: [
    {
      d: merge(
        ...Array.from({ length: 16 }, (_, i) => {
          const a1 = ((i * 22.5 - 4) * Math.PI) / 180;
          const a2 = ((i * 22.5 + 4) * Math.PI) / 180;
          return poly([
            [CX, 560],
            [CX + Math.cos(a1) * 1500, 560 + Math.sin(a1) * 1500],
            [CX + Math.cos(a2) * 1500, 560 + Math.sin(a2) * 1500],
          ]);
        }),
      ),
      fill: '#ffd166',
      opacity: 0.12,
    },
    ...neck(),
    { d: torso(350), fill: lin(['#c1121f', '#780000'], 0, 950, 0, H) },
    {
      d: smooth([
        [190, 1180],
        [300, 980],
        [CX, 1020],
        [780, 980],
        [890, 1180],
        [760, 1150],
        [CX, 1110],
        [320, 1150],
      ]),
      fill: '#fdfdfd',
    },
    {
      d: merge(
        ellipse(300, 1080, 8, 14),
        ellipse(400, 1060, 8, 14),
        ellipse(680, 1060, 8, 14),
        ellipse(780, 1080, 8, 14),
        ellipse(CX, 1070, 8, 14),
      ),
      fill: '#111111',
    },
    { d: `M380 1110 C440 1300 640 1300 700 1110`, stroke: '#ffd166', strokeWidth: 12 },
    { d: circle(CX, 1300, 46), fill: '#ffd166', stroke: '#b8860b', strokeWidth: 8 },
    { d: circle(CX, 1300, 18), fill: '#e63946' },
  ],
  front: [
    {
      d: poly([
        [370, 440],
        [345, 240],
        [440, 330],
        [490, 200],
        [CX, 310],
        [590, 200],
        [640, 330],
        [735, 240],
        [710, 440],
      ]),
      fill: lin(['#ffe08a', '#e0a400', '#b8860b'], 345, 200, 735, 440),
      stroke: '#8a6200',
      strokeWidth: 6,
    },
    { d: roundRect(365, 400, 350, 50, 10), fill: '#e0a400', stroke: '#8a6200', strokeWidth: 6 },
    {
      d: merge(circle(345, 240, 18), circle(490, 200, 18), circle(590, 200, 18), circle(735, 240, 18)),
      fill: '#fff3c4',
    },
    { d: circle(CX, 425, 18), fill: '#e63946' },
    { d: merge(circle(450, 425, 13), circle(630, 425, 13)), fill: '#2a9df4' },
  ],
});

const queen = scene({
  id: 'queen',
  name: 'Nữ hoàng',
  group: 'fairy',
  accent: '#ff9ecb',
  title: 'Nữ hoàng xinh đẹp',
  background: rad(['#ffb6c1', '#c2185b', '#4a0024'], CX, 600, 1500),
  back: [
    {
      d: merge(
        sparkle(160, 300, 26),
        sparkle(920, 420, 22),
        sparkle(130, 1000, 18),
        sparkle(960, 1150, 24),
        sparkle(240, 1600, 16),
      ),
      fill: '#fff0f6',
    },
    longHair('#3b2314'),
    ...neck(),
    { d: torso(320), fill: lin(['#8e24aa', '#4a148c'], 0, 950, 0, H) },
    { d: `M300 1020 Q${CX} 1180 780 1020`, stroke: '#ffd166', strokeWidth: 14 },
    {
      d: merge(
        ...Array.from({ length: 13 }, (_, i) => {
          const tt = i / 12;
          const x = 400 + 280 * tt;
          const y = 960 + Math.sin(tt * Math.PI) * 110;
          return circle(x, y, 13);
        }),
      ),
      fill: '#fffaf0',
      stroke: '#e0d6c8',
      strokeWidth: 2,
    },
  ],
  front: [
    {
      d: `M390 420 C420 330 470 300 ${CX} 230 C610 300 660 330 690 420 C620 395 460 395 390 420 Z`,
      fill: lin(['#fff7d6', '#ffd166', '#c9a227'], 390, 230, 690, 420),
      stroke: '#a67c00',
      strokeWidth: 5,
    },
    { d: ellipse(CX, 330, 22, 30), fill: '#ff4f9a' },
    { d: merge(circle(455, 370, 11), circle(625, 370, 11)), fill: '#7fdbff' },
  ],
});

const pirate = scene({
  id: 'pirate',
  name: 'Cướp biển',
  group: 'adventure',
  accent: '#f4a261',
  title: 'Thuyền trưởng ra khơi',
  background: lin(['#2c3e50', '#fd8f5c', '#f6d365'], 0, 0, 0, 1300),
  back: [
    { d: circle(820, 1150, 120), fill: '#ffe29a', opacity: 0.9 },
    {
      d: merge(
        `M60 1180 L330 1180 L290 1260 L100 1260 Z`,
        rect(190, 820, 10, 360),
        poly([
          [205, 840],
          [205, 1120],
          [320, 1120],
        ]),
        poly([
          [185, 880],
          [185, 1120],
          [80, 1120],
        ]),
      ),
      fill: '#2b1d14',
    },
    {
      d: `M0 1240 C200 1200 400 1280 ${CX} 1240 C700 1200 900 1280 ${W} 1240 L${W} ${H} L0 ${H} Z`,
      fill: lin(['#1d4e89', '#0b2545'], 0, 1240, 0, H),
    },
    ...neck(),
    { d: torso(330), fill: '#f4ecd8' },
    { d: `M210 ${H} L210 1250 C210 1060 290 990 420 950 L460 1250 L440 ${H} Z`, fill: '#5d3a1a' },
    { d: `M870 ${H} L870 1250 C870 1060 790 990 660 950 L620 1250 L640 ${H} Z`, fill: '#5d3a1a' },
    { d: rect(210, 1560, 660, 90), fill: '#c1121f' },
    {
      d: merge(circle(410, 1110, 10), circle(410, 1250, 10), circle(670, 1110, 10), circle(670, 1250, 10)),
      fill: '#ffd166',
    },
  ],
  front: [
    {
      d: `M290 440 C320 300 430 220 ${CX} 220 C650 220 760 300 790 440 C710 385 620 375 ${CX} 405 C460 375 370 385 290 440 Z`,
      fill: lin(['#3a3a3a', '#111111'], 290, 220, 790, 440),
    },
    { d: `M300 430 C370 385 460 375 ${CX} 400 C620 375 710 385 780 430`, stroke: '#ffd166', strokeWidth: 8 },
    { d: circle(CX, 315, 34), fill: '#f4ecd8' },
    { d: merge(circle(527, 310, 7), circle(553, 310, 7)), fill: '#111111' },
  ],
});

const footballer = scene({
  id: 'footballer',
  name: 'Cầu thủ',
  group: 'sport',
  accent: '#2ec4b6',
  title: 'Siêu sao sân cỏ',
  background: lin(['#0f2027', '#203a43', '#2c5364'], 0, 0, 0, 1250),
  back: [
    { d: merge(circle(120, 160, 40), circle(960, 160, 40)), fill: rad(['#ffffff', '#fff3b0'], 120, 160, 40) },
    { d: merge(circle(120, 160, 120), circle(960, 160, 120)), fill: '#fff3b0', opacity: 0.15 },
    { d: rect(0, 1250, W, 670), fill: '#2d6a4f' },
    { d: merge(rect(0, 1330, W, 90), rect(0, 1510, W, 90), rect(0, 1690, W, 90)), fill: '#40916c' },
    { d: ellipse(CX, 1500, 420, 120), stroke: '#ffffff', strokeWidth: 8, opacity: 0.7 },
    ...neck(),
    { d: torso(320), fill: '#d62828' },
    {
      d: merge(rect(500, 1000, 80, 920), rect(310, 1100, 50, 820), rect(720, 1100, 50, 820)),
      fill: '#ffffff',
      opacity: 0.9,
    },
    {
      d: poly([
        [440, 945],
        [640, 945],
        [CX, 1050],
      ]),
      fill: '#ffffff',
    },
    { d: star(700, 1180, 34, 14), fill: '#ffd166' },
    { d: circle(900, 1790, 110), fill: '#ffffff', stroke: '#222222', strokeWidth: 6 },
    {
      d: merge(
        poly(
          Array.from({ length: 5 }, (_, i): Pt => {
            const a = ((-90 + i * 72) * Math.PI) / 180;
            return [900 + Math.cos(a) * 38, 1790 + Math.sin(a) * 38];
          }),
        ),
        circle(820, 1740, 18),
        circle(975, 1730, 16),
        circle(860, 1880, 14),
      ),
      fill: '#222222',
    },
  ],
  front: [],
});

const ninja = scene({
  id: 'ninja',
  name: 'Ninja',
  group: 'adventure',
  accent: '#c1121f',
  title: 'Ninja bóng đêm',
  background: lin(['#120024', '#3c1361', '#5a189a']),
  back: [
    { d: circle(820, 300, 160), fill: '#fff3c4' },
    { d: merge(circle(770, 260, 28), circle(860, 360, 20)), fill: '#e9d8a6', opacity: 0.6 },
    {
      d: merge(roundRect(60, 0, 46, H, 20), roundRect(150, 200, 40, 1720, 18), roundRect(960, 500, 44, 1420, 20)),
      fill: '#2d6a4f',
    },
    {
      d: merge(
        ...[300, 700, 1100, 1500].map((y) => rect(56, y, 54, 10)),
        ...[500, 900, 1300, 1700].map((y) => rect(146, y, 48, 10)),
        ...[800, 1200, 1600].map((y) => rect(956, y, 52, 10)),
      ),
      fill: '#1b4332',
    },
    ...neck(),
    { d: torso(320), fill: '#16161d' },
    { d: merge(`M420 950 L700 1500`, `M660 950 L380 1500`), stroke: '#2f2f3a', strokeWidth: 26 },
    { d: rect(220, 1500, 640, 80), fill: '#3a3a48' },
  ],
  front: [
    { d: roundRect(355, 395, 370, 62, 31), fill: '#c1121f' },
    { d: `M715 405 C800 395 860 440 905 510 L880 530 C840 475 790 455 715 450 Z`, fill: '#c1121f' },
    { d: `M712 430 C790 450 830 520 850 600 L820 605 C805 540 770 485 712 460 Z`, fill: '#9d0208' },
    { d: roundRect(485, 400, 110, 52, 8), fill: '#c0c6cf', stroke: '#6c757d', strokeWidth: 5 },
  ],
});

const mermaid = scene({
  id: 'mermaid',
  name: 'Nàng tiên cá',
  group: 'fairy',
  accent: '#48cae4',
  title: 'Dưới đáy đại dương',
  background: lin(['#48cae4', '#0077b6', '#023e8a']),
  back: [
    {
      d: merge(
        poly([
          [300, 0],
          [420, 0],
          [250, 1400],
          [150, 1400],
        ]),
        poly([
          [700, 0],
          [800, 0],
          [980, 1300],
          [880, 1300],
        ]),
      ),
      fill: '#ffffff',
      opacity: 0.08,
    },
    { d: dots(41, 40, { x: 0, y: 0, w: W, h: H }, 8, 26, SKY_AVOID), stroke: '#ffffff', strokeWidth: 4, opacity: 0.6 },
    {
      d: merge(
        smooth(
          [
            [60, H],
            [30, 1600],
            [100, 1400],
            [60, 1200],
            [120, 1150],
            [150, 1400],
            [110, 1600],
            [140, H],
          ],
          true,
        ),
        smooth(
          [
            [960, H],
            [930, 1650],
            [990, 1450],
            [960, 1300],
            [1020, 1280],
            [1040, 1480],
            [1010, 1700],
            [1040, H],
          ],
          true,
        ),
      ),
      fill: '#2d6a4f',
    },
    longHair('#e76f51'),
    ...neck(),
    { d: torso(310), fill: lin(['#2a9d8f', '#1d6f68'], 0, 950, 0, H) },
    {
      d: merge(
        ...Array.from({ length: 24 }, (_, i) => {
          const col = i % 6;
          const row = Math.floor(i / 6);
          const x = 290 + col * 100 + (row % 2) * 50;
          const y = 1250 + row * 80;
          return `M${x - 40} ${y} Q${x} ${y + 50} ${x + 40} ${y}`;
        }),
      ),
      stroke: '#7ae0d4',
      strokeWidth: 6,
    },
  ],
  front: [
    {
      d: merge(
        `M400 420 L370 330 Q400 300 430 330 Z`,
        `M${CX} 380 L500 260 Q${CX} 230 580 260 Z`,
        `M680 420 L650 330 Q680 300 710 330 Z`,
      ),
      fill: '#ffb4a2',
      stroke: '#e5989b',
      strokeWidth: 5,
    },
    { d: star(760, 440, 40, 16), fill: '#ffd166' },
  ],
});

const firefighter = scene({
  id: 'firefighter',
  name: 'Lính cứu hoả',
  group: 'job',
  accent: '#ff6b35',
  title: 'Người hùng cứu hoả',
  background: rad(['#ffd166', '#ff5f1f', '#5a0e00'], CX, 1500, 1700),
  back: [
    {
      d: merge(
        smooth([
          [0, H],
          [0, 1400],
          [60, 1250],
          [120, 1420],
          [180, 1150],
          [260, 1500],
          [260, H],
        ]),
        smooth([
          [820, H],
          [820, 1450],
          [890, 1200],
          [950, 1380],
          [1010, 1100],
          [W, 1350],
          [W, H],
        ]),
      ),
      fill: '#ff9f1c',
    },
    ...neck(),
    { d: torso(340), fill: lin(['#d4a017', '#8d6708'], 0, 950, 0, H) },
    { d: merge(rect(200, 1450, 680, 60), rect(200, 1680, 680, 60)), fill: '#e9ff70' },
    { d: merge(rect(200, 1470, 680, 20), rect(200, 1700, 680, 20)), fill: '#c0c6cf' },
    { d: `M420 950 L420 1100 L${CX} 1060 L660 1100 L660 950 Z`, fill: '#3d3d3d' },
  ],
  front: [
    {
      d: `M360 450 C360 290 440 215 ${CX} 215 C640 215 720 290 720 450 Z`,
      fill: lin(['#ef233c', '#9d0208'], 360, 215, 720, 450),
    },
    { d: ellipse(CX, 455, 270, 48), fill: '#9d0208' },
    {
      d: poly([
        [CX, 240],
        [600, 270],
        [590, 360],
        [CX, 390],
        [490, 360],
        [480, 270],
      ]),
      fill: '#ffd166',
      stroke: '#b8860b',
      strokeWidth: 5,
    },
    { d: `M${CX} 215 L${CX} 450`, stroke: '#ffffff', strokeWidth: 6, opacity: 0.25 },
  ],
});

const cowboy = scene({
  id: 'cowboy',
  name: 'Cao bồi',
  group: 'adventure',
  accent: '#d9a066',
  title: 'Miền Tây hoang dã',
  background: lin(['#ff7e5f', '#feb47b', '#d9a066'], 0, 0, 0, 1400),
  back: [
    { d: circle(CX, 1150, 200), fill: '#fff1c1', opacity: 0.8 },
    {
      d: merge(
        poly([
          [0, 1300],
          [60, 1120],
          [260, 1120],
          [320, 1300],
        ]),
        poly([
          [760, 1300],
          [830, 1080],
          [1000, 1080],
          [W, 1260],
          [W, 1300],
        ]),
      ),
      fill: '#a0522d',
    },
    { d: rect(0, 1300, W, 620), fill: '#d9a066' },
    {
      d: merge(roundRect(120, 1250, 44, 320, 22), roundRect(70, 1330, 40, 110, 20), roundRect(170, 1300, 40, 120, 20)),
      fill: '#2d6a4f',
    },
    ...neck(),
    { d: torso(330), fill: '#b22222' },
    {
      d: merge(
        ...[300, 380, 460, 620, 700, 780].map((x) => `M${x} 1150 L${x} ${H}`),
        ...[1200, 1300, 1400, 1500, 1600, 1700, 1800].map((y) => `M230 ${y} L850 ${y}`),
      ),
      stroke: '#7a0f0f',
      strokeWidth: 10,
      opacity: 0.55,
    },
    { d: `M210 ${H} L210 1250 C210 1060 290 990 420 950 L440 1300 L400 ${H} Z`, fill: '#6f4518' },
    { d: `M870 ${H} L870 1250 C870 1060 790 990 660 950 L640 1300 L680 ${H} Z`, fill: '#6f4518' },
    {
      d: poly([
        [430, 930],
        [650, 930],
        [CX, 1110],
      ]),
      fill: '#1d3557',
    },
  ],
  front: [
    { d: `M400 420 C395 270 450 215 ${CX} 245 C630 215 685 270 680 420 Z`, fill: '#8b5a2b' },
    { d: rect(398, 375, 284, 40), fill: '#4a2c14' },
    {
      d: smooth([
        [220, 410],
        [300, 450],
        [CX, 470],
        [780, 450],
        [860, 410],
        [880, 440],
        [780, 500],
        [CX, 515],
        [300, 500],
        [200, 440],
      ]),
      fill: '#a0692f',
    },
  ],
});

const princess = scene({
  id: 'princess',
  name: 'Công chúa',
  group: 'fairy',
  accent: '#ff6fb5',
  title: 'Công chúa nhỏ',
  background: lin(['#a6c1ee', '#fbc2eb']),
  back: [
    {
      d: merge(
        rect(40, 1150, 90, 400),
        poly([
          [30, 1150],
          [85, 1040],
          [140, 1150],
        ]),
        rect(950, 1100, 90, 450),
        poly([
          [940, 1100],
          [995, 990],
          [1050, 1100],
        ]),
      ),
      fill: '#ffffff',
      opacity: 0.6,
    },
    {
      d: merge(sparkle(180, 300, 24), sparkle(900, 260, 28), sparkle(960, 800, 18), sparkle(120, 820, 20)),
      fill: '#ffffff',
    },
    longHair('#f2c14e'),
    ...neck(),
    { d: torso(300), fill: lin(['#ff8fc7', '#e0569b'], 0, 950, 0, H) },
    { d: merge(circle(270, 1030, 95), circle(810, 1030, 95)), fill: '#ffb3d9' },
    {
      d: merge(
        ...Array.from({ length: 7 }, (_, i) => circle(420 + i * 40, 990 + Math.sin((i / 6) * Math.PI) * 40, 18)),
      ),
      fill: '#ffffff',
    },
    { d: merge(flower(360, 1450, 30), flower(720, 1600, 30), flower(460, 1780, 26)), fill: '#ffffff', opacity: 0.8 },
  ],
  front: [
    {
      d: poly([
        [420, 410],
        [440, 320],
        [490, 370],
        [CX, 280],
        [590, 370],
        [640, 320],
        [660, 410],
      ]),
      fill: lin(['#ffffff', '#d9d9e8'], 420, 280, 660, 410),
      stroke: '#b0b0c8',
      strokeWidth: 5,
    },
    { d: ellipse(CX, 365, 18, 24), fill: '#ff4f9a' },
  ],
});

const pilot = scene({
  id: 'pilot',
  name: 'Phi công',
  group: 'job',
  accent: '#ffd166',
  title: 'Cơ trưởng xin chào',
  background: lin(['#4ea8de', '#90e0ef', '#e0f6ff']),
  back: [
    {
      d: merge(
        circle(150, 300, 60),
        circle(220, 270, 80),
        circle(300, 310, 60),
        circle(800, 1000, 60),
        circle(880, 960, 80),
        circle(960, 1010, 60),
      ),
      fill: '#ffffff',
    },
    {
      d: merge(
        roundRect(740, 250, 220, 34, 17),
        poly([
          [820, 260],
          [780, 180],
          [810, 180],
          [880, 260],
        ]),
        poly([
          [820, 275],
          [780, 360],
          [810, 360],
          [880, 275],
        ]),
        poly([
          [940, 260],
          [965, 215],
          [980, 215],
          [965, 262],
        ]),
      ),
      fill: '#ffffff',
      stroke: '#8d99ae',
      strokeWidth: 3,
    },
    ...neck(),
    { d: torso(330), fill: '#14213d' },
    {
      d: poly([
        [430, 940],
        [650, 940],
        [CX, 1200],
      ]),
      fill: '#ffffff',
    },
    {
      d: poly([
        [520, 990],
        [560, 990],
        [575, 1180],
        [CX, 1220],
        [505, 1180],
      ]),
      fill: '#1b1b1b',
    },
    { d: merge(roundRect(230, 1020, 150, 40, 8), roundRect(700, 1020, 150, 40, 8)), fill: '#0b132b' },
    {
      d: merge(rect(240, 1030, 130, 6), rect(240, 1045, 130, 6), rect(710, 1030, 130, 6), rect(710, 1045, 130, 6)),
      fill: '#ffd166',
    },
    { d: `M640 1210 C680 1190 740 1190 780 1210 C740 1225 680 1225 640 1210 Z`, fill: '#ffd166' },
  ],
  front: [
    { d: `M350 410 C345 300 440 250 ${CX} 250 C640 250 735 300 730 410 Z`, fill: '#14213d' },
    { d: rect(365, 380, 350, 50), fill: '#0b0b0b' },
    { d: `M380 430 C450 480 630 480 700 430 L690 420 L390 420 Z`, fill: '#111111' },
    { d: `M380 425 C450 455 630 455 700 425`, stroke: '#ffd166', strokeWidth: 5 },
    { d: circle(CX, 345, 26), fill: '#ffd166', stroke: '#b8860b', strokeWidth: 4 },
  ],
});

const knight = scene({
  id: 'knight',
  name: 'Hiệp sĩ',
  group: 'fairy',
  accent: '#90a4ae',
  title: 'Hiệp sĩ dũng cảm',
  background: lin(['#5c677d', '#33415c', '#1b263b']),
  back: [
    {
      d: merge(
        ...Array.from({ length: 12 }, (_, i) => `M0 ${i * 160 + 60} L${W} ${i * 160 + 60}`),
        ...Array.from({ length: 24 }, (_, i) => {
          const row = Math.floor(i / 2);
          const x = (row % 2) * 270 + (i % 2) * 540 + 135;
          return `M${x} ${row * 160 + 60} L${x} ${row * 160 + 220}`;
        }),
      ),
      stroke: '#22304a',
      strokeWidth: 6,
    },
    {
      d: merge(`M60 0 L200 0 L200 600 L130 540 L60 600 Z`, `M880 0 L1020 0 L1020 600 L950 540 L880 600 Z`),
      fill: '#9d0208',
    },
    { d: merge(star(130, 260, 40, 16), star(950, 260, 40, 16)), fill: '#ffd166' },
    { d: torso(350), fill: lin(['#e0e6eb', '#90a4ae', '#607d8b'], 0, 950, 0, H) },
    {
      d: merge(
        `M230 1250 C400 1320 680 1320 850 1250`,
        `M220 1450 C400 1520 680 1520 860 1450`,
        `M${CX} 1000 L${CX} ${H}`,
      ),
      stroke: '#546e7a',
      strokeWidth: 8,
    },
    {
      d: `M440 1300 L640 1300 L640 1500 C640 1580 ${CX} 1640 ${CX} 1640 C${CX} 1640 440 1580 440 1500 Z`,
      fill: '#1d4ed8',
      stroke: '#ffd166',
      strokeWidth: 10,
    },
    { d: rect(520, 1310, 40, 320), fill: '#ffd166' },
    { d: ellipse(CX, 590, 180, 238), fill: '#1b1b1b' },
  ],
  front: [
    {
      d: merge(ellipse(CX, 560, 270, 360), ellipse(CX, 590, 180, 238)),
      fill: lin(['#eceff1', '#b0bec5', '#78909c'], 270, 200, 810, 920),
      stroke: '#455a64',
      strokeWidth: 6,
      evenOdd: true,
    },
    { d: `M${CX} 200 C620 120 720 140 760 60 C700 220 620 230 ${CX} 240 Z`, fill: '#c1121f' },
    {
      d: merge(circle(330, 760, 12), circle(750, 760, 12), circle(310, 600, 12), circle(770, 600, 12)),
      fill: '#607d8b',
    },
  ],
});

/** Mọi khung hoá thân, theo thứ tự hiện trên màn chọn. */
export const COSTUME_SCENES: readonly CostumeScene[] = [
  astronaut,
  superhero,
  aoDai,
  santa,
  king,
  queen,
  princess,
  knight,
  pirate,
  ninja,
  cowboy,
  mermaid,
  footballer,
  chef,
  doctor,
  firefighter,
  pilot,
  graduate,
];

export function findScene(id: string): CostumeScene | undefined {
  return COSTUME_SCENES.find((s) => s.id === id);
}

/** Đổi màu 'skin' thành màu da thật, tối đi một chút ở cổ cho có khối. */
export function resolveSkin(s: CostumeScene, skinHex: string): CostumeScene {
  const skin = /^#[0-9a-f]{6}$/i.test(skinHex) ? skinHex : '#e0b089';
  const fix = (list: SceneShape[]) => list.map((sh) => (sh.fill === 'skin' ? { ...sh, fill: shade(skin, 0.92) } : sh));
  return { ...s, back: fix(s.back), front: fix(s.front) };
}

/** Nhân độ sáng của màu #RRGGBB với k. */
export function shade(hex: string, k: number): string {
  const v = parseInt(hex.slice(1), 16);
  const ch = (sh: number) => Math.max(0, Math.min(255, Math.round(((v >> sh) & 0xff) * k)));
  return `#${[16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, '0')).join('')}`;
}
