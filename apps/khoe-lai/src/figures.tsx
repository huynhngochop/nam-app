import React, { memo, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Polyline, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@nam/ui';
import { MOTIONS } from './data/motions';
import { arrowPath, arrows as arrowsOf, mix, movingSegments, solve, type Prop, type Segment } from './lib/rig';

/**
 * Mô hình người có khớp (src/lib/rig.ts) vẽ bằng SVG, không ảnh:
 * - Người mặc áo (thân, cánh tay) và quần (đùi, cẳng chân); tay chân thuôn dần, khớp bo tròn, có bóng đổ dưới sàn.
 * - Đoạn đang vận động có viền sáng; mũi tên đỏ son chỉ hướng, vệt chấm vẽ đường đi của bàn tay / bàn chân.
 * - Khi tập: hình mờ tư thế bắt đầu phía sau, nhịp "Đưa → Giữ → Về chậm → Thả lỏng" (usePhase), ~30 khung/giây.
 * - Bật Giảm chuyển động: đứng yên ở tư thế cuối, vẫn có mũi tên và vệt đường đi.
 */
const VB_TOP = -24;
const VB_H = 174;
const FRAME_MS = 33;
/** Một chu kỳ: đưa 1,6 s · giữ 0,8 s · về 1,6 s · thả lỏng 0,4 s. */
const T_UP = 1600;
const T_HOLD = 800;
const T_DOWN = 1600;
const T_REST = 400;
const CYCLE = T_UP + T_HOLD + T_DOWN + T_REST;

export type Phase = { k: number; back: boolean; step: 'len' | 'giu' | 've' | 'nghi' };
export const PHASE_LABEL: Record<Phase['step'], string> = {
  len: 'Từ từ đưa',
  giu: 'Giữ',
  ve: 'Về chậm',
  nghi: 'Thả lỏng',
};
const ease = (x: number) => (1 - Math.cos(Math.PI * x)) / 2;

function phaseAt(ms: number): Phase {
  const t = ms % CYCLE;
  if (t < T_UP) return { k: ease(t / T_UP), back: false, step: 'len' };
  if (t < T_UP + T_HOLD) return { k: 1, back: false, step: 'giu' };
  if (t < T_UP + T_HOLD + T_DOWN) return { k: 1 - ease((t - T_UP - T_HOLD) / T_DOWN), back: true, step: 've' };
  return { k: 0, back: true, step: 'nghi' };
}

export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduce)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

const STILL: Phase = { k: 1, back: false, step: 'giu' };

/** Nhịp động tác. Chỉ chạy khi `run`; dừng thì đứng ở tư thế cuối. */
export function usePhase(run: boolean): Phase {
  const [ph, setPh] = useState<Phase>(STILL);
  useEffect(() => {
    if (!run) {
      setPh(STILL);
      return;
    }
    let raf = 0;
    let last = 0;
    const t0 = Date.now();
    const tick = () => {
      const now = Date.now();
      if (now - last >= FRAME_MS) {
        last = now;
        setPh(phaseAt(now - t0));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run]);
  return ph;
}

/** Độ rộng đầu gần / đầu xa của từng loại đoạn (thuôn dần). */
const TAPER: Record<string, [number, number]> = {
  thigh: [15, 11],
  shin: [11, 8],
  foot: [8, 5],
  upper: [10, 8],
  fore: [8, 6],
  hand: [6, 4.5],
};

function limbPath(s: Segment) {
  const [w0, w1] = TAPER[s.key.replace(/\d$/, '')] ?? [s.width, s.width];
  const dx = s.to.x - s.from.x;
  const dy = s.to.y - s.from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const p = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  return {
    d: `M${p(s.from.x + (nx * w0) / 2, s.from.y + (ny * w0) / 2)} L${p(s.to.x + (nx * w1) / 2, s.to.y + (ny * w1) / 2)} L${p(s.to.x - (nx * w1) / 2, s.to.y - (ny * w1) / 2)} L${p(s.from.x - (nx * w0) / 2, s.from.y - (ny * w0) / 2)} Z`,
    r0: w0 / 2,
    r1: w1 / 2,
  };
}

function PropShape({ p, fill, line }: { p: Prop; fill: string; line: string }) {
  switch (p) {
    case 'ghe':
      return (
        <G>
          <Rect x={68} y={108} width={42} height={6} rx={3} fill={fill} />
          <Line x1={72} y1={108} x2={72} y2={66} stroke={line} strokeWidth={5} strokeLinecap="round" />
          <Line x1={73} y1={114} x2={73} y2={140} stroke={line} strokeWidth={4} strokeLinecap="round" />
          <Line x1={105} y1={114} x2={105} y2={140} stroke={line} strokeWidth={4} strokeLinecap="round" />
        </G>
      );
    case 'tuong':
      return <Rect x={192} y={VB_TOP} width={12} height={165} fill={fill} />;
    case 'tuong-trai':
      return <Rect x={16} y={VB_TOP} width={12} height={165} fill={fill} />;
    case 'tham':
      return <Rect x={22} y={136} width={180} height={5} rx={2.5} fill={fill} />;
    case 'ban':
      return (
        <G>
          <Rect x={166} y={66} width={48} height={6} rx={3} fill={fill} />
          <Line x1={208} y1={72} x2={208} y2={140} stroke={line} strokeWidth={4} strokeLinecap="round" />
        </G>
      );
  }
}

type Palette = {
  skin: [string, string];
  shirt: [string, string];
  pants: [string, string];
  hair: string;
  glow: string;
  arrow: string;
  ghost: string;
  prop: string;
  propLine: string;
  stage: [string, string];
};

function usePalette(): Palette {
  const { scheme, c } = useTheme();
  return scheme === 'dark'
    ? {
        skin: ['#a88566', '#c9a37f'],
        shirt: ['#56704a', '#6f8c60'],
        pants: ['#3d322a', '#4f4136'],
        hair: '#2a211b',
        glow: '#f2b15a',
        arrow: '#f08a7c',
        ghost: '#8c7b68',
        prop: '#3a3027',
        propLine: '#5a4a3b',
        stage: [c.surface2, c.surface],
      }
    : {
        skin: ['#cfa57e', '#e6c39f'],
        shirt: ['#7f9c6c', '#9db68a'],
        pants: ['#4b3c30', '#614e3f'],
        hair: '#3a2a20',
        glow: '#e8901f',
        arrow: '#a4342a',
        ghost: '#b9a68f',
        prop: '#e2d3bd',
        propLine: '#c9b597',
        stage: ['#eef3e4', '#f9f4ea'],
      };
}

export const PoseFigure = memo(function PoseFigure({
  id,
  size = 220,
  animate,
  playing = true,
  phase: phaseIn,
  stage,
}: {
  /** Id bài tập (src/data/motions.ts). */
  id: string;
  size?: number;
  /** Hình động có mũi tên, vệt đường đi và hình mờ tư thế đầu (màn tập, chi tiết bài). Không bật: ảnh nhỏ tĩnh. */
  animate?: boolean;
  playing?: boolean;
  /** Nhịp do màn ngoài điều khiển (để đồng bộ chữ hướng dẫn); không truyền thì hình tự chạy. */
  phase?: Phase;
  /** Vẽ nền sân khấu (dải màu nhạt). */
  stage?: boolean;
}) {
  const { c } = useTheme();
  const pal = usePalette();
  const reduce = useReduceMotion();
  const motion = MOTIONS[id];
  const own = usePhase(!phaseIn && !!animate && playing && !reduce && !!motion);
  const ph = phaseIn ?? own;
  const moved = useMemo(() => (motion ? movingSegments(motion) : new Set<string>()), [motion]);
  // Vệt đường đi của đầu mút đang di chuyển (bàn tay, bàn chân), tính một lần.
  const trails = useMemo(() => {
    if (!motion || !animate) return [];
    const keys = [...moved].filter((k) => /hand|foot/.test(k));
    const samples = Array.from({ length: 13 }, (_, i) => solve(mix(motion.a, motion.b, i / 12), motion.view));
    return keys
      .map((k) => samples.map((b) => b.segments.find((s) => s.key === k)!.to))
      .filter((pts) => Math.hypot(pts[0].x - pts[12].x, pts[0].y - pts[12].y) > 12)
      .map((pts) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
  }, [motion, animate, moved]);
  const ghost = useMemo(() => (motion && animate ? solve(motion.a, motion.view) : null), [motion, animate]);
  const w = size;
  const h = (size * VB_H) / 220;
  if (!motion) return <View style={{ width: w, height: h }} />;
  const pose = mix(motion.a, motion.b, ph.k);
  const body = solve(pose, motion.view);
  const arrows = animate ? [...arrowsOf(motion, pose), ...(motion.extra ?? [])] : [];
  const sideView = motion.view === 'side';
  const segs = body.segments;
  const torso = segs[0];
  const limbs = segs.slice(1);
  const colorOf = (key: string, side: number): string => {
    const i = side === 0 ? 0 : 1;
    if (/upper/.test(key)) return pal.shirt[i];
    if (/thigh|shin/.test(key)) return pal.pants[i];
    return pal.skin[i];
  };
  const drawLimb = (s: Segment) => {
    const { d, r0, r1 } = limbPath(s);
    const col = colorOf(s.key, s.side);
    const hot = moved.has(s.key);
    return (
      <G key={s.key}>
        {hot ? (
          <Path d={d} fill="none" stroke={pal.glow} strokeWidth={5} strokeLinejoin="round" opacity={0.55} />
        ) : null}
        <Circle cx={s.from.x} cy={s.from.y} r={r0} fill={col} />
        <Circle cx={s.to.x} cy={s.to.y} r={r1} fill={col} />
        <Path d={d} fill={col} stroke={col} strokeWidth={1} strokeLinejoin="round" />
      </G>
    );
  };
  const far = sideView ? limbs.filter((s) => s.side === 0) : [];
  const near = sideView ? limbs.filter((s) => s.side === 1) : [];
  const legsF = sideView ? [] : limbs.filter((s) => /thigh|shin|foot/.test(s.key));
  const armsF = sideView ? [] : limbs.filter((s) => /upper|fore|hand/.test(s.key));
  // Thân: hình thang bo tròn, ngực rộng hơn hông.
  const tdx = torso.to.x - torso.from.x;
  const tdy = torso.to.y - torso.from.y;
  const tl = Math.hypot(tdx, tdy) || 1;
  const tnx = -tdy / tl;
  const tny = tdx / tl;
  const hipW = sideView ? 9 : 10;
  const chestW = sideView ? 11 : 13;
  const torsoD = `M${torso.from.x + tnx * hipW} ${torso.from.y + tny * hipW} L${torso.to.x + tnx * chestW} ${torso.to.y + tny * chestW} L${torso.to.x - tnx * chestW} ${torso.to.y - tny * chestW} L${torso.from.x - tnx * hipW} ${torso.from.y - tny * hipW} Z`;
  // Đầu: tóc lệch về phía sau gáy, mặt lệch về trước.
  const fwd = ((90 - pose.t - pose.h) * Math.PI) / 180;
  const fx = sideView ? Math.sin(fwd) : 0;
  const fy = sideView ? Math.cos(fwd) : 0;
  const upA = ((180 - pose.t - pose.h) * Math.PI) / 180;
  const upx = Math.sin(upA);
  const upy = Math.cos(upA);
  const hd = body.head;
  const xs = segs.flatMap((s) => [s.from.x, s.to.x]);
  const minX = Math.min(...xs, hd.x);
  const maxX = Math.max(...xs, hd.x);
  return (
    <View style={{ width: w, height: h }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={w} height={h} viewBox={`0 ${VB_TOP} 220 ${VB_H}`}>
        {stage ? (
          <>
            <Defs>
              <LinearGradient id="stage" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={pal.stage[0]} />
                <Stop offset="1" stopColor={pal.stage[1]} />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={VB_TOP} width={220} height={VB_H} fill="url(#stage)" />
          </>
        ) : null}
        <Line x1={8} y1={141.5} x2={212} y2={141.5} stroke={pal.propLine} strokeWidth={2.5} strokeLinecap="round" />
        {(motion.props ?? []).map((p) => (
          <PropShape key={p} p={p} fill={pal.prop} line={pal.propLine} />
        ))}
        <Ellipse cx={(minX + maxX) / 2} cy={142} rx={(maxX - minX) / 2 + 8} ry={3.5} fill="#000000" opacity={0.08} />
        {ghost ? (
          <G opacity={0.28}>
            {ghost.segments.map((s) => (
              <Line
                key={s.key}
                x1={s.from.x}
                y1={s.from.y}
                x2={s.to.x}
                y2={s.to.y}
                stroke={pal.ghost}
                strokeWidth={s.width}
                strokeLinecap="round"
              />
            ))}
            <Circle cx={ghost.head.x} cy={ghost.head.y} r={10} fill={pal.ghost} />
          </G>
        ) : null}
        {trails.map((pts, i) => (
          <Polyline
            key={i}
            points={pts}
            fill="none"
            stroke={pal.arrow}
            strokeWidth={1.6}
            strokeDasharray="1.5 4"
            strokeLinecap="round"
            opacity={0.7}
          />
        ))}
        {far.map(drawLimb)}
        {legsF.map(drawLimb)}
        {moved.has('torso') ? (
          <Path d={torsoD} fill="none" stroke={pal.glow} strokeWidth={9} strokeLinejoin="round" opacity={0.5} />
        ) : null}
        <Path d={torsoD} fill={pal.shirt[1]} stroke={pal.shirt[1]} strokeWidth={6} strokeLinejoin="round" />
        <Circle cx={hd.x - fx * 1.5 + upx * 1.5} cy={hd.y - fy * 1.5 + upy * 1.5} r={10.6} fill={pal.hair} />
        <Circle cx={hd.x + fx * 1.4 - upx * 0.6} cy={hd.y + fy * 1.4 - upy * 0.6} r={9.4} fill={pal.skin[1]} />
        {sideView ? <Circle cx={hd.x + fx * 6} cy={hd.y + fy * 6} r={1.5} fill={c.ink} /> : null}
        {near.map(drawLimb)}
        {armsF.map(drawLimb)}
        {arrows.map((a, i) => {
          const { d, tip } = arrowPath(a, ph.back);
          const nx = -tip.uy;
          const ny = tip.ux;
          const head = `M${tip.x + tip.ux * 5.5} ${tip.y + tip.uy * 5.5} L${tip.x - tip.ux * 3 + nx * 5} ${tip.y - tip.uy * 3 + ny * 5} L${tip.x - tip.ux * 3 - nx * 5} ${tip.y - tip.uy * 3 - ny * 5} Z`;
          return (
            <G key={i}>
              <Path d={d} fill="none" stroke="#ffffff" strokeWidth={5} strokeLinecap="round" opacity={0.7} />
              <Path d={d} fill="none" stroke={pal.arrow} strokeWidth={2.6} strokeLinecap="round" />
              <Path d={head} fill={pal.arrow} stroke="#ffffff" strokeWidth={0.8} />
            </G>
          );
        })}
      </Svg>
    </View>
  );
});
