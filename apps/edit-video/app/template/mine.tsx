import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { uid } from '@nam/core';
import { AppBar, Button, Dialog, EmptyState, ListItem, Screen, Sheet, TextField, Thumb, useToast } from '@nam/ui';
import { engineAvailable, probe } from '../../src/engine';
import { formatMs } from '../../src/editor/ops';
import { musicUri, BUILT_IN_MUSIC } from '../../src/resources/music';
import { useProjects } from '../../src/store/projects';
import { useUserTemplates } from '../../src/store/userTemplates';
import {
  applyUserTemplate,
  parseUserTemplate,
  serializeUserTemplate,
  userTemplateDurationMs,
  type UserTemplate,
} from '../../src/templates/user';
import type { MediaRef } from '../../src/templates';
import { persistProjectMedia, pickMedia } from '../../src/ui/media';
import { editor3 } from '../../src/i18n/editor3';

const s = editor3.userTemplates;

/** "Mẫu của tôi": mẫu tự tạo từ trình sửa. Dùng (chọn ảnh/video → mở trình sửa), đổi tên, chia sẻ, xoá, nhập từ file. */
export default function MyTemplates() {
  const toast = useToast();
  const list = useUserTemplates((x) => x.list);
  const [cur, setCur] = useState<UserTemplate | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState<UserTemplate | null>(null);
  const [busy, setBusy] = useState(false);

  const use = useCallback(
    async (tpl: UserTemplate) => {
      setCur(null);
      const picked = await pickMedia({ max: Math.max(tpl.slots.length, 1) });
      if (!picked.length) return;
      setBusy(true);
      try {
        const refs: MediaRef[] = [];
        for (const m of picked) {
          let durationMs = m.durationMs ?? undefined;
          if (m.kind === 'video' && !(durationMs && durationMs > 0) && engineAvailable)
            durationMs = (await probe(m.uri).catch(() => ({ durationMs: 0 }))).durationMs;
          if (m.kind === 'video' && !(durationMs && durationMs > 0)) continue;
          refs.push({ uri: m.uri, kind: m.kind, durationMs });
        }
        let music: { uri: string; durationMs: number } | undefined;
        const track = BUILT_IN_MUSIC.find((x) => x.id === tpl.musicId);
        if (track) music = { uri: await musicUri(track), durationMs: track.durationMs };
        const now = Date.now();
        const built = applyUserTemplate(tpl, refs, { projectId: uid(), now, music });
        useProjects.getState().put(persistProjectMedia(built));
        router.replace({ pathname: '/editor/[id]', params: { id: built.id } });
      } catch {
        toast(s.failed);
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );

  const share = useCallback(
    async (tpl: UserTemplate) => {
      setCur(null);
      try {
        const f = new File(Paths.cache, `mau-${tpl.id}.evtemplate.json`);
        f.create({ overwrite: true });
        f.write(serializeUserTemplate(tpl));
        if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(f.uri, { mimeType: 'application/json' });
      } catch {
        toast(s.failed);
      }
    },
    [toast],
  );

  const importFile = useCallback(async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/*'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets?.length) return;
    try {
      const text = await new File(res.assets[0].uri).text();
      const tpl = parseUserTemplate(text, uid(), Date.now());
      if (!tpl) return toast(s.badFile);
      useUserTemplates.getState().add(tpl);
      toast(s.imported);
    } catch {
      toast(s.badFile);
    }
  }, [toast]);

  return (
    <Screen>
      <AppBar title={s.title} onBack={() => (router.canGoBack() ? router.back() : router.replace('/templates'))} />
      {busy ? <ActivityIndicator style={{ margin: 16 }} /> : null}
      {list.length === 0 ? (
        <EmptyState icon="layout" title={s.empty} body={s.emptyBody} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
          {list.map((tpl) => (
            <ListItem
              key={tpl.id}
              left={<Thumb icon="layout" />}
              title={tpl.name}
              subtitle={s.meta(tpl.slots.length, formatMs(userTemplateDurationMs(tpl)), tpl.aspect)}
              onPress={() => setCur(tpl)}
            />
          ))}
        </ScrollView>
      )}
      <View style={{ padding: 16 }}>
        <Button title={s.import} onPress={() => void importFile()} />
      </View>

      <Sheet visible={!!cur} onClose={() => setCur(null)} title={cur?.name ?? ''}>
        <ListItem left={<Thumb icon="play" />} title={s.use} onPress={() => cur && void use(cur)} />
        <ListItem
          left={<Thumb icon="edit-3" />}
          title={s.rename}
          onPress={() => {
            if (cur) setRenaming({ id: cur.id, name: cur.name });
            setCur(null);
          }}
        />
        <ListItem left={<Thumb icon="share-2" />} title={s.share} onPress={() => cur && void share(cur)} />
        <ListItem
          left={<Thumb icon="trash-2" />}
          title={s.remove}
          onPress={() => {
            setConfirmDel(cur);
            setCur(null);
          }}
        />
      </Sheet>

      <Sheet
        visible={!!renaming}
        onClose={() => setRenaming(null)}
        title={s.rename}
        footer={
          <Button
            title={s.save}
            onPress={() => {
              if (renaming) useUserTemplates.getState().rename(renaming.id, renaming.name);
              setRenaming(null);
            }}
          />
        }
      >
        <TextField
          value={renaming?.name ?? ''}
          onChangeText={(name) => setRenaming((r) => (r ? { ...r, name } : r))}
          autoFocus
          maxLength={60}
          accessibilityLabel={s.rename}
        />
      </Sheet>

      <Dialog
        visible={!!confirmDel}
        title={s.removeTitle(confirmDel?.name ?? '')}
        body={s.removeBody}
        confirm={s.remove}
        cancel={s.cancel}
        destructive
        onCancel={() => setConfirmDel(null)}
        onConfirm={() => {
          if (confirmDel) useUserTemplates.getState().remove(confirmDel.id);
          setConfirmDel(null);
        }}
      />
    </Screen>
  );
}
