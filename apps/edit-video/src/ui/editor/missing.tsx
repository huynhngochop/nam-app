/**
 * A5: dự án mở lại mà file gốc (video, ảnh, bản thu) đã bị xoá hay chuyển đi. Báo rõ ở đầu màn sửa, đánh dấu đoạn trên
 * timeline, cho thay file, không để bộ máy văng lúc xem trước hay xuất.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import { Icon, T, useTheme } from '@nam/ui';
import type { Project } from '../../engine/types';
import { findMissing, missingCount, type MissingMedia } from '../../editor/ops-round5';
import { editor5 as e5 } from '../../i18n/editor5';

const NONE: MissingMedia = { clips: [], overlays: [], audio: [] };

function exists(uri: string): boolean {
  // content:// chỉ hệ thống mới biết còn hay không; bộ chọn đã cấp quyền đọc thì coi là còn.
  if (!uri.startsWith('file:')) return true;
  try {
    return new File(uri).exists;
  } catch {
    return true;
  }
}

let prefix: string | undefined;
function mediaPrefix(): string | undefined {
  if (prefix === undefined) {
    try {
      prefix = new Directory(Paths.document, 'media').uri;
    } catch {
      prefix = '';
    }
  }
  return prefix || undefined;
}

/** Danh sách mục mất file. Chỉ kiểm lại khi tập URI của dự án đổi (không kiểm theo từng lần sửa). */
export function useMissingMedia(project: Project | null): MissingMedia {
  const key = useMemo(() => {
    if (!project) return '';
    const uris = [
      ...project.main.map((c) => c.uri),
      ...(project.overlays ?? []).map((o) => ('uri' in o ? o.uri : '')),
      ...(project.audio ?? []).map((a) => a.uri),
    ];
    return uris.join('|');
  }, [project]);
  const [m, setM] = useState<MissingMedia>(NONE);
  useEffect(() => {
    if (!project) {
      setM(NONE);
      return;
    }
    // Sau khung đầu: kiểm file là gọi đồng bộ xuống hệ thống, không chặn lúc màn mới hiện.
    const h = setTimeout(() => setM(findMissing(project, exists, mediaPrefix())), 0);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return m;
}

export function MissingBanner({
  missing,
  onReplace,
  onDropLayers,
}: {
  missing: MissingMedia;
  onReplace: (clipId: string) => void;
  onDropLayers: () => void;
}) {
  const { c } = useTheme();
  const n = missingCount(missing);
  if (!n) return null;
  const layers = missing.overlays.length + missing.audio.length;
  return (
    <View
      accessibilityRole="alert"
      style={{
        marginHorizontal: 12,
        marginBottom: 6,
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: c.surface2,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
      }}
    >
      <Icon name="alert-triangle" size={16} color={c.negative} />
      <T v="caption" style={{ flex: 1 }}>
        {e5.missing.banner(n)}
      </T>
      {missing.clips.length ? (
        <Pressable
          onPress={() => onReplace(missing.clips[0])}
          accessibilityRole="button"
          accessibilityLabel={e5.missing.replace}
          hitSlop={6}
        >
          <T v="caption" weight="bold" color={c.a}>
            {e5.missing.replace}
          </T>
        </Pressable>
      ) : null}
      {layers ? (
        <Pressable
          onPress={onDropLayers}
          accessibilityRole="button"
          accessibilityLabel={e5.missing.dropLayers}
          hitSlop={6}
        >
          <T v="caption" weight="bold" color={c.a}>
            {e5.missing.dropLayers}
          </T>
        </Pressable>
      ) : null}
    </View>
  );
}
