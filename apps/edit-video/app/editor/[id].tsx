/**
 * Màn chỉnh sửa kiểu ứng dụng dựng phim: luôn nền tối (xem màu video cho đúng), xem trước ở trên, nút phát và hoàn tác ở
 * giữa, timeline nhiều rãnh và thanh công cụ theo nhóm ở dưới.
 * - Chưa chọn gì: thanh chính (Sửa, Âm thanh, Chữ, Nhãn dán, Hiệu ứng, Bộ lọc, Điều chỉnh, Tỉ lệ, Nền, Chuyển cảnh).
 *   Âm thanh và Chữ mở thanh con.
 * - Chọn đoạn, chữ, nhãn dán, hiệu ứng hay nhạc: thanh công cụ của thứ đó.
 * Không có quảng cáo ở màn này (timeline nằm sát đáy, banner sẽ dễ bị bấm nhầm khi kéo), theo kế hoạch đã duyệt.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { EmptyState, Icon, IconButton, T, ThemeProvider, useTheme, useToast } from '@nam/ui';
import type { IconName } from '@nam/ui';
import { uid } from '@nam/core';
import { useEditor, type Selection } from '../../src/editor/history';
import type { MainClip, StickerOverlay, VideoOverlay } from '../../src/engine/types';
import { usePlayhead } from '../../src/editor/playhead';
import {
  addClips,
  allMuted,
  clipAt,
  clipStarts,
  deleteClip,
  duplicateClip,
  duplicateOverlay,
  formatMs,
  freezeFrame,
  makeClip,
  moveClip,
  muteAll,
  projectMs,
  removeOverlay,
  removeAudio,
  removeTimedEffect,
  replaceClipMedia,
  setItemRange,
  splitAt,
  trimClip,
  setReverse,
  setStabilize,
  type TrackKind,
} from '../../src/editor/ops';
import { overlayKind } from '../../src/editor/stickers';
import { EditorSheet, type SheetKind } from '../../src/ui/EditorSheets';
import { Preview, usePlayback } from '../../src/ui/Preview';
import { PPS_MAX, PPS_MIN, Timeline } from '../../src/ui/Timeline';
import { EditorToolbar, type Tool } from '../../src/ui/editor/Toolbar';
import { grabFrame } from '../../src/ui/editor/freeze';
import { pickMedia } from '../../src/ui/media';
import { REVERSE_MAX_MS, engineAvailable, preview, probe, reversePrepare } from '../../src/engine';
import { saveAiImage } from '../../src/ai/files';
import { t } from '../../src/i18n';
import { editor2 as e2 } from '../../src/i18n/editor2';
import { ai } from '../../src/i18n/ai';
import { isLockedOverlay } from '../../src/ai/projects';
import { editor3 as e3 } from '../../src/i18n/editor3';
import { metaOf } from '../../src/editor/model';
import { userTemplateFromProject } from '../../src/templates/user';
import { useUserTemplates } from '../../src/store/userTemplates';
import { BUILT_IN_MUSIC } from '../../src/resources/musicList';
import { pickVideoLayer, useRound3Caps } from '../../src/ui/editor/round3';
import { speechReady, ttsReady, visionReady } from '../../src/editor/round3-bridge';
import { updateVideoLayer } from '../../src/editor/ops-round3';
import { canDetachAudio, detachAudio } from '../../src/editor/ops-round4';
import { ensureProjectLooks } from '../../src/resources/lookAssets';
import {
  canPasteStyle,
  clipboardLabel,
  copyItem,
  dropMissingLayers,
  pasteItem,
  pasteStyle,
} from '../../src/editor/ops-round5';
import { useClipboard } from '../../src/store/clipboard';
import { editor5 as e5 } from '../../src/i18n/editor5';
import { KeyframeButton } from '../../src/ui/editor/keyframes';
import { MissingBanner, useMissingMedia } from '../../src/ui/editor/missing';

/** Khoá (nguồn|vào|ra) của các bản đảo ngược đã nướng trong phiên này. */
const reverseDone = new Set<string>();

/** Thanh con khi chưa chọn gì. */
type Menu = 'audio' | 'text' | null;

function TimeLabel({ total }: { total: number }) {
  const time = usePlayhead((s) => s.timeMs);
  return (
    <T v="caption" style={{ fontVariant: ['tabular-nums'], minWidth: 96 }}>
      {formatMs(Math.min(time, total), true)} / {formatMs(total)}
    </T>
  );
}

function PlayButton({ onPress }: { onPress: () => void }) {
  const { c } = useTheme();
  const playing = usePlayhead((s) => s.playing);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={playing ? t.editor.pause : t.editor.play}
      hitSlop={8}
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: c.surface2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Icon name={playing ? 'pause' : 'play'} size={22} color={c.ink} />
    </Pressable>
  );
}

/** Màn chỉnh sửa luôn dùng bảng màu tối, không theo cài đặt giao diện của máy. */
export default function EditorScreen() {
  return (
    <ThemeProvider app="ev" pref="dark">
      <StatusBar style="light" />
      <Editor />
    </ThemeProvider>
  );
}

function Editor() {
  const { c } = useTheme();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const project = useEditor((s) => s.project);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const selected = useEditor((s) => s.selected);
  const { apply, undo, redo, select } = useEditor.getState();
  const [found, setFound] = useState<boolean | null>(null);
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [pps, setPps] = useState(60);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [busy, setBusy] = useState(false);
  /** 0..1 khi đang nướng bản đảo ngược, null khi không. */
  const [reversing, setReversing] = useState<number | null>(null);
  const playback = usePlayback(project);
  const caps = useRound3Caps();

  useEffect(() => {
    const ok = useEditor.getState().open(String(id));
    setFound(ok);
    usePlayhead.getState().reset();
    // Bộ lọc phim: copy lại file LUT dự án đang dùng (máy có thể đã dọn bộ nhớ đệm), chạy nền sau khi màn hiện.
    const p = useEditor.getState().project;
    if (ok && p) void ensureProjectLooks(p).catch(() => undefined);
    return () => {
      useEditor.getState().close();
      usePlayhead.getState().reset();
    };
  }, [id]);

  const leave = useCallback(() => {
    playback.pause();
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }, [playback]);

  // Nút quay lại của Android: đóng bảng đang mở, bỏ chọn, thoát thanh con, rồi mới rời màn.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheet) {
        setSheet(null);
        return true;
      }
      if (useEditor.getState().selected) {
        select(null);
        return true;
      }
      if (menu) {
        setMenu(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [sheet, select, menu]);

  const clip = useMemo(
    () => (selected?.kind === 'clip' ? (project?.main.find((x) => x.id === selected.id) ?? null) : null),
    [project, selected],
  );
  const overlay = useMemo(
    () =>
      (selected?.kind === 'text' || selected?.kind === 'sticker') && project
        ? ((project.overlays ?? []).find((x) => x.id === selected.id) ?? null)
        : null,
    [project, selected],
  );
  const text = overlay && overlay.type === 'text' && overlayKind(overlay) === 'text' ? overlay : null;
  const effect = useMemo(
    () => (selected?.kind === 'effect' ? (project?.effects?.find((x) => x.id === selected.id) ?? null) : null),
    [project, selected],
  );
  const audio = useMemo(
    () => (selected?.kind === 'audio' ? (project?.audio?.find((x) => x.id === selected.id) ?? null) : null),
    [project, selected],
  );
  // Thứ đang chọn đã bị xoá (hoàn tác, tách) thì bỏ chọn.
  useEffect(() => {
    if (selected && !clip && !overlay && !effect && !audio) select(null);
  }, [selected, clip, overlay, effect, audio, select]);
  // Chọn một thứ thì rời thanh con.
  useEffect(() => {
    if (selected) setMenu(null);
  }, [selected]);

  const total = project ? projectMs(project) : 0;

  const addMedia = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const media = await pickMedia();
      if (!media.length) return;
      const p = useEditor.getState().project;
      const after = clip && p ? p.main.findIndex((x) => x.id === clip.id) : undefined;
      apply((cur, now) =>
        addClips(
          cur,
          media.map((m) => makeClip(uid(), m)),
          now,
          after,
        ),
      );
    } catch {
      toast(t.editor.importFail, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }, [busy, clip, apply, toast]);

  const onTrim = useCallback(
    (clipId: string, inMs: number, outMs: number) => apply((p, now) => trimClip(p, clipId, inMs, outMs, now)),
    [apply],
  );
  const onTransition = useCallback(
    (clipId: string) => {
      select({ kind: 'clip', id: clipId });
      setSheet('transition');
    },
    [select],
  );
  const onItemRange = useCallback(
    (kind: TrackKind, itemId: string, s: number, e: number, mode: 'move' | 'start' | 'end') =>
      apply((p, now) => setItemRange(p, kind, itemId, s, e, mode, now)),
    [apply],
  );
  const onSelect = useCallback((s: Selection) => select(s), [select]);

  // B12: sao chép / dán, dùng chung cho mọi dự án trong lúc app mở.
  const clipboard = useClipboard((s) => s.item);
  const copy = useCallback(
    (itemId: string) => {
      const cur = useEditor.getState().project;
      const item = cur ? copyItem(cur, itemId) : null;
      if (!item) return;
      useClipboard.getState().set(item);
      toast(e5.clipboard.copied(clipboardLabel(item) ?? ''));
    },
    [toast],
  );
  const paste = useCallback(
    (afterClipId: string | null) => {
      const item = useClipboard.getState().item;
      const cur = useEditor.getState().project;
      if (!item || !cur) return;
      if (item.kind !== 'clip' && cur.main.length === 0) {
        toast(e5.clipboard.emptyVideo);
        return;
      }
      const nid = uid();
      apply((p, now) => pasteItem(p, item, { newId: nid, atMs: usePlayhead.getState().timeMs, afterClipId }, now));
      if (item.kind === 'clip') select({ kind: 'clip', id: nid });
      else if (item.kind === 'audio') select({ kind: 'audio', id: nid });
      else select({ kind: overlayKind(item.overlay) === 'text' ? 'text' : 'sticker', id: nid });
      toast(e5.clipboard.pasted(clipboardLabel(item) ?? ''));
    },
    [apply, select, toast],
  );
  const styleTools = useCallback(
    (targetId: string): Tool[] => {
      const cur = useEditor.getState().project;
      const item = useClipboard.getState().item;
      if (!cur || !item || !canPasteStyle(cur, item, targetId)) return [];
      return [
        {
          key: 'pastestyle',
          icon: 'feather',
          label: e5.clipboard.pasteStyle,
          onPress: () => {
            apply((p, now) => pasteStyle(p, item, targetId, now));
            toast(e5.clipboard.styled);
          },
        },
      ];
    },
    [apply, toast],
  );
  // A5: file gốc bị xoá hay chuyển đi.
  const missing = useMissingMedia(project);
  const missingClips = useMemo(() => new Set(missing.clips), [missing]);

  /** G4: lưu khung đang hiện trên khung xem trước (đã ghép chữ, bộ lọc, hiệu ứng) thành ảnh JPG trong thư viện. */
  const saveFrame = useCallback(async () => {
    if (busy) return;
    playback.pause();
    setBusy(true);
    try {
      // Chờ khung đứng yên sau khi dừng phát rồi mới chụp.
      await new Promise((r) => setTimeout(r, 250));
      const uri = await preview.snapshot();
      const name = `${project?.name ?? 'Khung hình'} ${formatMs(usePlayhead.getState().timeMs, true)}`.replace(
        /[:.,]/g,
        '-',
      );
      toast((await saveAiImage(uri, name)) ? e3.frame.saved : e3.frame.fail);
    } catch {
      toast(e3.frame.fail, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }, [busy, playback, project?.name, toast]);

  /** Dừng hình tại đầu phát: lấy khung hình (bộ máy), tách đoạn, chèn ảnh 2 giây. */
  const freeze = useCallback(async () => {
    const p = useEditor.getState().project;
    if (!p || busy) return;
    const time = usePlayhead.getState().timeMs;
    const hit = clipAt(p, time);
    if (!hit) return;
    if (hit.clip.type === 'video' && !engineAvailable) {
      toast(e2.toast.freezeEngine);
      return;
    }
    setBusy(true);
    try {
      const uri = await grabFrame(hit.clip, hit.offsetMs);
      const freezeId = uid();
      apply((cur, now) => freezeFrame(cur, time, uri, { split: uid(), freeze: freezeId }, now));
      select({ kind: 'clip', id: freezeId });
    } catch {
      toast(e2.toast.freezeFail, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }, [busy, apply, select, toast]);

  const reverse = useCallback(
    async (clipId: string) => {
      const p = useEditor.getState().project;
      const c = p?.main.find((x) => x.id === clipId);
      if (!p || !c || c.type !== 'video' || busy) return;
      if (c.reverse) {
        apply((cur, now) => setReverse(cur, clipId, false, now));
        toast(e2.toast.reverseOff);
        return;
      }
      if (!engineAvailable) {
        toast(e2.toast.reverseEngine);
        return;
      }
      const inMs = c.trimInMs ?? 0;
      if (c.trimOutMs - inMs > REVERSE_MAX_MS) {
        toast(e2.toast.reverseTooLong, { tone: 'error' });
        return;
      }
      setBusy(true);
      setReversing(0);
      try {
        // Nướng trước để có tiến độ; xem trước và xuất dùng lại file này.
        await reversePrepare(c.uri, inMs, c.trimOutMs, setReversing);
        reverseDone.add(`${c.uri}|${inMs}|${c.trimOutMs}`);
        apply((cur, now) => setReverse(cur, clipId, true, now));
        toast(e2.toast.reverseDone);
      } catch (e) {
        // Ghi lý do vào logcat (ReactNativeJS) để e2e và báo lỗi có dấu vết.
        console.warn('reverse failed', e);
        toast(e2.toast.reverseFail, { tone: 'error' });
      } finally {
        setReversing(null);
        setBusy(false);
      }
    },
    [busy, apply, toast],
  );

  // Cắt hoặc tách đoạn đã đảo ngược làm đổi đoạn nguồn: nướng lại ở nền (có tiến độ) để xem trước không phải chờ.
  const reverseKeys = project
    ? project.main
        .filter((x) => x.type === 'video' && x.reverse)
        .map((x) => (x.type === 'video' ? `${x.uri}|${x.trimInMs ?? 0}|${x.trimOutMs}` : ''))
        .join(';;')
    : '';
  useEffect(() => {
    if (!reverseKeys || !engineAvailable) return;
    let alive = true;
    const timer = setTimeout(async () => {
      for (const key of reverseKeys.split(';;')) {
        const [uri, a, b] = key.split('|');
        if (!alive || reverseDone.has(key)) continue;
        try {
          setReversing(0);
          await reversePrepare(uri, Number(a), Number(b), (f) => alive && setReversing(f));
          reverseDone.add(key);
        } catch {
          // Lỗi sẽ hiện khi xem trước; không báo hai lần.
        }
      }
      if (alive) setReversing(null);
    }, 500);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [reverseKeys]);

  const replace = useCallback(
    async (clipId: string) => {
      if (busy) return;
      setBusy(true);
      try {
        const [m] = await pickMedia({ max: 1 });
        if (!m) return;
        apply((p, now) => replaceClipMedia(p, clipId, m, now));
      } catch {
        toast(e2.toast.replaceFail, { tone: 'error' });
      } finally {
        setBusy(false);
      }
    },
    [busy, apply, toast],
  );

  /** Nút đợt 3 cho đoạn chính: phông xanh, tách nền (cần AI), làm đẹp. */
  const round3Clip = useCallback(
    (x: MainClip): Tool[] => {
      const out: Tool[] = [];
      if (caps.chroma)
        out.push({
          key: 'chroma',
          icon: 'droplet',
          label: e3.tools.chroma,
          onPress: () => setSheet('chroma'),
          active: !!x.chromaKey,
        });
      if (caps.cutout && visionReady())
        out.push({
          key: 'cutout',
          icon: 'user-x',
          label: e3.tools.cutout,
          onPress: () => setSheet('cutout'),
          active: !!x.cutout,
        });
      if (caps.beauty)
        out.push({
          key: 'beauty',
          icon: 'smile',
          label: e3.tools.beauty,
          onPress: () => setSheet('beauty'),
          active: !!x.beauty,
        });
      return out;
    },
    [caps],
  );
  /** Cùng các nút đó cho lớp video. */
  const round3Layer = useCallback(
    (v: VideoOverlay): Tool[] => {
      const out: Tool[] = [];
      if (caps.chroma)
        out.push({
          key: 'chroma',
          icon: 'droplet',
          label: e3.tools.chroma,
          onPress: () => setSheet('chroma'),
          active: !!v.chromaKey,
        });
      if (caps.cutout && visionReady() && v.kind !== 'image')
        out.push({
          key: 'cutout',
          icon: 'user-x',
          label: e3.tools.cutout,
          onPress: () => setSheet('cutout'),
          active: !!v.cutout,
        });
      if (caps.beauty)
        out.push({
          key: 'beauty',
          icon: 'smile',
          label: e3.tools.beauty,
          onPress: () => setSheet('beauty'),
          active: !!v.beauty,
        });
      return out;
    },
    [caps],
  );
  /** Hoà trộn và mặt nạ cho lớp video và nhãn dán ảnh. */
  const layerLook = useCallback(
    (o: VideoOverlay | StickerOverlay): Tool[] => {
      const out: Tool[] = [];
      if (caps.blend)
        out.push({
          key: 'blend',
          icon: 'layers',
          label: e3.tools.blend,
          onPress: () => setSheet('layer-blend'),
          active: !!o.blend || (o.opacity ?? 1) < 1,
        });
      if (caps.masks)
        out.push({
          key: 'mask',
          icon: 'circle',
          label: e3.tools.mask,
          onPress: () => setSheet('layer-mask'),
          active: !!o.mask,
        });
      return out;
    },
    [caps],
  );

  /** Thêm lớp video (hình trong hình) tại đầu phát rồi chọn lớp đó. */
  const addLayer = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const lid = await pickVideoLayer(
        apply,
        usePlayhead.getState().timeMs,
        engineAvailable
          ? async (uri) => {
              const r = await probe(uri);
              return r.width && r.height ? { width: r.width, height: r.height } : null;
            }
          : undefined,
      );
      if (lid) {
        select({ kind: 'sticker', id: lid });
        toast(e3.layer.added);
      }
    } catch {
      toast(e3.layer.addFail, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }, [busy, apply, select, toast]);

  const tools: Tool[] = useMemo(() => {
    if (!project) return [];
    const empty = project.main.length === 0;
    if (clip) {
      const idx = project.main.findIndex((x) => x.id === clip.id);
      const isVideo = clip.type === 'video';
      return [
        {
          key: 'split',
          icon: 'scissors',
          label: t.editor.tools.split,
          onPress: () => {
            const time = usePlayhead.getState().timeMs;
            const starts = clipStarts(project);
            const start = starts[idx];
            const end = idx + 1 < starts.length ? starts[idx + 1] : total;
            if (time <= start || time >= end) {
              toast(t.editor.splitFail);
              return;
            }
            const before = useEditor.getState().project;
            apply((p, now) => splitAt(p, time, uid(), now));
            if (useEditor.getState().project === before) toast(t.editor.splitFail);
          },
        },
        {
          key: 'speed',
          icon: 'fast-forward',
          label: t.editor.tools.speed,
          onPress: () => setSheet('speed'),
          disabled: !isVideo,
        },
        {
          key: 'slowmo',
          icon: 'wind',
          label: 'Quay chậm',
          onPress: () => setSheet('speed'),
          disabled: !isVideo,
          active: clip.type === 'video' && !!clip.smoothSlow,
        },
        {
          key: 'reverse',
          icon: 'rewind',
          label: e2.clip.reverse,
          onPress: () => void reverse(clip.id),
          disabled: !isVideo,
          active: clip.type === 'video' && !!clip.reverse,
        },
        {
          key: 'stabilize',
          icon: 'crosshair',
          label: e2.clip.stabilize,
          onPress: () => {
            if (clip.type !== 'video') return;
            if (clip.stabilize) {
              apply((cur, now) => setStabilize(cur, clip.id, 0, now));
              toast(e2.toast.stabilizeOff);
            } else if (!engineAvailable || !caps.stabilize) {
              toast(e2.toast.stabilizeEngine);
            } else if (clip.speedCurve && clip.speedCurve.length >= 2) {
              toast(e2.toast.stabilizeCurve, { tone: 'error' });
            } else {
              apply((cur, now) => setStabilize(cur, clip.id, 2, now));
              toast(e2.toast.stabilizeOn);
            }
          },
          disabled: !isVideo,
          active: clip.type === 'video' && !!clip.stabilize,
        },
        {
          key: 'volume',
          icon: 'volume-2',
          label: t.editor.tools.volume,
          onPress: () => setSheet('volume'),
          disabled: !isVideo,
        },
        {
          key: 'detach',
          icon: 'git-branch',
          label: e3.detach.tool,
          onPress: () => {
            if (!canDetachAudio(project, clip.id)) {
              toast(e3.detach.cannot);
              return;
            }
            const aid = uid();
            apply((p, now) => detachAudio(p, clip.id, aid, now));
            select({ kind: 'audio', id: aid });
            toast(e3.detach.done);
          },
          disabled: !isVideo,
        },
        {
          key: 'anim',
          icon: 'log-in',
          label: e2.clip.animation,
          onPress: () => setSheet('clip-animation'),
          active: !!(clip.animationIn || clip.animationOut),
        },
        {
          key: 'fx',
          icon: 'star',
          label: e2.clip.effects,
          onPress: () => setSheet('clip-effects'),
          active: !!clip.effects?.length,
        },
        {
          key: 'filter',
          icon: 'aperture',
          label: t.editor.tools.filter,
          onPress: () => setSheet('filter'),
          active: !!(clip.filter?.preset || clip.filter?.lut),
        },
        {
          key: 'adjust',
          icon: 'sliders',
          label: e2.clip.adjust,
          onPress: () => setSheet('adjust'),
          active: !!clip.filter?.adjust,
        },
        ...round3Clip(clip),
        { key: 'transform', icon: 'rotate-cw', label: e2.clip.transform, onPress: () => setSheet('transform') },
        { key: 'freeze', icon: 'pause-circle', label: e2.clip.freeze, onPress: () => void freeze() },
        {
          key: 'transition',
          icon: 'shuffle',
          label: t.editor.tools.transition,
          onPress: () => setSheet('transition'),
          disabled: idx === project.main.length - 1,
        },
        {
          key: 'dup',
          icon: 'copy',
          label: t.editor.tools.duplicate,
          onPress: () => apply((p, now) => duplicateClip(p, clip.id, uid(), now)),
        },
        { key: 'copy', icon: 'clipboard', label: e5.clipboard.copy, onPress: () => copy(clip.id) },
        ...(clipboard?.kind === 'clip'
          ? [
              {
                key: 'paste',
                icon: 'download' as const,
                label: e5.clipboard.pasteWhat(clipboardLabel(clipboard) ?? ''),
                onPress: () => paste(clip.id),
              },
            ]
          : []),
        ...styleTools(clip.id),
        { key: 'replace', icon: 'refresh-cw', label: e2.clip.replace, onPress: () => void replace(clip.id) },
        {
          key: 'left',
          icon: 'chevrons-left',
          label: t.editor.tools.left,
          onPress: () => apply((p, now) => moveClip(p, idx, idx - 1, now)),
          disabled: idx <= 0,
        },
        {
          key: 'right',
          icon: 'chevrons-right',
          label: t.editor.tools.right,
          onPress: () => apply((p, now) => moveClip(p, idx, idx + 1, now)),
          disabled: idx >= project.main.length - 1,
        },
        {
          key: 'del',
          icon: 'trash-2',
          label: t.editor.tools.delete,
          onPress: () => {
            apply((p, now) => deleteClip(p, clip.id, now));
            select(null);
          },
        },
      ];
    }
    if (overlay) {
      const del: Tool = {
        key: 'del',
        icon: 'trash-2',
        label: t.editor.tools.delete,
        onPress: () => {
          if (project && isLockedOverlay(project, overlay.id)) {
            toast(ai.common.aiLabelLocked);
            return;
          }
          apply((p, now) => removeOverlay(p, overlay.id, now));
          select(null);
        },
      };
      const common: Tool[] = [
        { key: 'anim', icon: 'log-in', label: e2.item.animation, onPress: () => setSheet('overlay-animation') },
        ...(caps.loops
          ? [
              {
                key: 'loop',
                icon: 'repeat' as const,
                label: e3.tools.loop,
                onPress: () => setSheet('loop'),
                active: !!overlay.loop,
              },
            ]
          : []),
        { key: 'dur', icon: 'clock', label: t.editor.tools.duration, onPress: () => setSheet('item-duration') },
        {
          key: 'dup',
          icon: 'copy',
          label: e2.item.duplicate,
          onPress: () => {
            const nid = uid();
            apply((p, now) => duplicateOverlay(p, overlay.id, nid, now));
            select({ kind: selected?.kind === 'sticker' ? 'sticker' : 'text', id: nid });
          },
        },
        { key: 'copy', icon: 'clipboard', label: e5.clipboard.copy, onPress: () => copy(overlay.id) },
        ...styleTools(overlay.id),
      ];
      if (text) {
        return [
          { key: 'edit', icon: 'edit-3', label: t.editor.tools.edit, onPress: () => setSheet('text-edit') },
          { key: 'style', icon: 'droplet', label: t.editor.tools.style, onPress: () => setSheet('text-style') },
          { key: 'tpl', icon: 'grid', label: e2.item.template, onPress: () => setSheet('text-template-apply') },
          ...common,
          del,
        ];
      }
      if (overlay.type === 'video') {
        const v = overlay;
        const isImg = v.kind === 'image';
        return [
          ...layerLook(v),
          ...round3Layer(v),
          { key: 'size', icon: 'maximize-2', label: e2.item.size, onPress: () => setSheet('overlay-size') },
          {
            key: 'border',
            icon: 'square',
            label: e3.tools.border,
            onPress: () => setSheet('layer-border'),
            active: !!(v.border || v.radius),
          },
          ...(isImg
            ? []
            : [
                {
                  key: 'laudio',
                  icon: 'volume-2' as const,
                  label: e3.tools.audio,
                  onPress: () => setSheet('layer-audio'),
                  active: v.volume === 0 || (v.speed ?? 1) !== 1,
                },
                {
                  key: 'ltrim',
                  icon: 'scissors' as const,
                  label: e3.tools.trim,
                  onPress: () => setSheet('layer-trim'),
                  active: v.trimInMs !== undefined || v.trimOutMs !== undefined,
                },
              ]),
          {
            key: 'flipH',
            icon: 'columns',
            label: e3.layer.flipH,
            onPress: () => apply((p, now) => updateVideoLayer(p, v.id, { flipH: !v.flipH }, now)),
            active: !!v.flipH,
          },
          {
            key: 'flipV',
            icon: 'minimize-2',
            label: e3.layer.flipV,
            onPress: () => apply((p, now) => updateVideoLayer(p, v.id, { flipV: !v.flipV }, now)),
            active: !!v.flipV,
          },
          ...common,
          del,
        ];
      }
      return [
        ...(overlay.type === 'sticker' ? layerLook(overlay) : []),
        {
          key: 'change',
          icon: 'smile',
          label: e2.item.changeSticker,
          onPress: () => setSheet('sticker-replace'),
          disabled: overlay.type !== 'text',
        },
        { key: 'size', icon: 'maximize-2', label: e2.item.size, onPress: () => setSheet('overlay-size') },
        ...common,
        del,
      ];
    }
    if (effect) {
      return [
        { key: 'change', icon: 'star', label: e2.item.change, onPress: () => setSheet('effect-edit') },
        { key: 'dur', icon: 'clock', label: t.editor.tools.duration, onPress: () => setSheet('item-duration') },
        {
          key: 'del',
          icon: 'trash-2',
          label: t.editor.tools.delete,
          onPress: () => {
            apply((p, now) => removeTimedEffect(p, effect.id, now));
            select(null);
          },
        },
      ];
    }
    if (audio) {
      return [
        { key: 'audio', icon: 'sliders', label: t.editor.tools.volume, onPress: () => setSheet('audio') },
        // "Đổi nhạc" chỉ cho rãnh nhạc nền: với giọng thu hay hiệu ứng âm thanh nó mở thư viện nhạc, sai chỗ.
        ...(audio.kind === 'music' || !audio.kind
          ? [{ key: 'music', icon: 'repeat' as const, label: 'Đổi nhạc', onPress: () => setSheet('music') }]
          : []),
        { key: 'copy', icon: 'clipboard', label: e5.clipboard.copy, onPress: () => copy(audio.id) },
        {
          key: 'del',
          icon: 'trash-2',
          label: t.editor.tools.delete,
          onPress: () => {
            apply((p, now) => removeAudio(p, audio.id, now));
            select(null);
          },
        },
      ];
    }
    if (menu === 'audio') {
      const music = (project.audio ?? []).find((a) => a.kind === 'music');
      const muted = allMuted(project);
      return [
        { key: 'music', icon: 'music', label: e2.sub.music, onPress: () => setSheet('music'), disabled: empty },
        {
          key: 'mvol',
          icon: 'sliders',
          label: e2.sub.musicVolume,
          onPress: () => music && select({ kind: 'audio', id: music.id }),
          disabled: !music,
        },
        {
          key: 'mute',
          icon: muted ? 'volume-x' : 'volume-2',
          label: muted ? e2.sub.unmuteAll : e2.sub.muteAll,
          onPress: () => apply((p, now) => muteAll(p, !muted, now)),
          disabled: !project.main.some((x) => x.type === 'video'),
          active: muted,
        },
        { key: 'sfx', icon: 'zap', label: e3.menu.sfx, onPress: () => setSheet('sfx'), disabled: empty },
        { key: 'voice', icon: 'mic', label: e3.menu.voice, onPress: () => setSheet('voiceover'), disabled: empty },
        ...(ttsReady()
          ? [
              {
                key: 'tts',
                icon: 'message-circle' as const,
                label: e3.menu.tts,
                onPress: () => setSheet('tts'),
                disabled: empty,
              },
            ]
          : []),
      ];
    }
    if (menu === 'text') {
      return [
        { key: 'add', icon: 'type', label: e2.sub.addText, onPress: () => setSheet('text-new'), disabled: empty },
        {
          key: 'tpl',
          icon: 'grid',
          label: e2.sub.textTemplates,
          onPress: () => setSheet('text-templates'),
          disabled: empty,
        },
        ...(speechReady()
          ? [
              {
                key: 'captions',
                icon: 'message-square' as const,
                label: e3.menu.captions,
                onPress: () => setSheet('captions'),
                disabled: empty,
              },
            ]
          : []),
      ];
    }
    const needClip = (f: () => void) => () => (empty ? toast(e2.toast.addMediaFirst) : f());
    return [
      ...(clipboard
        ? [
            {
              key: 'paste',
              icon: 'download' as const,
              label: e5.clipboard.pasteWhat(clipboardLabel(clipboard) ?? ''),
              onPress: () => paste(null),
            },
          ]
        : []),
      {
        key: 'edit',
        icon: 'scissors',
        label: e2.menu.edit,
        onPress: needClip(() => {
          const hit = clipAt(project, usePlayhead.getState().timeMs);
          if (hit) select({ kind: 'clip', id: hit.clip.id });
          else toast(e2.toast.noClipHere);
        }),
      },
      { key: 'audio', icon: 'music', label: e2.menu.audio, onPress: () => setMenu('audio') },
      { key: 'text', icon: 'type', label: e2.menu.text, onPress: () => setMenu('text') },
      ...(caps.videoOverlays
        ? [{ key: 'layer', icon: 'copy' as const, label: e3.menu.layer, onPress: needClip(() => void addLayer()) }]
        : []),
      { key: 'sticker', icon: 'smile', label: e2.menu.sticker, onPress: needClip(() => setSheet('stickers')) },
      { key: 'effect', icon: 'star', label: e2.menu.effect, onPress: needClip(() => setSheet('effect-new')) },
      {
        key: 'filter',
        icon: 'aperture',
        label: e2.menu.filter,
        onPress: needClip(() => setSheet('filter-all')),
        active: !!(project.filter?.preset || project.filter?.lut),
      },
      {
        key: 'adjust',
        icon: 'sliders',
        label: e2.menu.adjust,
        onPress: needClip(() => setSheet('adjust-all')),
        active: !!project.filter?.adjust,
      },
      { key: 'aspect', icon: 'crop', label: e2.menu.aspect, onPress: () => setSheet('aspect') },
      { key: 'bg', icon: 'layers', label: e2.menu.background, onPress: () => setSheet('background') },
      {
        key: 'savetpl',
        icon: 'layout',
        label: e3.userTemplates.saveTool,
        onPress: () => {
          const music = (project.audio ?? []).find((a) => a.kind === 'music');
          const title = music ? metaOf(project).audioTitles?.[music.id] : undefined;
          const musicId = BUILT_IN_MUSIC.find((x) => x.name === title)?.id;
          const tpl = userTemplateFromProject(project, {
            id: uid(),
            name: project.name ?? 'Mẫu của tôi',
            now: Date.now(),
            musicId,
          });
          if (!tpl) return toast(e3.userTemplates.saveFail);
          useUserTemplates.getState().add(tpl);
          toast(e3.userTemplates.saved);
        },
        disabled: empty,
      },
      {
        key: 'transition',
        icon: 'shuffle',
        label: e2.menu.transition,
        onPress: () => setSheet('transition-all'),
        disabled: project.main.length < 2,
      },
      ...(preview.snapshotAvailable()
        ? [
            {
              key: 'frame',
              icon: 'image' as const,
              label: e3.frame.tool,
              onPress: needClip(() => void saveFrame()),
            },
          ]
        : []),
    ];
  }, [
    project,
    clip,
    reverse,
    overlay,
    text,
    effect,
    audio,
    menu,
    selected,
    total,
    apply,
    select,
    toast,
    freeze,
    saveFrame,
    replace,
    caps,
    addLayer,
    round3Clip,
    round3Layer,
    layerLook,
    clipboard,
    copy,
    paste,
    styleTools,
  ]);

  if (found === false || (found && !project)) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <EmptyState
          icon="film"
          title={t.common.notFound}
          body={t.common.notFoundBody}
          action={t.common.goHome}
          onAction={() => router.replace('/home')}
        />
      </SafeAreaView>
    );
  }
  if (!project) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  const back: { icon: IconName; label: string; onPress: () => void } | null = selected
    ? { icon: 'chevron-down', label: e2.deselect, onPress: () => select(null) }
    : menu
      ? { icon: 'chevron-left', label: e2.menu.back, onPress: () => setMenu(null) }
      : null;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={{ flex: 1, backgroundColor: c.bg }}>
      {/* Thanh trên */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, height: 52, gap: 4 }}>
        <IconButton icon="x" label={t.common.back} onPress={leave} />
        <T v="headline" numberOfLines={1} style={{ flex: 1 }}>
          {project.name}
        </T>
        <Pressable
          onPress={() => setSheet('aspect')}
          accessibilityRole="button"
          accessibilityLabel={`${t.editor.aspectTitle}: ${project.canvas.aspect}`}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: c.surface2 }}
        >
          <T v="caption" weight="semibold">
            {project.canvas.aspect}
          </T>
        </Pressable>
        <Pressable
          onPress={() => {
            playback.pause();
            if (missing.clips.length) {
              toast(e5.missing.exportBlocked, { tone: 'error' });
              return;
            }
            router.push({ pathname: '/export/[id]', params: { id: project.id } });
          }}
          disabled={!project.main.length}
          accessibilityRole="button"
          accessibilityLabel={t.editor.export}
          style={{
            marginLeft: 6,
            paddingHorizontal: 16,
            height: 36,
            borderRadius: 18,
            justifyContent: 'center',
            backgroundColor: project.main.length ? c.a : c.surface2,
          }}
        >
          <T v="caption" weight="bold" color={project.main.length ? c.onAccent : c.inkMuted}>
            {t.editor.export}
          </T>
        </Pressable>
      </View>

      {reversing !== null ? (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={e2.toast.reversing}
          style={{ marginHorizontal: 12, marginBottom: 6, gap: 4 }}
        >
          <T v="caption" color={c.inkMuted}>
            {e2.toast.reversing} {Math.round(reversing * 100)}%
          </T>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: c.surface2, overflow: 'hidden' }}>
            <View style={{ height: 4, width: `${Math.round(reversing * 100)}%`, backgroundColor: c.a }} />
          </View>
        </View>
      ) : null}

      <MissingBanner
        missing={missing}
        onReplace={(cid) => void replace(cid)}
        onDropLayers={() => apply((p, now) => dropMissingLayers(p, missing, now))}
      />

      {/* Xem trước */}
      <View
        style={{ flex: 1, paddingHorizontal: 12 }}
        onLayout={(e) => setArea({ w: e.nativeEvent.layout.width - 24, h: e.nativeEvent.layout.height })}
      >
        {area.h > 0 && project.main.length ? (
          <Preview
            project={project}
            maxWidth={area.w}
            maxHeight={area.h - 18}
            selected={selected}
            onSelect={onSelect}
            apply={apply}
          />
        ) : project.main.length === 0 ? (
          <EmptyState icon="film" title={t.editor.emptyTimeline} action={t.editor.addMedia} onAction={addMedia} />
        ) : null}
      </View>

      {/* Phát, thời gian, hoàn tác, phóng timeline */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, height: 56, gap: 4 }}>
        <TimeLabel total={total} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <PlayButton onPress={playback.toggle} />
        </View>
        <IconButton icon="rotate-ccw" label={t.editor.undo} onPress={undo} color={canUndo ? c.ink : c.line} />
        <IconButton icon="rotate-cw" label={t.editor.redo} onPress={redo} color={canRedo ? c.ink : c.line} />
        {/* Màn hẹp: khi chọn đoạn, nút keyframe thay chỗ hai nút phóng (vẫn chụm hai ngón trên timeline để phóng). */}
        {clip ? (
          <KeyframeButton project={project} clip={clip} apply={apply} toast={(s) => toast(s)} />
        ) : (
          <>
            <IconButton
              icon="zoom-out"
              label={t.editor.zoomOut}
              onPress={() => setPps((v) => Math.max(PPS_MIN, Math.round(v / 1.5)))}
            />
            <IconButton
              icon="zoom-in"
              label={t.editor.zoomIn}
              onPress={() => setPps((v) => Math.min(PPS_MAX, Math.round(v * 1.5)))}
            />
          </>
        )}
      </View>

      {/* Timeline nhiều rãnh */}
      {project.main.length ? (
        <Timeline
          project={project}
          pps={pps}
          selected={selected}
          onSelect={onSelect}
          onTrim={onTrim}
          onTransition={onTransition}
          onItemRange={onItemRange}
          onAdd={addMedia}
          onZoom={setPps}
          missing={missingClips}
        />
      ) : null}

      {/* Thanh công cụ theo nhóm hoặc theo thứ đang chọn */}
      <EditorToolbar
        tools={tools}
        back={back}
        onBeforePress={playback.pause}
        resetKey={`${selected?.kind ?? ''}:${selected?.id ?? ''}:${menu ?? ''}`}
      />

      <EditorSheet
        kind={sheet}
        project={project}
        clip={clip}
        text={text}
        audio={audio}
        overlay={overlay}
        effect={effect}
        timeMs={usePlayhead.getState().timeMs}
        apply={apply}
        onClose={() => setSheet(null)}
        onTextAdded={(tid) => select({ kind: 'text', id: tid })}
        onSelect={onSelect}
        openSheet={setSheet}
        toast={(s) => toast(s)}
        playback={playback}
      />
    </SafeAreaView>
  );
}
