import { solve, type Arrow, type Motion, type Pair, type Prop, type RigPose, type View } from '../lib/rig';

/**
 * Chuyển động minh họa của từng bài: tư thế đầu (a) và cuối (b) của mô hình người, cùng đồ vật (ghế, tường, thảm).
 * Màn tập nội suy qua lại giữa a và b; mũi tên tự sinh từ khớp đổi góc (src/lib/rig.ts).
 * Động tác xoay quanh trục dọc (xoay cổ, xoay thân, xoay cẳng tay) không thấy được trên hình phẳng: dùng `extra` (mũi tên vẽ tay).
 */
export type MotionDef = Motion & { extra?: Arrow[] };

const z: Pair = [0, 0];

/** Tư thế nền. */
const STAND: RigPose = { x: 110, y: 74, t: 0, h: 0, sh: [-6, 6], el: [10, 10], wr: z, hip: [-3, 3], kn: [2, 2], an: z };
const STANDF: RigPose = { x: 110, y: 74, t: 0, h: 0, sh: [8, 8], el: z, wr: z, hip: [4, 4], kn: z, an: z };
const SIT: RigPose = {
  x: 92,
  y: 106,
  t: -4,
  h: 0,
  sh: [10, 14],
  el: [60, 60],
  wr: z,
  hip: [86, 90],
  kn: [86, 90],
  an: z,
};
const LONGSIT: RigPose = { x: 92, y: 126, t: -5, h: 0, sh: [18, 22], el: [8, 8], wr: z, hip: [90, 90], kn: z, an: z };
const SUP: RigPose = { x: 124, y: 127, t: -90, h: 0, sh: z, el: z, wr: z, hip: [45, 45], kn: [90, 90], an: z };
const SUPS: RigPose = { ...SUP, hip: z, kn: z };
const PRONE: RigPose = { x: 92, y: 127, t: 90, h: 0, sh: z, el: z, wr: z, hip: z, kn: z, an: [-80, -80] };
const QUAD: RigPose = {
  x: 86,
  y: 98,
  t: 79,
  h: -10,
  sh: [79, 79],
  el: z,
  wr: [90, 90],
  hip: [79, 79],
  kn: [90, 90],
  an: [-80, -80],
};
/** Nằm nghiêng nhìn từ phía trước (đầu bên trái): s=0 là chân / tay dưới, s=1 trên. */
const SIDE: RigPose = { x: 124, y: 120, t: -90, h: 0, sh: [180, 0], el: z, wr: z, hip: z, kn: z, an: z };
const KNEEL: RigPose = {
  x: 96,
  y: 100,
  t: 0,
  h: 0,
  sh: [0, 0],
  el: [20, 20],
  wr: z,
  hip: [-10, 90],
  kn: [90, 90],
  an: [-80, 0],
};
const FLOORF: RigPose = { x: 110, y: 120, t: 0, h: 0, sh: [20, 20], el: z, wr: z, hip: [60, 60], kn: z, an: z };

type O = Partial<RigPose>;
/**
 * Đổi góc thân mà không nói gì về háng → giữ chân đứng yên (thân xoay quanh hông, chân không xoay theo).
 * Ở hình chính diện, chân trái/phải bù ngược chiều nhau.
 */
function keepLegs(view: View, a: RigPose, b: RigPose, bo: O): RigPose {
  if (bo.t === undefined || bo.hip !== undefined) return b;
  const dt = b.t - a.t;
  const hip: Pair = view === 'side' ? [a.hip[0] + dt, a.hip[1] + dt] : [a.hip[0] - dt, a.hip[1] + dt];
  return { ...b, hip };
}
const m = (view: View, base: RigPose, a: O, b: O, props?: Prop[], extra?: Arrow[]): MotionDef => {
  const A = { ...base, ...a };
  return { view, a: A, b: keepLegs(view, A, { ...A, ...b }, b), props, extra };
};
const side = (base: RigPose, a: O, b: O, props?: Prop[], extra?: Arrow[]) => m('side', base, a, b, props, extra);
const front = (base: RigPose, a: O, b: O, props?: Prop[], extra?: Arrow[]) => m('front', base, a, b, props, extra);

/** Mũi tên vẽ tay quanh đầu (xoay cổ) hay quanh thân (xoay thân), tính từ tư thế. */
function turnAroundHead(p: RigPose, view: View): Arrow {
  const h = solve(p, view).head;
  return { kind: 'arc', cx: h.x, cy: h.y, r: 17, from: 140, to: 220 };
}
function turnAroundChest(p: RigPose, view: View): Arrow {
  const n = solve(p, view).joints.neck;
  return { kind: 'arc', cx: n.x, cy: n.y + 14, r: 22, from: 120, to: 240 };
}
function pressAt(p: RigPose, view: View, joint: string, dy = 1): Arrow {
  const j = solve(p, view).joints[joint];
  return { kind: 'line', x1: j.x, y1: j.y - 22 * dy, x2: j.x, y2: j.y - 8 * dy };
}

const STILL = {};
/** Cầu mông: vai vẫn trên sàn, hông nâng, bàn chân giữ chỗ cũ. */
const BRIDGE: O = { y: 110, t: -114, hip: [-14, -14], kn: [81, 81], sh: [-24, -24] };

export const MOTIONS: Record<string, MotionDef> = {
  // ---- Cổ
  'thu-cam': side(SIT, { h: 0 }, { h: -14 }, ['ghe']),
  'xoay-co': side(SIT, STILL, STILL, ['ghe'], [turnAroundHead(SIT, 'side')]),
  'gian-co-thang': front(STANDF, { h: 0 }, { h: 28, sh: [8, 14] }),
  'nhun-vai': front(STANDF, STILL, STILL, undefined, [
    { kind: 'line', x1: 97, y1: 50, x2: 97, y2: 34 },
    { kind: 'line', x1: 123, y1: 50, x2: 123, y2: 34 },
  ]),
  'nghieng-co': front(STANDF, { h: 0 }, { h: 26 }),
  'cui-ngua-co': side(SIT, { h: 30 }, { h: -25 }, ['ghe']),
  'ep-dau-tay': side(
    SIT,
    { sh: [10, 150], el: [60, 140] },
    STILL,
    ['ghe'],
    [{ kind: 'line', x1: 136, y1: 26, x2: 124, y2: 26 }],
  ),
  'gian-co-nang-vai': side(SIT, { h: 0 }, { h: 38 }, ['ghe']),
  'gat-cam-nam': side(SUP, { h: 0 }, { h: 16 }, ['tham']),
  'xoa-bop-co-gay': side(SIT, { sh: [150, 160], el: [130, 120], h: 8 }, { h: 14 }, ['ghe']),

  // ---- Lưng trên
  'ep-ba-vai': side(SIT, { sh: [10, 14], el: [60, 60] }, { sh: [-22, -18], el: [95, 95] }, ['ghe']),
  'mo-nguc-cua': side(STAND, { x: 120, sh: [90, 90], el: [90, 90], hip: [-6, 14] }, { t: 14 }, ['tuong']),
  'xoay-nguc-nam': front(SIDE, { sh: [180, 90] }, { sh: [180, 170] }, ['tham']),
  'meo-bo': side(QUAD, { h: 10 }, { y: 92, h: -25 }, ['tham']),
  'tay-chu-w': front(STANDF, { sh: [120, 120], el: [60, 60] }, { sh: [60, 60], el: [115, 115] }),
  'thien-than-tuong': front(STANDF, { sh: [60, 60], el: [110, 110] }, { sh: [160, 160], el: [20, 20] }),
  'ngua-lung-ghe': side(SIT, { sh: [160, 160], el: [140, 140] }, { t: -24, h: -15 }, ['ghe']),
  'cheo-thuyen-day': side(LONGSIT, { sh: [90, 90], el: z }, { sh: [-10, -10], el: [95, 95] }, ['tham']),
  'xoay-than-ngoi': side(SIT, { sh: [60, 60], el: [110, 110] }, STILL, ['ghe'], [turnAroundChest(SIT, 'side')]),
  'nang-tay-y': side(PRONE, { sh: [180, 180] }, { sh: [196, 196] }, ['tham']),

  // ---- Thắt lưng
  'nam-ghe-9090': side(SUP, { hip: [90, 90], kn: [90, 90] }, STILL, ['tham']),
  'nam-sap-khuyu': side(
    PRONE,
    { t: 88, sh: [-62, -62], el: [180, 180] },
    { t: 70, sh: [70, 70], el: [90, 90], hip: [-18, -18] },
    ['tham'],
  ),
  'nam-sap-day': side(
    PRONE,
    { t: 88, sh: [-62, -62], el: [180, 180] },
    { t: 35, sh: [35, 35], el: z, wr: [90, 90], hip: [-53, -53] },
    ['tham'],
  ),
  'nghieng-chau': side(SUP, STILL, STILL, ['tham'], [{ kind: 'arc', cx: 124, cy: 127, r: 16, from: 150, to: 210 }]),
  'om-goi-nguc': side(SUP, { sh: [0, 120], el: [0, 40] }, { hip: [45, 120], kn: [90, 125] }, ['tham']),
  'lac-goi': side(SUP, STILL, STILL, ['tham'], [{ kind: 'arc', cx: 150, cy: 104, r: 18, from: 120, to: 240 }]),
  'than-kinh-toa': side(
    SUP,
    { hip: [45, 90], kn: [90, 90], sh: [0, 135], el: [0, 30] },
    { kn: [90, 12], h: -14, an: [0, 20] },
    ['tham'],
  ),
  'chim-cho': side(QUAD, STILL, { sh: [79, 169], hip: [-11, 79], kn: [0, 90] }, ['tham']),
  'cau-mong': side(SUP, STILL, BRIDGE, ['tham']),
  'bo-chet': side(SUP, { hip: [90, 90], kn: [90, 90], sh: [90, 90] }, { hip: [90, 20], kn: [90, 0], sh: [175, 90] }, [
    'tham',
  ]),
  'plank-nghieng-goi': front(SIDE, { sh: [160, 0], el: [70, 0] }, { y: 108, t: -72 }, ['tham']),
  'gap-bung-mcgill': side(SUP, { hip: [0, 45], kn: [0, 90] }, { t: -78 }, ['tham']),
  'gian-hinh-le': side(SUP, STILL, { hip: [100, 78], kn: [100, 125] }, ['tham']),
  'di-bo': side(STAND, { hip: [-15, 20], kn: [5, 15], sh: [20, -20] }, { hip: [20, -15], kn: [15, 5], sh: [-20, 20] }),
  'xoa-bop-lung': side(STAND, { sh: [-40, -40], el: [100, 100] }, { t: -8 }),
  'nghieng-nguoi-dung': front(STANDF, { t: 0 }, { t: 20, sh: [8, -2] }),
  'tu-the-em-be': side(
    QUAD,
    STILL,
    { x: 80, y: 118, t: 100, h: -10, sh: [190, 190], el: z, hip: [160, 160], kn: [150, 150] },
    ['tham'],
  ),
  'gian-dui-sau-khan': side(
    SUP,
    { hip: [45, 0], kn: [90, 0], sh: [0, 120], el: [0, 20] },
    { hip: [45, 78], sh: [0, 160] },
    ['tham'],
  ),
  'ngua-lung-dung': side(STAND, { sh: [-40, -40], el: [95, 95] }, { t: -20, h: -12 }),
  'sieu-nhan': side(PRONE, { sh: [180, 180] }, { sh: [180, 200], hip: [-16, 0] }, ['tham']),
  'cau-mong-buoc': side(SUP, BRIDGE, { hip: [-14, 60], kn: [81, 90] }, ['tham']),
  'ban-le-hong': side(STAND, { sh: [150, 150], el: [140, 140] }, { x: 102, y: 75, t: 45, hip: [40, 46], kn: [18, 18] }),

  // ---- Vai
  'con-lac-vai': side(STAND, { t: 50, sh: [120, 40], el: z, hip: [47, 53] }, { sh: [120, 64] }, ['ban']),
  'truot-tay-tuong': side(STAND, { x: 130, sh: [0, 80], el: [10, 0] }, { sh: [0, 160] }, ['tuong']),
  'gian-sau-vai': front(STANDF, { sh: [-60, 8], el: [120, 0] }, { sh: [-60, -80], el: [120, 0] }),
  'xoay-ngoai-vai': front(STANDF, { sh: [8, 8], el: [0, -80] }, { el: [0, 15] }),
  'gay-nang-tay': side(SUP, { sh: [90, 90] }, { sh: [175, 175] }, ['tham']),
  'xoay-trong-vai-day': front(STANDF, { sh: [8, 8], el: [0, 15] }, { el: [0, -80] }),
  'khan-sau-lung': side(STAND, { sh: [170, -40], el: [140, 110] }, { sh: [175, -30], el: [150, 140] }),
  'dang-tay-ngang': front(STANDF, STILL, { sh: [85, 85] }),
  'ep-tuong-xoay-ngoai': front(
    STANDF,
    { sh: [8, 8], el: [0, 10] },
    STILL,
    ['tuong'],
    [{ kind: 'line', x1: 150, y1: 96, x2: 162, y2: 96 }],
  ),
  'chong-day-tuong': side(
    STAND,
    { x: 116, t: 16, sh: [100, 100], el: z, hip: [14, 18] },
    { x: 124, t: 26, el: [80, 80], hip: [24, 28] },
    ['tuong'],
  ),
  'nang-tay-truoc': side(STAND, STILL, { sh: [-6, 105] }),
  'nang-tay-chu-t': side(PRONE, { sh: [150, 150], el: [20, 20] }, { sh: [168, 168] }, ['tham']),

  // ---- Khuỷu, cổ tay, bàn tay (ngồi, cẳng tay để ngang)
  'gian-duoi-co-tay': side(SIT, { sh: [10, 70], el: [60, 20] }, { wr: [0, -60] }, ['ghe']),
  'gian-gap-co-tay': side(SIT, { sh: [10, 70], el: [60, 20] }, { wr: [0, 60] }, ['ghe']),
  'truot-gan-ngon': side(SIT, { sh: [10, 20], el: [60, 75] }, { wr: [0, 20] }, ['ghe']),
  'vat-khan': side(SIT, { sh: [20, 20], el: [70, 70], wr: [-25, 25] }, { wr: [25, -25] }, ['ghe']),
  'xoay-cang-tay': side(
    SIT,
    { sh: [10, 18], el: [60, 72] },
    STILL,
    ['ghe'],
    [{ kind: 'arc', cx: 140, cy: 74, r: 10, from: 30, to: 300 }],
  ),
  'nghieng-co-tay': side(SIT, { sh: [10, 18], el: [60, 72] }, { wr: [0, -25] }, ['ghe', 'ban']),
  'bop-bong': side(SIT, { sh: [10, 18], el: [60, 72] }, { wr: [0, 15] }, ['ghe']),
  'cham-ngon-cai': side(SIT, { sh: [10, 30], el: [60, 100] }, { wr: [0, 20] }, ['ghe']),
  'duoi-ngon-thun': side(SIT, { sh: [10, 30], el: [60, 100] }, { wr: [0, -20] }, ['ghe']),
  'gap-khuyu-chai': side(STAND, STILL, { el: [10, 135] }),

  // ---- Hông
  'so-mo': front(SIDE, STILL, { hip: [0, 38] }, ['tham']),
  'gian-gap-hong': side(KNEEL, STILL, { x: 106, t: -6 }, ['tham']),
  'nang-chan-nghieng': front(SIDE, STILL, { hip: [0, 32] }, ['tham']),
  'di-ngang-day': front(STANDF, { hip: [6, 6], kn: z }, { x: 118, hip: [6, 22] }),
  'canh-buom': front(FLOORF, { y: 120, hip: [70, 70] }, { hip: [84, 84] }, ['tham']),
  'duoi-hong-dung': side(STAND, { sh: [-6, 60], el: [10, 20] }, { hip: [-3, -30] }, ['ban']),
  'dang-chan-dung': front(STANDF, STILL, { hip: [4, 32] }),
  'gian-mong-ngoi': side(SIT, { hip: [86, 105], kn: [86, 125] }, { t: 24, h: 8 }, ['ghe']),

  // ---- Gối
  'siet-dui': side(LONGSIT, STILL, STILL, ['tham'], [pressAt(LONGSIT, 'side', 'knee1')]),
  'nang-chan-thang': side(SUP, { hip: [45, 0], kn: [90, 0] }, { hip: [45, 45] }, ['tham']),
  'truot-got': side(SUPS, STILL, { hip: [0, 70], kn: [0, 110] }, ['tham']),
  'ngoi-duoi-goi': side(SIT, STILL, { kn: [86, 5] }, ['ghe']),
  'ngoi-dung-ghe': side(
    SIT,
    { sh: [40, 40], el: [20, 20] },
    { x: 100, y: 74, t: 0, hip: [-2, 2], kn: [2, 2], sh: [0, 0], el: [10, 10] },
    ['ghe'],
  ),
  'buoc-bac': side(STAND, STILL, { hip: [-3, 60], kn: [2, 70] }),
  'gian-dui-sau': side(SIT, { hip: [86, 80], kn: [86, 0], an: [0, 20] }, { t: 30, h: 10 }, ['ghe']),
  'ngoi-xom-tuong': side(STAND, { x: 76, t: -2 }, { y: 100, hip: [78, 78], kn: [78, 78] }, ['tuong-trai']),
  'squat-nong': side(
    STAND,
    { sh: [70, 70], el: z },
    { x: 104, y: 79, t: 26, hip: [55, 55], kn: [62, 62], an: [-10, -10] },
  ),
  'co-goi-nam-sap': side(PRONE, STILL, { kn: [0, 110] }, ['tham']),
  'gian-dui-truoc': side(STAND, { sh: [-6, -30], el: [10, 20] }, { hip: [-3, -8], kn: [2, 150] }),
  'xuong-bac': side(STAND, { y: 66 }, { y: 76, hip: [30, 25], kn: [40, 0] }),
  'duoi-goi-cuoi-tam': side(LONGSIT, { kn: [0, 25] }, { kn: [0, 0] }, ['tham']),
  'dap-xe-nam': side(SUP, { hip: [90, 60], kn: [90, 40] }, { hip: [60, 90], kn: [40, 90] }, ['tham']),

  // ---- Cổ chân, bàn chân
  'gian-bap-chan': side(
    STAND,
    { x: 116, t: 8, sh: [85, 85], el: [20, 20], hip: [-24, 16], kn: [0, 24] },
    { t: 16, x: 122 },
    ['tuong'],
  ),
  'gian-bap-chan-gap-goi': side(
    STAND,
    { x: 116, t: 8, sh: [85, 85], el: [20, 20], hip: [-18, 16], kn: [0, 24] },
    { y: 75, kn: [30, 34] },
    ['tuong'],
  ),
  'gian-gan-chan': side(SIT, { kn: [86, 60] }, { an: [0, 25] }, ['ghe']),
  'nhon-got': side(STAND, STILL, { y: 66, an: [-26, -26] }, ['ban']),
  'nhon-got-mot-chan': side(STAND, { kn: [2, 70], hip: [-3, 10] }, { y: 66, an: [-26, 0] }, ['ban']),
  'viet-chu-chan': side(
    SIT,
    { kn: [86, 40] },
    { an: [0, -20] },
    ['ghe'],
    [{ kind: 'arc', cx: 150, cy: 128, r: 12, from: 0, to: 300 }],
  ),
  'lan-chai': side(SIT, { kn: [86, 70] }, { kn: [86, 100] }, ['ghe']),
  'keo-khan-ngon': side(SIT, { an: [0, 10] }, { an: [0, -14] }, ['ghe']),
  'keo-mui-chan': side(LONGSIT, { an: [0, -20] }, { an: [0, 22] }, ['tham']),
  'xoay-co-chan': side(
    LONGSIT,
    { an: [0, -20] },
    { an: [0, 20] },
    ['tham'],
    [{ kind: 'arc', cx: 176, cy: 118, r: 12, from: 0, to: 300 }],
  ),
  'nhat-do-ngon-chan': side(SIT, { an: [0, 8] }, { an: [0, -16] }, ['ghe']),
  'di-bang-got': side(STAND, { hip: [-10, 12], an: [20, 20] }, { hip: [12, -10], an: [30, 30] }),
  'ngam-chan-am': side(SIT, STILL, STILL, ['ghe']),

  // ---- Toàn thân, thăng bằng, hô hấp
  'tho-bung': side(SUP, STILL, STILL, ['tham'], [{ kind: 'line', x1: 104, y1: 102, x2: 104, y2: 90 }]),
  'tho-chum-moi': side(SIT, STILL, STILL, ['ghe'], [{ kind: 'line', x1: 106, y1: 24, x2: 130, y2: 24 }]),
  'tho-suon': front(STANDF, { sh: [30, 30], el: [100, 100] }, STILL, undefined, [
    { kind: 'line', x1: 98, y1: 50, x2: 84, y2: 50 },
    { kind: 'line', x1: 122, y1: 50, x2: 136, y2: 50 },
  ]),
  'ho-co-kiem-soat': side(SIT, STILL, { t: 16, h: 10 }, ['ghe']),
  'dung-mot-chan': side(STAND, { sh: [-6, 30] }, { hip: [-3, 40], kn: [2, 60] }, ['ban']),
  'di-got-mui': side(STAND, { hip: [-8, 8], kn: [4, 4] }, { hip: [8, -8] }, ['ban']),
  'dung-noi-got': side(STAND, { hip: [-6, 6], kn: z }, STILL, ['ban']),
  'di-tai-cho': side(STAND, { sh: [20, -20] }, { hip: [-3, 60], kn: [2, 70], sh: [-20, 20] }),
  'buoc-ngang-ban': front(STANDF, { x: 100 }, { x: 120, hip: [4, 18] }, ['ban']),
  'vuon-nguoi': front(STANDF, STILL, { sh: [172, 172] }),

  // ---- Sàn chậu
  'siet-san-chau': side(SIT, STILL, STILL, ['ghe'], [{ kind: 'line', x1: 92, y1: 118, x2: 92, y2: 100 }]),
  'san-chau-nhanh': side(SIT, STILL, STILL, ['ghe'], [{ kind: 'line', x1: 92, y1: 118, x2: 92, y2: 100 }]),
  'cau-mong-san-chau': side(SUP, STILL, BRIDGE, ['tham']),

  // ---- Hàm, mặt
  'ha-mieng-kiem-soat': side(SIT, STILL, { h: -8 }, ['ghe']),
  'tha-long-ham': side(SIT, { sh: [10, 140], el: [60, 140] }, STILL, ['ghe']),
  'dua-ham-ngang': front(STANDF, STILL, STILL, undefined, [{ kind: 'line', x1: 104, y1: 22, x2: 118, y2: 22 }]),
  'tap-co-mat': front(STANDF, STILL, { h: 0 }),
};
