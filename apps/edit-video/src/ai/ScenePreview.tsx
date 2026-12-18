/**
 * Ảnh xem trước khung hoá thân, vẽ bằng react-native-svg từ chính dữ liệu đường vẽ mà native dùng (không cần ảnh mẫu
 * trong APK). Ô mặt hiện hình bầu dục màu da nhạt.
 */
import React, { memo } from 'react';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { SCENE_HEIGHT, SCENE_WIDTH, type CostumeScene, type SceneFill, type SceneShape } from './types';

const PREVIEW_SKIN = '#e8c39e';

/** '#AARRGGBB' (cách viết của native) → 'rgba(...)'; màu khác giữ nguyên. */
function css(color: string): string {
  if (color === 'skin') return PREVIEW_SKIN;
  if (/^#[0-9a-f]{8}$/i.test(color)) {
    const v = color.slice(1);
    const a = parseInt(v.slice(0, 2), 16) / 255;
    const [r, g, b] = [2, 4, 6].map((i) => parseInt(v.slice(i, i + 2), 16));
    return `rgba(${r},${g},${b},${a.toFixed(3)})`;
  }
  return color;
}

function stops(colors: string[], at?: number[]) {
  return colors.map((c, i) => (
    <Stop key={i} offset={at?.[i] ?? (colors.length > 1 ? i / (colors.length - 1) : 0)} stopColor={css(c)} />
  ));
}

function gradient(id: string, f: Exclude<SceneFill, string>) {
  if (f.type === 'linear') {
    return (
      <LinearGradient key={id} id={id} x1={f.x0} y1={f.y0} x2={f.x1} y2={f.y1} gradientUnits="userSpaceOnUse">
        {stops(f.colors, f.stops)}
      </LinearGradient>
    );
  }
  return (
    <RadialGradient key={id} id={id} cx={f.cx} cy={f.cy} r={f.r} fx={f.cx} fy={f.cy} gradientUnits="userSpaceOnUse">
      {stops(f.colors, f.stops)}
    </RadialGradient>
  );
}

function shapes(list: SceneShape[], prefix: string, defs: React.ReactNode[]) {
  return list.map((s, i) => {
    let fill = 'none';
    if (typeof s.fill === 'string') fill = css(s.fill);
    else if (s.fill) {
      const id = `${prefix}${i}`;
      defs.push(gradient(id, s.fill));
      fill = `url(#${id})`;
    }
    return (
      <Path
        key={`${prefix}${i}`}
        d={s.d}
        fill={fill}
        fillRule={s.evenOdd ? 'evenodd' : 'nonzero'}
        stroke={s.stroke ? css(s.stroke) : undefined}
        strokeWidth={s.stroke ? (s.strokeWidth ?? 4) : undefined}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={s.opacity ?? 1}
      />
    );
  });
}

export const ScenePreview = memo(function ScenePreview({ scene, width }: { scene: CostumeScene; width: number }) {
  const defs: React.ReactNode[] = [];
  let bg = '#000000';
  if (typeof scene.background === 'string') bg = css(scene.background);
  else {
    defs.push(gradient('bg', scene.background));
    bg = 'url(#bg)';
  }
  const back = shapes(scene.back, 'b', defs);
  const front = shapes(scene.front, 'f', defs);
  const f = scene.face;
  return (
    <Svg width={width} height={(width * SCENE_HEIGHT) / SCENE_WIDTH} viewBox={`0 0 ${SCENE_WIDTH} ${SCENE_HEIGHT}`}>
      <Defs>{defs}</Defs>
      <Rect x={0} y={0} width={SCENE_WIDTH} height={SCENE_HEIGHT} fill={bg} />
      {back}
      <G rotation={f.rotation} origin={`${f.cx}, ${f.cy}`}>
        <Ellipse cx={f.cx} cy={f.cy} rx={f.w / 2} ry={f.h / 2} fill={PREVIEW_SKIN} />
      </G>
      {front}
    </Svg>
  );
});
