import React, { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { uid } from '@nam/core';
import {
  AppBar,
  Button,
  EmptyState,
  Icon,
  ProgressBar,
  Screen,
  SectionHeader,
  T,
  TextField,
  radius,
  useTheme,
  useToast,
} from '@nam/ui';
import type { MediaInput } from '../../../src/editor/ops';
import {
  clearSlot,
  emptySlots,
  fillSlots,
  filledCount,
  firstEmpty,
  isComplete,
  moveSlot,
  replaceSlot,
  slotMedia,
  swapSlots,
  type SlotFill,
} from '../../../src/features/template-use';
import { useProjects, useTemplatePrefs } from '../../../src/store/projects';
import { MediaThumb } from '../../../src/ui/components';
import { persistProjectMedia, pickMedia } from '../../../src/ui/media';
import { cardOf, projectFromTemplate, templateById, type TemplateDef } from '../../../src/ui/templateSource';
import { isPremiumTemplate } from '../../../src/monetize';
import { UnlockSheet, perksNow } from '../../../src/ui/perks';
import { t } from '../../../src/i18n';
import { home2 } from '../../../src/i18n/home2';

const CELL_W = 84;
const CELL_H = 112;
const sec = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} giây`;

const SlotCell = memo(function SlotCell({
  index,
  media,
  slot,
  selected,
  onPress,
}: {
  index: number;
  media: MediaInput | null;
  slot: TemplateDef['slots'][number];
  selected: boolean;
  onPress: (i: number) => void;
}) {
  const { c } = useTheme();
  const kind = media ? (media.kind === 'video' ? home2.use.video : home2.use.photo) : '';
  return (
    <Pressable
      onPress={() => onPress(index)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={
        media
          ? home2.use.slotFilled(index + 1, kind, sec(slot.durationMs))
          : home2.use.slotEmpty(index + 1, sec(slot.durationMs))
      }
      style={({ pressed }) => ({ width: CELL_W, gap: 4, opacity: pressed ? 0.8 : 1 })}
    >
      <View
        style={{
          width: CELL_W,
          height: CELL_H,
          borderRadius: radius.sm,
          borderWidth: selected ? 3 : media ? 0 : 1.5,
          borderStyle: media || selected ? 'solid' : 'dashed',
          borderColor: selected ? c.a : c.line,
          backgroundColor: c.surface2,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {media ? (
          <MediaThumb uri={media.uri} kind={media.kind} width={CELL_W} height={CELL_H} rounded={false} />
        ) : (
          <>
            <Icon name="plus" size={24} color={c.inkMuted} />
            <Icon
              name={slot.kind === 'video' ? 'film' : 'image'}
              size={12}
              color={c.inkMuted}
              style={{ marginTop: 4 }}
            />
          </>
        )}
        <View
          style={{
            position: 'absolute',
            left: 4,
            top: 4,
            minWidth: 20,
            height: 20,
            borderRadius: 10,
            paddingHorizontal: 5,
            backgroundColor: selected ? c.a : 'rgba(0,0,0,0.55)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <T v="micro" color={selected ? c.onAccent : '#ffffff'}>
            {index + 1}
          </T>
        </View>
        {media?.kind === 'video' ? (
          <View style={{ position: 'absolute', right: 4, bottom: 4 }}>
            <Icon name="video" size={12} color="#ffffff" />
          </View>
        ) : null}
      </View>
      <T v="caption" muted center style={{ fontSize: 11 }}>
        {sec(slot.durationMs)}
      </T>
    </Pressable>
  );
});

/**
 * Dùng mẫu: dải ô theo đúng số ô của mẫu. Chọn nhiều file một lần (lấp ô trống theo thứ tự) hoặc chạm một ô để chọn
 * riêng; chạm ô đã có file để chọn, rồi chạm ô khác để đổi chỗ, hoặc thay / bỏ / dời trái phải. Đủ ô thì áp mẫu và mở
 * trình chỉnh sửa. Không quảng cáo ở màn này (đang làm việc).
 */
export default function UseTemplate() {
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const tpl = useMemo(() => templateById(String(id)), [id]);
  const card = useMemo(() => cardOf(String(id)), [id]);
  const markUsed = useTemplatePrefs((s) => s.markUsed);
  const [slots, setSlots] = useState<SlotFill>(() => emptySlots(tpl?.slots.length ?? 0));
  const [selected, setSelected] = useState<number | null>(null);
  const [texts, setTexts] = useState<string[]>(() => (tpl ? tpl.texts.map(() => '') : []));
  const [busy, setBusy] = useState(false);
  const [askUnlock, setAskUnlock] = useState(false);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/templates'));

  const n = slots.length;
  const done = filledCount(slots);
  const missing = n - done;

  const pickInto = useCallback(
    async (from: number, max: number) => {
      if (max <= 0) return;
      try {
        const media = await pickMedia({ max });
        if (!media.length) return;
        setSlots((s) => {
          const r = fillSlots(s, media, from);
          if (r.used < media.length) toast(home2.use.extraIgnored(media.length - r.used));
          return r.slots;
        });
      } catch {
        toast(t.editor.importFail, { tone: 'error' });
      }
    },
    [toast],
  );

  const replaceAt = useCallback(
    async (i: number) => {
      try {
        const media = await pickMedia({ max: 1 });
        if (media[0]) setSlots((s) => replaceSlot(s, i, media[0]));
      } catch {
        toast(t.editor.importFail, { tone: 'error' });
      }
    },
    [toast],
  );

  const onCell = useCallback(
    (i: number) => {
      if (selected !== null) {
        // Chạm lại ô đang chọn: bỏ chọn. Chạm ô khác: đổi chỗ hai ô.
        if (selected !== i) setSlots((s) => swapSlots(s, selected, i));
        setSelected(null);
        return;
      }
      if (slots[i]) setSelected(i);
      else void pickInto(i, Math.max(1, n - filledCount(slots)));
    },
    [selected, slots, pickInto, n],
  );

  const create = useCallback(async () => {
    const media = slotMedia(slots);
    if (!tpl || !card || !media || busy) return;
    if (isPremiumTemplate(card) && !perksNow()) {
      setAskUnlock(true);
      return;
    }
    setBusy(true);
    try {
      const now = Date.now();
      const built = await projectFromTemplate(tpl, media, { projectId: uid(), name: tpl.name, now, texts });
      const p = persistProjectMedia({ ...built, createdAt: now, updatedAt: now });
      useProjects.getState().put(p);
      markUsed(tpl.id);
      router.replace({ pathname: '/editor/[id]', params: { id: p.id } });
    } catch {
      toast(t.templates.applyFail, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  }, [slots, tpl, card, busy, texts, markUsed, toast]);

  if (!tpl || !card) {
    return (
      <Screen>
        <AppBar onBack={back} />
        <EmptyState
          icon="layout"
          title={t.templates.notFound}
          action={t.common.goHome}
          onAction={() => router.replace('/home')}
        />
      </Screen>
    );
  }

  const shortVideo = slots.some((m, i) => m?.kind === 'video' && (m.durationMs ?? 0) < tpl.slots[i].durationMs);
  const hint = selected !== null ? home2.use.hintSwap : isComplete(slots) ? home2.use.hintReady : home2.use.hintEmpty;

  return (
    <Screen
      scroll
      footer={
        <Button
          title={busy ? home2.use.creating : isComplete(slots) ? home2.use.create : home2.use.missing(missing)}
          icon="film"
          disabled={!isComplete(slots)}
          loading={busy}
          onPress={create}
        />
      }
    >
      <AppBar onBack={back} title={home2.use.title} />
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T v="headline" numberOfLines={1} style={{ flex: 1 }}>
            {tpl.name}
          </T>
          <T v="caption" muted>
            {home2.use.progress(done, n)}
          </T>
        </View>
        <ProgressBar value={n ? done / n : 0} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {tpl.slots.map((s, i) => (
          <SlotCell key={i} index={i} media={slots[i]} slot={s} selected={selected === i} onPress={onCell} />
        ))}
      </ScrollView>
      <T v="caption" muted>
        {hint}
      </T>

      {selected !== null && slots[selected] ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Button
            title={home2.use.replace}
            icon="refresh-cw"
            variant="secondary"
            size="sm"
            full={false}
            onPress={() => {
              const i = selected;
              setSelected(null);
              void replaceAt(i);
            }}
          />
          <Button
            title={home2.use.clear}
            icon="x"
            variant="secondary"
            size="sm"
            full={false}
            onPress={() => {
              setSlots((s) => clearSlot(s, selected));
              setSelected(null);
            }}
          />
          <Button
            title={home2.use.left}
            icon="chevron-left"
            variant="secondary"
            size="sm"
            full={false}
            disabled={selected === 0}
            onPress={() => {
              setSlots((s) => moveSlot(s, selected, selected - 1));
              setSelected(selected - 1);
            }}
          />
          <Button
            title={home2.use.right}
            icon="chevron-right"
            variant="secondary"
            size="sm"
            full={false}
            disabled={selected === n - 1}
            onPress={() => {
              setSlots((s) => moveSlot(s, selected, selected + 1));
              setSelected(selected + 1);
            }}
          />
        </View>
      ) : missing > 0 ? (
        <Button
          title={done ? home2.use.pickMore(missing) : home2.use.pickAll}
          icon="image"
          variant="secondary"
          onPress={() => void pickInto(Math.max(0, firstEmpty(slots)), missing)}
        />
      ) : null}

      {shortVideo ? (
        <T v="caption" muted>
          {home2.use.videoShort}
        </T>
      ) : null}

      {tpl.texts.length ? (
        <>
          <SectionHeader title={home2.use.texts} />
          {tpl.texts.map((x, i) => (
            <TextField
              key={i}
              label={home2.use.textField(i + 1)}
              placeholder={x.text}
              value={texts[i] ?? ''}
              onChangeText={(v) => setTexts((old) => old.map((o, j) => (j === i ? v : o)))}
              maxLength={80}
            />
          ))}
        </>
      ) : null}
      <UnlockSheet
        visible={askUnlock}
        what={t.templates.premiumWhat}
        onClose={() => setAskUnlock(false)}
        onUnlocked={() => void create()}
      />
    </Screen>
  );
}
