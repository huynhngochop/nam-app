import React, { useCallback } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { PhotoToVideoScreen } from '../src/features/photo-to-video';
import type { Project } from '../src/editor/model';
import { defaultName } from '../src/editor/ops';
import { useProjects } from '../src/store/projects';
import { persistProjectMedia } from '../src/ui/media';

/**
 * Video từ ảnh (phần D). Màn này chỉ gắn route: nhận dự án đã dựng, lưu lại rồi mở màn chỉnh sửa.
 * Nhạc có sẵn sẽ do phần mẫu/tài nguyên cung cấp; hiện chưa có nên để trống. Người dùng chọn nhạc trong máy ngay
 * trong màn (dò nhịp để "Khớp nhịp nhạc").
 */
export default function PhotoVideo() {
  // `?beat=1`: mở từ nút "Ghép theo nhịp" ở trang chủ, bật sẵn khớp nhịp nhạc.
  const { beat } = useLocalSearchParams<{ beat?: string }>();
  const onCreate = useCallback((built: Project) => {
    const now = Date.now();
    const p = persistProjectMedia({
      ...built,
      name: built.name || defaultName(new Date(now)),
      createdAt: now,
      updatedAt: now,
    });
    useProjects.getState().put(p);
    router.replace({ pathname: '/editor/[id]', params: { id: p.id } });
  }, []);
  const back = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/home')), []);
  return <PhotoToVideoScreen music={[]} onCreate={onCreate} onBack={back} initialBeatSync={beat === '1'} />;
}
