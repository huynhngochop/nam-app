import React, { memo, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useTheme } from '@nam/ui';
import type { Pose } from './data/types';

/**
 * Hình minh họa tư thế, vẽ bằng nét (vài trăm byte mỗi hình, không ảnh).
 * Hai lớp: thân (đứng yên) và phần đang vận động (màu nhấn). Ở màn tập, lớp vận động lắc qua lại bằng Animated
 * của React Native (chạy trên luồng giao diện, không thêm thư viện). Bật Giảm chuyển động trong máy thì hình đứng yên.
 * Chú thích nằm ngoài hình (chữ thường) để phóng to và đọc được bằng TalkBack.
 */
type Stroke = { stroke: string; strokeWidth: number; strokeLinecap: 'round'; strokeLinejoin: 'round' };
type Draw = {
  still: (p: Stroke, floor: string) => React.ReactNode;
  act: (a: Stroke) => React.ReactNode;
  /** Điểm xoay (hệ tọa độ 220×150) và biên độ của lớp vận động. */
  x: number;
  y: number;
  deg: number;
};

const DRAW: Record<Pose, Draw> = {
  'nam-ngua': {
    still: (p) => (
      <>
        <Circle cx={40} cy={122} r={13} fill="none" {...p} />
        <Line x1={53} y1={128} x2={130} y2={128} {...p} />
        <Line x1={95} y1={128} x2={120} y2={112} {...p} />
      </>
    ),
    act: (a) => <Path d="M130 128 L152 104 L182 128" fill="none" {...a} />,
    x: 130,
    y: 128,
    deg: -18,
  },
  'nam-sap': {
    still: (p) => (
      <>
        <Line x1={130} y1={130} x2={200} y2={132} {...p} />
        <Line x1={64} y1={114} x2={64} y2={138} {...p} />
      </>
    ),
    act: (a) => (
      <>
        <Circle cx={44} cy={104} r={13} fill="none" {...a} />
        <Path d="M56 112 L130 130" fill="none" {...a} />
      </>
    ),
    x: 130,
    y: 130,
    deg: 8,
  },
  bo: {
    still: (p) => (
      <>
        <Line x1={64} y1={82} x2={64} y2={138} {...p} />
        <Path d="M140 82 L140 138 L180 138" fill="none" {...p} />
        <Circle cx={42} cy={74} r={13} fill="none" {...p} />
      </>
    ),
    act: (a) => <Line x1={56} y1={82} x2={140} y2={82} {...a} />,
    x: 98,
    y: 82,
    deg: 6,
  },
  'nam-nghieng': {
    still: (p) => (
      <>
        <Circle cx={40} cy={110} r={13} fill="none" {...p} />
        <Line x1={53} y1={118} x2={128} y2={124} {...p} />
        <Path d="M128 124 L156 104 L176 128" fill="none" {...p} />
      </>
    ),
    act: (a) => <Path d="M128 122 L158 92" fill="none" {...a} />,
    x: 128,
    y: 123,
    deg: -20,
  },
  ngoi: {
    still: (p, floor) => (
      <>
        <Path d="M70 138 L70 100 L120 100 L120 138" fill="none" stroke={floor} strokeWidth={5} />
        <Circle cx={92} cy={30} r={13} fill="none" {...p} />
        <Line x1={92} y1={44} x2={92} y2={96} {...p} />
        <Path d="M92 58 L114 76" fill="none" {...p} />
      </>
    ),
    act: (a) => <Path d="M92 96 L136 96 L150 138" fill="none" {...a} />,
    x: 92,
    y: 96,
    deg: -16,
  },
  tuong: {
    still: (p, floor) => (
      <>
        <Line x1={190} y1={10} x2={190} y2={138} stroke={floor} strokeWidth={6} />
        <Circle cx={120} cy={30} r={13} fill="none" {...p} />
        <Line x1={116} y1={44} x2={104} y2={92} {...p} />
        <Path d="M104 92 L132 138 M104 92 L76 138" fill="none" {...p} />
      </>
    ),
    act: (a) => <Path d="M118 54 L186 48" fill="none" {...a} />,
    x: 118,
    y: 54,
    deg: -10,
  },
  tay: {
    still: (p) => <Path d="M30 90 L120 90" fill="none" {...p} />,
    act: (a) => <Path d="M120 90 L150 76 L168 84 M150 90 L172 94 M148 100 L166 108" fill="none" {...a} />,
    x: 120,
    y: 90,
    deg: -14,
  },
  'ban-chan': {
    still: (p) => <Path d="M70 20 L76 104 L70 124" fill="none" {...p} />,
    act: (a) => <Path d="M76 104 C 90 128, 140 132, 176 120" fill="none" {...a} />,
    x: 76,
    y: 104,
    deg: -12,
  },
  dung: {
    still: (p) => (
      <>
        <Circle cx={110} cy={24} r={13} fill="none" {...p} />
        <Line x1={110} y1={38} x2={110} y2={92} {...p} />
        <Path d="M110 92 L94 138 M110 92 L126 138" fill="none" {...p} />
      </>
    ),
    act: (a) => <Path d="M110 56 L84 82 M110 56 L136 82" fill="none" {...a} />,
    x: 110,
    y: 56,
    deg: -14,
  },
};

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

export const PoseFigure = memo(function PoseFigure({
  pose,
  size = 220,
  animate,
  playing = true,
}: {
  pose: Pose;
  size?: number;
  /** Lớp vận động chuyển động qua lại (màn tập, chi tiết bài). */
  animate?: boolean;
  playing?: boolean;
}) {
  const { c } = useTheme();
  const reduce = useReduceMotion();
  const t = useRef(new Animated.Value(0)).current;
  const d = DRAW[pose] ?? DRAW.dung;
  const run = !!animate && playing && !reduce;
  useEffect(() => {
    if (!run) {
      t.stopAnimation();
      t.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [run, t]);
  const p: Stroke = { stroke: c.ink, strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' };
  const a: Stroke = { ...p, stroke: c.a, strokeWidth: 6 };
  const w = size;
  const h = size * 0.6;
  // viewBox 220×150 vừa khít theo chiều cao (preserveAspectRatio mặc định), căn giữa theo chiều ngang.
  const k = h / 150;
  const ox = (w - 220 * k) / 2;
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${d.deg}deg`] });
  return (
    <View style={{ width: w, height: h }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={w} height={h} viewBox="0 0 220 150">
        <Line x1={10} y1={142} x2={210} y2={142} stroke={c.line} strokeWidth={4} strokeLinecap="round" />
        {d.still(p, c.line)}
      </Svg>
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: w,
          height: h,
          transformOrigin: [ox + d.x * k, d.y * k, 0],
          transform: [{ rotate }],
        }}
      >
        <Svg width={w} height={h} viewBox="0 0 220 150">
          {d.act(a)}
        </Svg>
      </Animated.View>
    </View>
  );
});
