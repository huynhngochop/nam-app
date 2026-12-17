/**
 * Mô hình người 2D có khớp (hàm thuần, có kiểm thử). Hệ tọa độ hình 220 × 150, mặt đất y = 140.
 *
 * Góc tính bằng độ. Hướng một đoạn chi: 0 = chỉ thẳng xuống, dương = quay về phía trước (sang phải màn hình).
 * - `t` (thân): 0 = đứng thẳng; dương = ngả về trước. Nằm ngửa đầu bên trái: -90; nằm sấp đầu bên phải: 90.
 * - Khớp vai `sh`, háng `hip`: gập ra trước là dương (giơ tay ra trước, co đùi lên).
 * - Khuỷu `el`, cổ tay `wr`: gập là dương. Gối `kn`: gập là dương (cẳng chân ra sau). Cổ chân `an`: kéo mũi chân lên là dương.
 * - `h` (đầu): cúi là dương.
 * Mỗi khớp đôi là [xa, gần] ở hình nghiêng (`side`), [trái màn hình, phải màn hình] ở hình chính diện (`front`).
 * Ở hình chính diện, vai/háng dương = dang ra ngoài.
 */
export type View = 'side' | 'front';
export type Pair = [number, number];
export type RigPose = {
  x: number;
  y: number;
  t: number;
  h: number;
  sh: Pair;
  el: Pair;
  wr: Pair;
  hip: Pair;
  kn: Pair;
  an: Pair;
};
export type Prop = 'ghe' | 'tuong' | 'tuong-trai' | 'tham' | 'ban';
export type Motion = { view: View; a: RigPose; b: RigPose; props?: Prop[] };

export const LEN = {
  torso: 42,
  neck: 6,
  head: 10,
  upper: 26,
  fore: 22,
  hand: 9,
  thigh: 34,
  shin: 32,
  foot: 12,
} as const;

type Pt = { x: number; y: number };
export type Segment = {
  key: string;
  from: Pt;
  to: Pt;
  /** Góc tuyệt đối (độ) của đoạn: để vẽ mũi tên xoay. */
  abs: number;
  width: number;
  /** 0 = phía xa / trái; 1 = phía gần / phải; -1 = thân, đầu. */
  side: -1 | 0 | 1;
};
export type Body = { segments: Segment[]; head: Pt; joints: Record<string, Pt> };

const rad = (d: number) => (d * Math.PI) / 180;
/** Vector đơn vị theo góc chi (0 = xuống, dương về phải). */
const dir = (a: number): Pt => ({ x: Math.sin(rad(a)), y: Math.cos(rad(a)) });
const add = (p: Pt, v: Pt, k: number): Pt => ({ x: p.x + v.x * k, y: p.y + v.y * k });

/** Tính vị trí các đoạn cơ thể từ góc khớp. */
export function solve(p: RigPose, view: View): Body {
  const pelvis = { x: p.x, y: p.y };
  // Hướng "lên" của thân = ngược hướng chi nghỉ.
  const up = dir(180 - p.t);
  const neck = add(pelvis, up, LEN.torso);
  const headC = add(neck, dir(180 - p.t - p.h), LEN.neck + LEN.head);
  const segs: Segment[] = [{ key: 'torso', from: pelvis, to: neck, abs: 180 - p.t, width: 22, side: -1 }];
  // Ngang người (để đặt vai, háng ở hình chính diện).
  const across = dir(90 - p.t);
  const joints: Record<string, Pt> = { pelvis, neck };
  for (const s of [0, 1] as const) {
    const sign = view === 'front' ? (s === 0 ? -1 : 1) : 1;
    const sho = view === 'front' ? add(add(neck, across, sign * 13), up, -4) : add(neck, up, -4);
    const hipP = view === 'front' ? add(pelvis, across, sign * 8) : pelvis;
    const arm = sign * p.sh[s] - p.t;
    const fore = arm + sign * p.el[s];
    const hand = fore + sign * p.wr[s];
    const thigh = sign * p.hip[s] - p.t;
    const shin = thigh - (view === 'front' ? 0 : p.kn[s]);
    const foot = view === 'front' ? shin + sign * 90 : shin + 90 + p.an[s];
    const elbow = add(sho, dir(arm), LEN.upper);
    const wrist = add(elbow, dir(fore), LEN.fore);
    const fingers = add(wrist, dir(hand), LEN.hand);
    const knee = add(hipP, dir(thigh), LEN.thigh);
    const ankle = add(knee, dir(shin), LEN.shin);
    const toe = add(ankle, dir(foot), LEN.foot);
    const side = s as 0 | 1;
    segs.push(
      { key: `thigh${s}`, from: hipP, to: knee, abs: thigh, width: 13, side },
      { key: `shin${s}`, from: knee, to: ankle, abs: shin, width: 10, side },
      { key: `foot${s}`, from: ankle, to: toe, abs: foot, width: 7, side },
      { key: `upper${s}`, from: sho, to: elbow, abs: arm, width: 9, side },
      { key: `fore${s}`, from: elbow, to: wrist, abs: fore, width: 7, side },
      { key: `hand${s}`, from: wrist, to: fingers, abs: hand, width: 6, side },
    );
    Object.assign(joints, {
      [`sho${s}`]: sho,
      [`elbow${s}`]: elbow,
      [`wrist${s}`]: wrist,
      [`hip${s}`]: hipP,
      [`knee${s}`]: knee,
      [`ankle${s}`]: ankle,
    });
  }
  return { segments: segs, head: headC, joints };
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpPair = (a: Pair, b: Pair, k: number): Pair => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

export function mix(a: RigPose, b: RigPose, k: number): RigPose {
  return {
    x: lerp(a.x, b.x, k),
    y: lerp(a.y, b.y, k),
    t: lerp(a.t, b.t, k),
    h: lerp(a.h, b.h, k),
    sh: lerpPair(a.sh, b.sh, k),
    el: lerpPair(a.el, b.el, k),
    wr: lerpPair(a.wr, b.wr, k),
    hip: lerpPair(a.hip, b.hip, k),
    kn: lerpPair(a.kn, b.kn, k),
    an: lerpPair(a.an, b.an, k),
  };
}

/** Đoạn nào đổi hướng trong động tác (tô màu nhấn) — so sánh hai tư thế đầu, cuối. */
export function movingSegments(m: Motion) {
  const A = solve(m.a, m.view).segments;
  const B = solve(m.b, m.view).segments;
  const moved = new Set<string>();
  A.forEach((s, i) => {
    const o = B[i];
    if (Math.abs(s.abs - o.abs) >= 8 || Math.hypot(s.to.x - o.to.x, s.to.y - o.to.y) >= 6) moved.add(s.key);
  });
  return moved;
}

export type Arrow =
  | { kind: 'arc'; cx: number; cy: number; r: number; from: number; to: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number };

/** Khớp → đoạn xa của khớp đó (để vẽ mũi tên xoay quanh khớp). */
const JOINT_OF: Record<string, { joint: string; seg: string }> = {
  upper: { joint: 'sho', seg: 'upper' },
  fore: { joint: 'elbow', seg: 'fore' },
  hand: { joint: 'wrist', seg: 'hand' },
  thigh: { joint: 'hip', seg: 'thigh' },
  shin: { joint: 'knee', seg: 'shin' },
  foot: { joint: 'ankle', seg: 'foot' },
};

/**
 * Mũi tên chỉ hướng cử động: cung quanh khớp có góc đổi ≥ 12°, mũi tên thẳng khi cả người dịch chuyển (nâng hông...).
 * Chỉ lấy khớp ngoài cùng nhất của mỗi chuỗi đang đổi (vd. duỗi gối thì vẽ ở gối, không vẽ thêm ở háng nếu háng đứng yên).
 */
export function arrows(m: Motion, current?: RigPose): Arrow[] {
  const A = solve(m.a, m.view);
  // Tâm mũi tên theo tư thế đang vẽ để mũi tên đi theo khớp khi cả người dịch chuyển.
  const C = current ? solve(current, m.view) : A;
  const B = solve(m.b, m.view);
  const out: Arrow[] = [];
  const diff = (x: number, y: number) => Math.abs(x - y) >= 12;
  const pairs: [keyof RigPose, keyof typeof JOINT_OF][] = [
    ['sh', 'upper'],
    ['el', 'fore'],
    ['wr', 'hand'],
    ['hip', 'thigh'],
    ['kn', 'shin'],
    ['an', 'foot'],
  ];
  for (const s of [0, 1] as const) {
    for (const [k, segName] of pairs) {
      const a = (m.a[k] as Pair)[s];
      const b = (m.b[k] as Pair)[s];
      if (!diff(a, b)) continue;
      const { joint, seg } = JOINT_OF[segName];
      const c = C.joints[`${joint}${s}`];
      const sa = A.segments.find((x) => x.key === `${seg}${s}`)!;
      const sb = B.segments.find((x) => x.key === `${seg}${s}`)!;
      const len = Math.hypot(sa.to.x - sa.from.x, sa.to.y - sa.from.y);
      out.push({ kind: 'arc', cx: c.x, cy: c.y, r: Math.max(12, len * 0.75), from: sa.abs, to: sb.abs });
    }
  }
  if (diff(m.a.t, m.b.t)) {
    const sa = A.segments[0];
    out.push({
      kind: 'arc',
      cx: C.segments[0].from.x,
      cy: C.segments[0].from.y,
      r: LEN.torso * 0.8,
      from: sa.abs,
      to: B.segments[0].abs,
    });
  }
  if (diff(m.a.h, m.b.h)) {
    const n = C.joints.neck;
    out.push({
      kind: 'arc',
      cx: n.x,
      cy: n.y,
      r: LEN.neck + LEN.head + 8,
      from: 180 - m.a.t - m.a.h,
      to: 180 - m.b.t - m.b.h,
    });
  }
  if (Math.hypot(m.a.x - m.b.x, m.a.y - m.b.y) >= 4) {
    const dx = m.b.x - m.a.x;
    const dy = m.b.y - m.a.y;
    out.push({
      kind: 'line',
      x1: m.a.x + dx * 0.1,
      y1: m.a.y + dy * 0.1 + 18,
      x2: m.b.x - dx * 0.1,
      y2: m.b.y - dy * 0.1 + 18,
    });
  }
  return out;
}

/** Điểm trên cung (theo quy ước góc chi) — dùng khi vẽ mũi tên. */
export function arcPoint(cx: number, cy: number, r: number, a: number): Pt {
  return add({ x: cx, y: cy }, dir(a), r);
}

/** Đường SVG của mũi tên (cung hoặc thẳng) và vị trí, hướng đầu mũi tên; `back` = đang quay về nên đảo chiều. */
export function arrowPath(a: Arrow, back: boolean) {
  if (a.kind === 'line') {
    const [x1, y1, x2, y2] = back ? [a.x2, a.y2, a.x1, a.y1] : [a.x1, a.y1, a.x2, a.y2];
    const len = Math.hypot(x2 - x1, y2 - y1) || 1;
    return { d: `M${x1} ${y1} L${x2} ${y2}`, tip: { x: x2, y: y2, ux: (x2 - x1) / len, uy: (y2 - y1) / len } };
  }
  const from = back ? a.to : a.from;
  const to = back ? a.from : a.to;
  const p1 = arcPoint(a.cx, a.cy, a.r, from);
  const p2 = arcPoint(a.cx, a.cy, a.r, to);
  const delta = to - from;
  const large = Math.abs(delta) > 180 ? 1 : 0;
  // Góc chi tăng = ngược chiều kim đồng hồ trên màn hình (SVG sweep 0).
  const sweep = delta > 0 ? 0 : 1;
  const s = Math.sign(delta) || 1;
  const r = (to * Math.PI) / 180;
  return {
    d: `M${p1.x} ${p1.y} A${a.r} ${a.r} 0 ${large} ${sweep} ${p2.x} ${p2.y}`,
    tip: { x: p2.x, y: p2.y, ux: Math.cos(r) * s, uy: -Math.sin(r) * s },
  };
}
