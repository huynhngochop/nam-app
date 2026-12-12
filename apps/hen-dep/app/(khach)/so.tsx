import React, { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import {
  Button,
  Card,
  Chip,
  Chips,
  EmptyState,
  Icon,
  ListItem,
  Row,
  Screen,
  SectionHeader,
  Sheet,
  T,
  TextField,
  useTheme,
  useToast,
} from '@nam/ui';
import { shortDate } from '@nam/core';
import { useKhach } from '../../src/khach/store';
import { dropLocal, keepLocal, pickPhoto } from '../../src/photos';
import { serviceNames } from '../../src/khach/view';
import type { KJournal } from '../../src/khach/types';

type Draft = Omit<KJournal, 'id' | 'at'> & { id?: string; at?: number };

function PhotoSlot({
  uri,
  label,
  onPick,
  onClear,
}: {
  uri?: string;
  label: string;
  onPick: () => void;
  onClear: () => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPick}
      onLongPress={onClear}
      accessibilityLabel={`${label}: chạm để chọn ảnh, giữ để bỏ`}
      style={{
        flex: 1,
        aspectRatio: 3 / 4,
        borderRadius: 12,
        backgroundColor: c.surface2,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: '100%', height: '100%' }} />
      ) : (
        <Icon name="camera" color={c.inkMuted} />
      )}
      <View style={{ position: 'absolute', bottom: 6, left: 8 }}>
        <T v="micro" color={uri ? '#fff' : c.inkMuted}>
          {label}
        </T>
      </View>
    </Pressable>
  );
}

/** Tab Sổ làm đẹp: ảnh trước / sau, ghi chú, "Làm y như lần này". Chỉ lưu trên máy, ảnh tự xóa sau 12 tháng. */
export default function BeautyJournal() {
  const { c } = useTheme();
  const toast = useToast();
  const journal = useKhach((s) => s.journal);
  const shops = useKhach((s) => s.shops);
  const [draft, setDraft] = useState<Draft | null>(null);

  const noted = new Set(journal.map((j) => `${j.slug}|${j.at}`));
  const recent = shops
    .flatMap((shop) =>
      (shop.me?.bookings ?? [])
        .filter((b) => b.status === 'completed' && b.startAt > Date.now() - 60 * 86400000)
        .map((b) => ({ shop, b })),
    )
    .filter(({ shop, b }) => !noted.has(`${shop.slug}|${b.startAt}`))
    .slice(0, 3);

  const pick = async (key: 'before' | 'after') => {
    try {
      const uri = await pickPhoto('library', 900, 0.55);
      if (!uri || !draft) return;
      if (draft[key]) dropLocal(draft[key]);
      setDraft({ ...draft, [key]: keepLocal(uri) });
    } catch {
      toast('Chưa chọn được ảnh.', { tone: 'error' });
    }
  };

  const save = () => {
    if (!draft) return;
    const st = useKhach.getState();
    if (draft.id) st.patchJournal(draft.id, draft);
    else st.addJournal(draft);
    setDraft(null);
  };

  return (
    <Screen scroll>
      <Row between style={{ paddingTop: 8 }}>
        <T v="display" accessibilityRole="header">
          Sổ làm đẹp
        </T>
        <Button title="Ghi mới" size="sm" icon="plus" onPress={() => setDraft({})} />
      </Row>
      <T v="caption" muted>
        Ảnh chỉ lưu trên máy bạn và tự xóa sau 12 tháng. Bạn tự quyết có gửi cho ai hay không.
      </T>

      {recent.length ? <SectionHeader title="Lần làm gần đây chưa ghi" /> : null}
      {recent.map(({ shop, b }) => (
        <ListItem
          key={b.id}
          title={serviceNames(shop.page, b.serviceIds)}
          subtitle={`${shop.name} · ${shortDate(new Date(b.startAt))}`}
          right={
            <Button
              title="Ghi lại"
              size="sm"
              variant="secondary"
              onPress={() =>
                setDraft({
                  slug: shop.slug,
                  shopName: shop.name,
                  at: b.startAt,
                  serviceIds: b.serviceIds,
                  serviceNames: serviceNames(shop.page, b.serviceIds),
                  staffId: b.staffId,
                })
              }
            />
          }
        />
      ))}

      {journal.length ? null : (
        <EmptyState
          icon="book-open"
          title="Sổ còn trống"
          body="Chụp ảnh trước và sau mỗi lần làm để lần sau làm y như vậy."
        />
      )}
      {journal.map((j) => (
        <Card key={j.id} onPress={() => setDraft(j)}>
          <Row between>
            <T v="headline">{j.serviceNames || 'Lần làm đẹp'}</T>
            <T v="caption" muted>
              {shortDate(new Date(j.at))}
            </T>
          </Row>
          {j.shopName ? (
            <T v="caption" muted>
              {j.shopName}
            </T>
          ) : null}
          {j.before || j.after ? (
            <Row gap={8}>
              {[j.before, j.after].map((u, i) =>
                u ? (
                  <Image key={i} source={{ uri: u }} style={{ flex: 1, aspectRatio: 3 / 4, borderRadius: 10 }} />
                ) : null,
              )}
            </Row>
          ) : null}
          {j.note ? <T>{j.note}</T> : null}
          <Row gap={8} wrap>
            {j.slug ? (
              <Button
                title="Làm y như lần này"
                size="sm"
                icon="repeat"
                onPress={() =>
                  router.push({
                    pathname: '/k/book',
                    params: { s: j.slug!, svc: (j.serviceIds ?? []).join(','), staff: j.staffId ?? '' },
                  } as never)
                }
              />
            ) : null}
            {j.after && Sharing ? (
              <Button
                title="Gửi ảnh"
                size="sm"
                variant="secondary"
                icon="share"
                onPress={() => Sharing.shareAsync(j.after!).catch(() => {})}
              />
            ) : null}
          </Row>
        </Card>
      ))}

      <Sheet
        visible={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Sửa ghi chép' : 'Ghi lần làm đẹp'}
        footer={
          <Row gap={8}>
            {draft?.id ? (
              <Button
                title="Xóa"
                variant="danger"
                onPress={() => {
                  dropLocal(draft.before);
                  dropLocal(draft.after);
                  useKhach.getState().removeJournal(draft.id!);
                  setDraft(null);
                }}
              />
            ) : null}
            <Button title="Lưu" full onPress={save} style={{ flex: 1 }} />
          </Row>
        }
      >
        {draft ? (
          <View style={{ gap: 12 }}>
            {shops.length && !draft.id ? (
              <Chips scroll>
                {shops.map((s) => (
                  <Chip
                    key={s.slug}
                    label={s.name}
                    selected={draft.slug === s.slug}
                    onPress={() => setDraft({ ...draft, slug: s.slug, shopName: s.name })}
                  />
                ))}
              </Chips>
            ) : null}
            <TextField
              label="Đã làm gì"
              value={draft.serviceNames ?? ''}
              onChangeText={(serviceNames) => setDraft({ ...draft, serviceNames })}
              placeholder="Uốn sóng nhẹ, nhuộm nâu lạnh"
            />
            <Row gap={8}>
              <PhotoSlot
                uri={draft.before}
                label="Trước"
                onPick={() => pick('before')}
                onClear={() => setDraft({ ...draft, before: undefined })}
              />
              <PhotoSlot
                uri={draft.after}
                label="Sau"
                onPick={() => pick('after')}
                onClear={() => setDraft({ ...draft, after: undefined })}
              />
            </Row>
            <TextField
              label="Ghi chú (màu, số thuốc, thợ dặn gì)"
              value={draft.note ?? ''}
              multiline
              onChangeText={(note) => setDraft({ ...draft, note })}
            />
            <T v="caption" color={c.inkMuted}>
              Ảnh được nén nhỏ, khoảng 150 KB mỗi ảnh.
            </T>
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
