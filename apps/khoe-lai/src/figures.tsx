import React, { memo } from 'react';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { useTheme } from '@nam/ui';
import type { Pose } from './data/types';

/**
 * Hình minh họa tư thế, vẽ bằng nét (vài trăm byte mỗi hình, không ảnh).
 * Phần cơ thể đang vận động tô màu nhấn. Chú thích nằm ngoài hình (chữ thường) để phóng to và đọc được bằng TalkBack.
 */
export const PoseFigure = memo(function PoseFigure({ pose, size = 220 }: { pose: Pose; size?: number }) {
  const { c } = useTheme();
  const ink = c.ink;
  const act = c.a;
  const floor = c.line;
  const h = size * 0.6;
  const p = { stroke: ink, strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const a = { ...p, stroke: act, strokeWidth: 6 };
  let body: React.ReactNode;
  switch (pose) {
    case 'nam-ngua':
      body = (
        <>
          <Circle cx={40} cy={122} r={13} fill="none" {...p} />
          <Line x1={53} y1={128} x2={130} y2={128} {...p} />
          <Line x1={95} y1={128} x2={120} y2={112} {...p} />
          <Path d="M130 128 L152 104 L182 128" fill="none" {...a} />
        </>
      );
      break;
    case 'nam-sap':
      body = (
        <>
          <Circle cx={44} cy={104} r={13} fill="none" {...p} />
          <Path d="M56 112 L130 130 L200 132" fill="none" {...a} />
          <Line x1={64} y1={114} x2={64} y2={138} {...p} />
        </>
      );
      break;
    case 'bo':
      body = (
        <>
          <Circle cx={42} cy={74} r={13} fill="none" {...p} />
          <Line x1={56} y1={82} x2={140} y2={82} {...a} />
          <Line x1={64} y1={82} x2={64} y2={138} {...p} />
          <Path d="M140 82 L140 138 L180 138" fill="none" {...p} />
        </>
      );
      break;
    case 'nam-nghieng':
      body = (
        <>
          <Circle cx={40} cy={110} r={13} fill="none" {...p} />
          <Line x1={53} y1={118} x2={128} y2={124} {...p} />
          <Path d="M128 124 L156 104 L176 128" fill="none" {...p} />
          <Path d="M128 122 L158 92" fill="none" {...a} />
        </>
      );
      break;
    case 'ngoi':
      body = (
        <>
          <Path d="M70 138 L70 100 L120 100 L120 138" fill="none" stroke={floor} strokeWidth={5} />
          <Circle cx={92} cy={30} r={13} fill="none" {...p} />
          <Line x1={92} y1={44} x2={92} y2={96} {...p} />
          <Path d="M92 96 L136 96 L150 138" fill="none" {...a} />
          <Path d="M92 58 L114 76" fill="none" {...p} />
        </>
      );
      break;
    case 'tuong':
      body = (
        <>
          <Line x1={190} y1={10} x2={190} y2={138} stroke={floor} strokeWidth={6} />
          <Circle cx={120} cy={30} r={13} fill="none" {...p} />
          <Line x1={116} y1={44} x2={104} y2={92} {...p} />
          <Path d="M118 54 L186 48" fill="none" {...a} />
          <Path d="M104 92 L132 138 M104 92 L76 138" fill="none" {...p} />
        </>
      );
      break;
    case 'tay':
      body = (
        <>
          <Path d="M30 90 L120 90" fill="none" {...p} />
          <Path d="M120 90 L150 76 L168 84 M150 90 L172 94 M148 100 L166 108" fill="none" {...a} />
        </>
      );
      break;
    case 'ban-chan':
      body = (
        <>
          <Path d="M70 20 L76 104" fill="none" {...p} />
          <Path d="M76 104 C 90 128, 140 132, 176 120" fill="none" {...a} />
          <Path d="M76 104 L70 124" fill="none" {...p} />
        </>
      );
      break;
    default:
      body = (
        <>
          <Circle cx={110} cy={24} r={13} fill="none" {...p} />
          <Line x1={110} y1={38} x2={110} y2={92} {...p} />
          <Path d="M110 56 L84 82 M110 56 L136 82" fill="none" {...a} />
          <Path d="M110 92 L94 138 M110 92 L126 138" fill="none" {...p} />
        </>
      );
  }
  return (
    <Svg width={size} height={h} viewBox="0 0 220 150" accessibilityElementsHidden importantForAccessibility="no">
      <Line x1={10} y1={142} x2={210} y2={142} stroke={floor} strokeWidth={4} strokeLinecap="round" />
      {body}
    </Svg>
  );
});
