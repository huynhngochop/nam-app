/**
 * B3: sóng âm trên rãnh âm thanh của timeline. Lấy biên độ từ `waveform()` của bộ máy (đọc file một lần, luồng nền,
 * một rãnh mỗi lúc, chỉ khi không phát),
 * nhớ theo file + đoạn cắt + số cột; số cột làm tròn theo bậc 16 để phóng timeline không hỏi lại liên tục.
 * Vẽ bằng View (không thư viện vẽ thêm), tối đa 96 cột mỗi mục, không opacity.
 */
import React, { memo, useEffect, useState } from 'react';
import { View } from 'react-native';
import { engineAvailable, waveform } from '../../engine';
import { usePlayhead } from '../../editor/playhead';

const MAX_CACHE = 120;
/** Rãnh dài hơn chừng này (bài nhạc cả bài) thì không vẽ sóng: giải mã lâu, cột quá dày để đọc. */
const MAX_WAVE_MS = 180_000;
const cache = new Map<string, number[]>();
/** Mỗi lúc chỉ giải mã một rãnh. */
let busy = false;

function remember(key: string, v: number[]) {
  if (cache.size >= MAX_CACHE) {
    const first = cache.keys().next().value;
    if (first !== undefined) cache.delete(first);
  }
  cache.set(key, v);
}

/** Số cột cho bề rộng `width` px: khoảng 1 cột mỗi 6 px, làm tròn bậc 16, trong [16, 96]. */
export function waveBars(width: number): number {
  return Math.max(16, Math.min(96, Math.round(width / 6 / 16) * 16));
}

export const AudioWave = memo(function AudioWave({
  uri,
  inMs,
  outMs,
  width,
  height,
  color,
}: {
  uri: string;
  inMs: number;
  outMs: number;
  width: number;
  height: number;
  color: string;
}) {
  const bars = waveBars(width);
  const key = `${uri}|${Math.round(inMs)}|${Math.round(outMs)}|${bars}`;
  const [peaks, setPeaks] = useState<number[] | null>(() => cache.get(key) ?? null);
  useEffect(() => {
    const hit = cache.get(key);
    if (hit) {
      setPeaks(hit);
      return;
    }
    if (!engineAvailable || !uri || outMs <= inMs) return;
    if (outMs - inMs > MAX_WAVE_MS) return;
    let alive = true;
    let h: ReturnType<typeof setTimeout>;
    // Giải mã tiếng tốn CPU: đợi yên 1,5 giây (kéo cắt, phóng liên tục chỉ hỏi một lần) và không hỏi khi đang phát,
    // để không tranh CPU với xem trước (máy yếu và máy ảo giật hình).
    const ask = () => {
      if (!alive) return;
      if (usePlayhead.getState().playing || busy) {
        h = setTimeout(ask, 1500);
        return;
      }
      busy = true;
      waveform({ uri, trimInMs: inMs, trimOutMs: outMs, buckets: bars })
        .then((v) => {
          remember(key, v);
          if (alive) setPeaks(v);
        })
        .catch(() => undefined)
        .finally(() => {
          busy = false;
        });
    };
    h = setTimeout(ask, 1500);
    return () => {
      alive = false;
      clearTimeout(h);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!peaks?.length) return null;
  // Màu nhạt bằng kênh alpha của màu, không dùng opacity: opacity trên mỗi cột làm Android vẽ từng cột ra lớp riêng
  // (máy ảo GPU phần mềm treo hình ở e2e 16 và 19, lượt 49f9c7b–12c6b8f).
  const fill = /^#[0-9a-f]{6}$/i.test(color) ? `${color}73` : 'rgba(255,255,255,0.45)';
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width,
        height,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 1,
      }}
    >
      {peaks.map((v, i) => (
        <View
          key={i}
          style={{
            width: 2,
            height: Math.max(1, Math.min(1, v) * (height - 4)),
            backgroundColor: fill,
          }}
        />
      ))}
    </View>
  );
});
