/**
 * Vẽ nhãn dán vector bằng react-native-svg (đã có trong app, 0 KB thêm) và dựng nhãn ra ảnh PNG cho bộ máy video.
 * Ảnh dựng một lần cho mỗi nhãn, lưu ở `document/stickers/<mã>-v1.png` (đổi hình thì tăng số phiên bản).
 */
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path, Text as SvgText } from 'react-native-svg';
import { Directory, File, Paths } from 'expo-file-system';
import type { StickerPart, VectorSticker } from './stickers';

const VERSION = 1;
const PNG_PX = 512;

function Parts({ parts }: { parts: readonly StickerPart[] }) {
  return (
    <>
      {parts.map((p, i) =>
        'text' in p ? (
          <SvgText
            key={i}
            x={p.x}
            y={p.y}
            fontSize={p.size}
            fill={p.fill}
            stroke={p.stroke}
            strokeWidth={p.stroke ? 1 : 0}
            fontWeight="bold"
            textAnchor="middle"
          >
            {p.text}
          </SvgText>
        ) : (
          <Path
            key={i}
            d={p.d}
            fill={p.fill ?? (p.stroke ? 'none' : '#FFFFFF')}
            stroke={p.stroke}
            strokeWidth={p.width ?? 0}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={p.dash}
            transform={p.rotate ? `rotate(${p.rotate} 50 50)` : undefined}
          />
        ),
      )}
    </>
  );
}

/** Ô xem nhãn dán vector (lưới chọn). */
export const StickerArt = memo(function StickerArt({ sticker, size }: { sticker: VectorSticker; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Parts parts={sticker.parts} />
    </Svg>
  );
});

function stickerFile(id: string): File {
  const dir = new Directory(Paths.document, 'stickers');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, `${id}-v${VERSION}.png`);
}

type Job = { s: VectorSticker; resolve: (uri: string) => void; reject: (e: unknown) => void };

/**
 * Dựng nhãn dán vector ra PNG. Trả `host` (đặt trong cây giao diện đang hiện, ví dụ trong bảng chọn nhãn) và `render`.
 * Ảnh đã dựng thì lấy lại ngay.
 */
export function useStickerRasterizer(): { host: React.ReactNode; render: (s: VectorSticker) => Promise<string> } {
  const [job, setJob] = useState<Job | null>(null);
  const ref = useRef<Svg>(null);

  const render = useCallback((s: VectorSticker) => {
    try {
      const f = stickerFile(s.id);
      if (f.exists) return Promise.resolve(f.uri);
    } catch {
      // thư mục lỗi: vẫn thử dựng
    }
    return new Promise<string>((resolve, reject) => setJob({ s, resolve, reject }));
  }, []);

  useEffect(() => {
    if (!job) return;
    let done = false;
    const finish = (f: () => void) => {
      if (done) return;
      done = true;
      f();
      setJob(null);
    };
    // Chờ một nhịp để khung SVG vẽ xong rồi mới chụp.
    const start = setTimeout(() => {
      const svg = ref.current;
      if (!svg) return finish(() => job.reject(new Error('Không dựng được nhãn dán')));
      svg.toDataURL(
        (b64: string) =>
          finish(() => {
            try {
              const f = stickerFile(job.s.id);
              if (!f.exists) f.create();
              f.write(b64, { encoding: 'base64' });
              job.resolve(f.uri);
            } catch (e) {
              job.reject(e);
            }
          }),
        { width: PNG_PX, height: PNG_PX },
      );
    }, 60);
    const timeout = setTimeout(() => finish(() => job.reject(new Error('Hết giờ dựng nhãn dán'))), 4000);
    return () => {
      clearTimeout(start);
      clearTimeout(timeout);
    };
  }, [job]);

  const host = job ? (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: 128, height: 128, opacity: 0 }}>
      <Svg ref={ref} width={128} height={128} viewBox="0 0 100 100">
        <Parts parts={job.s.parts} />
      </Svg>
    </View>
  ) : null;
  return { host, render };
}
