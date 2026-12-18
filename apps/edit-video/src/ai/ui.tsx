/**
 * Phần giao diện dùng chung của các màn công cụ AI: khung màn, thẻ tải bộ nhận diện, ô chọn ảnh, trạng thái đang xử lý,
 * xem kết quả và các nút hành động. Màn công cụ không có quảng cáo (quy tắc của luồng AI).
 */
import React, { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, View, type GestureResponderEvent } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Banner, Button, Card, Icon, ProgressBar, Screen, T, radius, useTheme, useToast } from '@nam/ui';
import { aiAvailable, ensureModels, modelStatus, toAiError, type AiModel, type ImageResult } from './index';
import { AI_KINDS_WITHOUT_LABEL, type AiKind } from './types';
import { needsConsent } from './consent';
import { useAiStore } from './store';
import { saveAiImage } from './files';
import { pickMedia } from '../ui/media';
import { ai } from '../i18n/ai';

export type Picked = { uri: string; width: number; height: number };

/** Chọn một ảnh trong máy. null khi người dùng huỷ. */
export async function pickPhoto(): Promise<Picked | null> {
  const [m] = await pickMedia({ images: true, videos: false, max: 1 });
  if (!m || m.kind !== 'image') return null;
  return { uri: m.uri, width: m.width ?? 0, height: m.height ?? 0 };
}

/** Chữ lỗi cho người dùng từ một lỗi bất kỳ. */
export function aiErrorText(e: unknown): string {
  return ai.errors[toAiError(e).code] ?? ai.errors.UNKNOWN;
}

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/ai');
}

/** Mở màn đồng ý trước khi dùng khuôn mặt nếu chưa đồng ý (chỉ thay mặt và hoá thân). */
export function useFaceConsent(kind: AiKind) {
  const hydrated = useAiStore((s) => s.hydrated);
  const consent = useAiStore((s) => s.consent);
  const ok = hydrated && !needsConsent(kind, consent);
  useEffect(() => {
    if (hydrated && needsConsent(kind, consent)) {
      router.replace({ pathname: '/ai/consent', params: { next: `/ai/${kind}` } });
    }
  }, [hydrated, consent, kind]);
  return ok;
}

type ModelPhase = 'checking' | 'ready' | 'missing' | 'downloading' | 'failed';

/** Trạng thái bộ nhận diện của Google cho một công cụ. Không tự tải: chỉ tải khi người dùng bấm. */
export function useModels(models: AiModel[]) {
  const key = models.join(',');
  const [phase, setPhase] = useState<ModelPhase>(models.length ? 'checking' : 'ready');
  const [percent, setPercent] = useState(-1);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    if (!key) return;
    modelStatus(key.split(',') as AiModel[])
      .then((st) => {
        if (!alive.current) return;
        const all = Object.values(st);
        // 'unknown': máy không trả lời được, cứ cho chạy; lỗi MODEL_NOT_READY sẽ hiện nếu thật sự thiếu.
        setPhase(all.some((s) => s === 'missing') ? 'missing' : 'ready');
      })
      .catch(() => alive.current && setPhase('ready'));
    return () => {
      alive.current = false;
    };
  }, [key]);

  const download = useCallback(async () => {
    setPhase('downloading');
    setPercent(-1);
    useAiStore.getState().markModelsExplained();
    try {
      await ensureModels(key.split(',') as AiModel[], (p) => alive.current && setPercent(p));
      if (alive.current) setPhase('ready');
    } catch {
      if (alive.current) setPhase('failed');
    }
  }, [key]);

  return { phase, percent, ready: phase === 'ready', download };
}

/** Thẻ giải thích và tải bộ nhận diện. Ẩn khi đã sẵn sàng. */
export function ModelCard({ m }: { m: ReturnType<typeof useModels> }) {
  const { c } = useTheme();
  if (m.phase === 'ready' || m.phase === 'checking') return null;
  return (
    <Card variant="tint">
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Icon name="download-cloud" size={22} />
        <T v="headline" style={{ flex: 1 }}>
          {ai.models.title}
        </T>
      </View>
      <T muted>{ai.models.explain}</T>
      {m.phase === 'downloading' ? (
        <View style={{ gap: 6 }}>
          <ProgressBar value={m.percent >= 0 ? m.percent / 100 : 0.05} />
          <T v="caption" muted>
            {ai.models.downloading(m.percent)}
          </T>
        </View>
      ) : (
        <>
          {m.phase === 'failed' ? (
            <T v="caption" color={c.negative} weight="semibold">
              {ai.models.failed}
            </T>
          ) : null}
          <Button title={ai.models.download} icon="download" onPress={m.download} />
        </>
      )}
    </Card>
  );
}

/** Khung chung của màn công cụ: thanh trên, báo không dùng được, nội dung cuộn, nút chính cố định ở đáy. */
export function ToolScreen({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <Screen scroll footer={aiAvailable ? footer : undefined}>
      <AppBar title={title} onBack={goBack} />
      {aiAvailable ? children : <Banner tone="negative" icon="alert-circle" text={ai.hub.unavailable} />}
    </Screen>
  );
}

/** Ô chọn ảnh: ảnh nhỏ đã chọn, hoặc chỗ trống mời chọn. */
export function PhotoSlot({
  label,
  hint,
  photo,
  onPick,
  disabled,
}: {
  label: string;
  hint?: string;
  photo: Picked | null;
  onPick: () => void;
  disabled?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={photo ? `${label}: ${ai.common.changePhoto}` : `${label}: ${ai.common.pickPhoto}`}
      disabled={disabled}
      onPress={onPick}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: c.line,
        backgroundColor: c.surface,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: radius.sm,
          backgroundColor: c.surface2,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {photo ? (
          <Image source={{ uri: photo.uri }} style={{ width: 64, height: 64 }} resizeMode="cover" />
        ) : (
          <Icon name="image" size={24} color={c.inkMuted} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="headline">{label}</T>
        {hint ? (
          <T v="caption" muted>
            {hint}
          </T>
        ) : null}
      </View>
      <T accent weight="semibold">
        {photo ? ai.common.changePhoto : ai.common.pickPhoto}
      </T>
    </Pressable>
  );
}

/** Thẻ "đang xử lý trên máy". */
export function BusyCard() {
  return (
    <Card variant="fill">
      <T v="headline">{ai.common.processing}</T>
      <T v="caption" muted>
        {ai.common.processingSub}
      </T>
      <ProgressBar value={0.6} />
    </Card>
  );
}

export function ErrorCard({ text }: { text: string | null }) {
  if (!text) return null;
  return <Banner tone="negative" icon="alert-circle" text={text} />;
}

/** Ảnh kết quả, giữ đúng tỉ lệ. Nền ô vuông xám nhạt để thấy phần trong suốt. */
export function ResultImage({ image, maxHeight = 460 }: { image: ImageResult; maxHeight?: number }) {
  const { c } = useTheme();
  const ratio = image.width > 0 && image.height > 0 ? image.width / image.height : 1;
  return (
    <View
      style={{
        alignSelf: 'center',
        width: '100%',
        maxHeight,
        aspectRatio: ratio,
        maxWidth: maxHeight * ratio,
        borderRadius: radius.md,
        overflow: 'hidden',
        backgroundColor: c.surface2,
      }}
    >
      <Image source={{ uri: image.uri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
    </View>
  );
}

/**
 * So trước/sau trong một khung: ảnh sau phủ cả khung, ảnh trước hiện bên trái vạch dọc. Kéo hay chạm để dời vạch;
 * trình đọc màn hình tăng/giảm 10%.
 */
export function BeforeAfter({
  before,
  after,
  maxHeight = 460,
}: {
  before: string;
  after: ImageResult;
  maxHeight?: number;
}) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const [split, setSplit] = useState(0.5);
  const ratio = after.width > 0 && after.height > 0 ? after.width / after.height : 1;
  const move = (e: GestureResponderEvent) => {
    if (w > 0) setSplit(Math.max(0, Math.min(1, e.nativeEvent.locationX / w)));
  };
  const tag = (text: string, side: 'left' | 'right') => (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: 8,
        ...(side === 'left' ? { left: 8 } : { right: 8 }),
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: radius.sm,
        backgroundColor: '#00000099',
      }}
    >
      <T v="caption" color="#FFFFFF" weight="semibold">
        {text}
      </T>
    </View>
  );
  return (
    <View style={{ gap: 6 }}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={ai.style.compareHint}
        accessibilityValue={{ min: 0, max: 100, now: Math.round(split * 100) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          setSplit((v) => Math.max(0, Math.min(1, v + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))))
        }
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={move}
        onResponderMove={move}
        style={{
          alignSelf: 'center',
          width: '100%',
          maxHeight,
          aspectRatio: ratio,
          maxWidth: maxHeight * ratio,
          borderRadius: radius.md,
          overflow: 'hidden',
          backgroundColor: c.surface2,
        }}
      >
        <Image
          source={{ uri: after.uri }}
          style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
          resizeMode="cover"
        />
        <View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: split * w, overflow: 'hidden' }}
        >
          <Image source={{ uri: before }} style={{ width: w, height: '100%' }} resizeMode="cover" />
        </View>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: Math.max(0, split * w - 1),
            width: 2,
            backgroundColor: '#FFFFFF',
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: '50%',
            left: split * w - 14,
            width: 28,
            height: 28,
            marginTop: -14,
            borderRadius: 14,
            backgroundColor: '#FFFFFF',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon name="code" size={14} color="#000000" />
        </View>
        {tag(ai.style.before, 'left')}
        {tag(ai.style.after, 'right')}
      </View>
      <T v="caption" muted center>
        {ai.style.compareHint}
      </T>
    </View>
  );
}

/** Lưu một hay nhiều ảnh vào thư viện, báo kết quả một lần. */
export function useSaveImage() {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const save = useCallback(
    async (uris: string | string[], name: string) => {
      const list = Array.isArray(uris) ? uris : [uris];
      setSaving(true);
      let ok = list.length > 0;
      for (let i = 0; i < list.length; i++) {
        const saved = await saveAiImage(list[i], list.length > 1 ? `${name}-${i + 1}` : name);
        ok = ok && saved;
      }
      setSaving(false);
      toast(ok ? ai.common.saved : ai.common.saveFailed, { tone: ok ? 'success' : 'error' });
    },
    [toast],
  );
  return { saving, save };
}

/** Các nút sau khi có kết quả: mở trình sửa, lưu ảnh, báo cáo. */
export function ResultActions({
  kind,
  onOpen,
  onSave,
  saving,
  opening,
  openLabel,
  extra,
}: {
  kind: AiKind;
  onOpen?: () => void;
  onSave?: () => void;
  saving?: boolean;
  opening?: boolean;
  openLabel?: string;
  extra?: ReactNode;
}) {
  return (
    <View style={{ gap: 10 }}>
      {onOpen ? (
        <Button title={openLabel ?? ai.common.openEditor} icon="film" onPress={onOpen} loading={opening} />
      ) : null}
      {extra}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {onSave ? (
          <Button title={ai.common.saveImage} icon="download" variant="secondary" onPress={onSave} loading={saving} />
        ) : null}
        <Button
          title={ai.common.report}
          icon="flag"
          variant="secondary"
          onPress={() => router.push({ pathname: '/ai/report', params: { tool: kind } })}
        />
      </View>
      <T v="caption" muted center>
        {kind === 'face-swap'
          ? ai.common.aiLabelLocked
          : AI_KINDS_WITHOUT_LABEL.includes(kind)
            ? ai.enhance.noLabel
            : ai.common.aiLabelNote}
      </T>
    </View>
  );
}

/** Chạy một việc AI: giữ cờ đang chạy và chữ lỗi. */
export function useAiRun() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async <R,>(fn: () => Promise<R>): Promise<R | null> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(aiErrorText(e));
      return null;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, run };
}

/** Tên file ảnh lưu vào thư viện (chỉ chữ thường, số, gạch nối), theo giờ máy. */
export function aiFileName(kind: AiKind, now: number): string {
  const d = new Date(now);
  const p = (x: number) => String(x).padStart(2, '0');
  return `ai-${kind}-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** Tên dự án theo công cụ và giờ máy. */
export function aiName(kind: AiKind, now: number): string {
  const d = new Date(now);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${ai.tools[kind].title} ${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}`;
}
