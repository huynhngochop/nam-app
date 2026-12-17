import React, { memo, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { useTheme } from '@nam/ui';
import { MOTIONS } from './data/motions';
import { arrowPath, arrows as arrowsOf, mix, movingSegments, solve, type Prop } from './lib/rig';

/**
 * Mô hình người có khớp (src/lib/rig.ts), vẽ bằng SVG: thân, đầu và tay chân dạng khối bo tròn, không ảnh.
 * - Đoạn cơ thể đang vận động tô màu xanh lá thuốc; mũi tên đỏ son chỉ hướng cử động (đổi chiều khi động tác quay về).
 * - Hình động chạy ~30 khung/giây chỉ khi đang hiện và đang tập; bật Giảm chuyển động thì đứng yên ở tư thế cuối, vẫn có mũi tên.
 * - Danh sách (ảnh nhỏ) vẽ một lần ở tư thế cuối, không mũi tên.
 */
const VB_TOP = -24;
const VB_H = 174;
const PERIOD = 3600;
const FRAME_MS = 33;

function useReduceMotion() {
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

/** Pha động tác: k 0 → 1 → 0, `back` = đang quay về tư thế đầu. */
function usePhase(run: boolean) {
  const [ph, setPh] = useState({ k: 1, back: false });
  useEffect(() => {
    if (!run) {
      setPh({ k: 1, back: false });
      return;
    }
    let raf = 0;
    let last = 0;
    const t0 = Date.now();
    const tick = () => {
      const now = Date.now();
      if (now - last >= FRAME_MS) {
        last = now;
        const a = (((now - t0) % PERIOD) / PERIOD) * 2 * Math.PI;
        setPh({ k: (1 - Math.cos(a)) / 2, back: Math.sin(a) < 0 });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run]);
  return ph;
}

function PropShape({ p, fill, line }: { p: Prop; fill: string; line: string }) {
  switch (p) {
    case 'ghe':
      return (
        <G>
          <Rect x={68} y={108} width={42} height={6} rx={2} fill={fill} />
          <Line x1={72} y1={108} x2={72} y2={66} stroke={line} strokeWidth={5} strokeLinecap="round" />
          <Line x1={72} y1={114} x2={72} y2={140} stroke={line} strokeWidth={4} />
          <Line x1={106} y1={114} x2={106} y2={140} stroke={line} strokeWidth={4} />
        </G>
      );
    case 'tuong':
      return <Rect x={192} y={VB_TOP} width={10} height={164} fill={fill} />;
    case 'tuong-trai':
      return <Rect x={18} y={VB_TOP} width={10} height={164} fill={fill} />;
    case 'tham':
      return <Rect x={24} y={136} width={176} height={5} rx={2} fill={fill} />;
    case 'ban':
      return (
        <G>
          <Rect x={168} y={66} width={46} height={6} rx={2} fill={fill} />
          <Line x1={208} y1={72} x2={208} y2={140} stroke={line} strokeWidth={4} />
        </G>
      );
  }
}

export const PoseFigure = memo(function PoseFigure({
  id,
  size = 220,
  animate,
  playing = true,
}: {
  /** Id bài tập (src/data/motions.ts). */
  id: string;
  size?: number;
  /** Hình động có mũi tên (màn tập, chi tiết bài). Không bật: ảnh nhỏ tĩnh. */
  animate?: boolean;
  playing?: boolean;
}) {
  const { c, scheme } = useTheme();
  const reduce = useReduceMotion();
  const motion = MOTIONS[id];
  const run = !!animate && playing && !reduce && !!motion;
  const { k, back } = usePhase(run);
  const moved = useMemo(() => (motion ? movingSegments(motion) : new Set<string>()), [motion]);
  const extra = motion?.extra;
  const w = size;
  const h = (size * VB_H) / 220;
  if (!motion) return <View style={{ width: w, height: h }} />;
  const pose = mix(motion.a, motion.b, k);
  const body = solve(pose, motion.view);
  const arrows = animate ? [...arrowsOf(motion, pose), ...(extra ?? [])] : [];
  const dark = scheme === 'dark';
  const skin = dark ? ['#6e5946', '#8c7258'] : ['#b8946d', '#d2b08a'];
  const act = dark ? ['#4f7a45', c.a] : ['#2d5326', c.a];
  const propFill = dark ? '#3a3027' : '#e2d3bd';
  const propLine = dark ? '#5a4a3b' : '#c9b597';
  const arrowCol = dark ? '#f08a7c' : '#a4342a';
  const segs = body.segments;
  const torso = segs[0];
  const limbs = segs.slice(1);
  const drawSeg = (s: (typeof segs)[number]) => (
    <Line
      key={s.key}
      x1={s.from.x}
      y1={s.from.y}
      x2={s.to.x}
      y2={s.to.y}
      stroke={moved.has(s.key) ? act[s.side === 0 ? 0 : 1] : skin[s.side === 0 ? 0 : 1]}
      strokeWidth={s.width}
      strokeLinecap="round"
    />
  );
  const sideView = motion.view === 'side';
  const far = sideView ? limbs.filter((s) => s.side === 0) : [];
  const near = sideView ? limbs.filter((s) => s.side === 1) : [];
  const legsF = sideView ? [] : limbs.filter((s) => /thigh|shin|foot/.test(s.key));
  const armsF = sideView ? [] : limbs.filter((s) => /upper|fore|hand/.test(s.key));
  // Mắt nhỏ cho biết hướng mặt (hình nghiêng).
  const fwd = ((90 - pose.t - pose.h) * Math.PI) / 180;
  const eye = { x: body.head.x + Math.sin(fwd) * 5, y: body.head.y + Math.cos(fwd) * 5 - 2 };
  return (
    <View style={{ width: w, height: h }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={w} height={h} viewBox={`0 ${VB_TOP} 220 ${VB_H}`}>
        <Line x1={10} y1={141} x2={210} y2={141} stroke={propLine} strokeWidth={3} strokeLinecap="round" />
        {(motion.props ?? []).map((p) => (
          <PropShape key={p} p={p} fill={propFill} line={propLine} />
        ))}
        {far.map(drawSeg)}
        {legsF.map(drawSeg)}
        <Line
          x1={torso.from.x}
          y1={torso.from.y}
          x2={torso.to.x}
          y2={torso.to.y}
          stroke={moved.has('torso') ? act[1] : skin[1]}
          strokeWidth={torso.width}
          strokeLinecap="round"
        />
        <Circle cx={body.head.x} cy={body.head.y} r={10.5} fill={skin[1]} />
        {sideView ? <Circle cx={eye.x} cy={eye.y} r={1.6} fill={c.ink} /> : null}
        {near.map(drawSeg)}
        {armsF.map(drawSeg)}
        {arrows.map((a, i) => {
          const { d, tip } = arrowPath(a, back);
          const nx = -tip.uy;
          const ny = tip.ux;
          const head = `M${tip.x + tip.ux * 5} ${tip.y + tip.uy * 5} L${tip.x - tip.ux * 3 + nx * 4.5} ${tip.y - tip.uy * 3 + ny * 4.5} L${tip.x - tip.ux * 3 - nx * 4.5} ${tip.y - tip.uy * 3 - ny * 4.5} Z`;
          return (
            <G key={i}>
              <Path d={d} fill="none" stroke={arrowCol} strokeWidth={2.4} strokeLinecap="round" />
              <Path d={head} fill={arrowCol} />
            </G>
          );
        })}
      </Svg>
    </View>
  );
});
