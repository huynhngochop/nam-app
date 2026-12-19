/**
 * Xem trước THẬT của một mẫu ở màn chi tiết: áp mẫu lên bộ ảnh mẫu (templates/demoMedia.ts) rồi dựng bằng bộ máy video,
 * đúng bộ lọc, chuyển động, chuyển cảnh và chữ như video người dùng sẽ nhận. Lặp lại khi hết.
 * Trong lúc dựng (hoặc khi máy không có bộ máy) hiện bản xem trước động vẽ bằng ảnh mẫu.
 * Chỉ chạy khi màn đang được nhìn (useFocusEffect): trình phát là một cái dùng chung với màn chỉnh sửa.
 */
import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Asset } from 'expo-asset';
import { useFocusEffect } from 'expo-router';
import { VideoPreview, engineAvailable, preview } from '../engine';
import type { TemplateDef } from '../templates';
import { DEMO_PHOTOS, demoPhotosFor } from '../templates/demoMedia';
import type { MediaInput } from '../editor/ops';
import { TemplatePreview } from './components';
import { projectFromTemplate, type TemplateCard } from './templateSource';

const uriCache = new Map<string, string>();

async function demoUri(name: keyof typeof DEMO_PHOTOS): Promise<string> {
  const hit = uriCache.get(name);
  if (hit) return hit;
  const a = Asset.fromModule(DEMO_PHOTOS[name]);
  await a.downloadAsync();
  if (!a.localUri) throw new Error(`Không chép được ảnh mẫu ${name}`);
  uriCache.set(name, a.localUri);
  return a.localUri;
}

export function TemplateLivePreview({
  tpl,
  card,
  width,
  height,
  radiusPx = 18,
}: {
  tpl: TemplateDef;
  card: TemplateCard;
  width: number;
  height: number;
  radiusPx?: number;
}) {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'fallback'>(engineAvailable ? 'loading' : 'fallback');
  const [focused, setFocused] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!engineAvailable) return;
      let alive = true;
      setFocused(true);
      setPhase('loading');
      const status = preview.onStatus((s) => {
        if (!alive) return;
        if (s.state === 'ready' && s.isPlaying) setPhase('ready');
        if (s.state === 'ended')
          preview
            .seek(0)
            .then(() => preview.play())
            .catch(() => undefined);
      });
      const error = preview.onError((e) => {
        console.warn('[TemplateLive] preview', e.code, e.message);
        if (alive) setPhase('fallback');
      });
      (async () => {
        const names = demoPhotosFor(tpl.id, card.theme, tpl.slots.length);
        const uris = await Promise.all(names.map(demoUri));
        const media: MediaInput[] = uris.map((uri) => ({ uri, kind: 'image', width: 540, height: 960 }));
        const p = await projectFromTemplate(tpl, media, {
          projectId: `tpl-${tpl.id}`,
          name: tpl.name,
          now: Date.now(),
        });
        if (!alive) return;
        await preview.load(p, 0);
        if (!alive) return;
        await preview.play();
      })().catch((e: unknown) => {
        console.warn('[TemplateLive] load', e);
        if (alive) setPhase('fallback');
      });
      return () => {
        alive = false;
        setFocused(false);
        status.remove();
        error.remove();
        // Chỉ dừng (nhẹ): giải phóng trình phát chặn luồng giao diện vài trăm ms lúc chuyển màn. Lần nạp sau (màn
        // chỉnh sửa hay quay lại đây) tự thay trình phát cũ.
        preview.pause().catch(() => undefined);
      };
    }, [tpl, card.theme]),
  );

  return (
    <View style={{ width, height, borderRadius: radiusPx, overflow: 'hidden', backgroundColor: '#000' }}>
      {focused && phase !== 'fallback' ? <VideoPreview style={{ width, height }} /> : null}
      {phase !== 'ready' ? (
        <View style={{ position: 'absolute', left: 0, top: 0 }}>
          <TemplatePreview
            id={tpl.id}
            theme={card.theme}
            colors={card.colors}
            title={card.title}
            width={width}
            height={height}
            live
            radiusPx={radiusPx}
          />
        </View>
      ) : null}
    </View>
  );
}
