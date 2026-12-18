import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import {
  AppBar,
  Button,
  Dialog,
  EmptyState,
  ListItem,
  Screen,
  Sheet,
  T,
  TextField,
  Thumb,
  useLayout,
  useToast,
} from '@nam/ui';
import { selectProjectList, useProjects } from '../../src/store/projects';
import { ProjectGridCard } from '../../src/ui/components';
import { deleteUnused } from '../../src/ui/media';
import { formatMs, projectMs } from '../../src/editor/ops';
import type { Project } from '../../src/editor/model';
import { t } from '../../src/i18n';
import { home2 } from '../../src/i18n/home2';

const GAP = 12;

/** Sau khi xoá dự án: dọn file media không còn dự án nào dùng (để sau, không chặn giao diện). */
function cleanMedia() {
  setTimeout(() => {
    const used = new Set<string>();
    for (const p of Object.values(useProjects.getState().byId)) {
      for (const c of p.main) used.add(c.uri);
      for (const a of p.audio ?? []) used.add(a.uri);
      for (const o of p.overlays ?? []) if (o.type === 'sticker') used.add(o.uri);
    }
    deleteUnused(used);
  }, 500);
}

/** Tab Dự án: lưới 2 cột có ảnh bìa, độ dài; giữ một dự án (hoặc nút ⋮) để đổi tên, nhân bản, xoá. */
export default function Projects() {
  const layout = useLayout();
  const toast = useToast();
  const list = useProjects(selectProjectList);
  const [menu, setMenu] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  const cols = layout.columns(2);
  const width = Math.min(layout.width, layout.readableWidth) - layout.gutter * 2;
  const cardW = Math.floor((width - GAP * (cols - 1)) / cols);

  const open = useCallback((id: string) => router.push({ pathname: '/editor/[id]', params: { id } }), []);
  const render = useCallback(
    ({ item }: { item: Project }) => (
      <View style={{ paddingBottom: 18 }}>
        <ProjectGridCard p={item} width={cardW} onPress={open} onMenu={setMenu} />
      </View>
    ),
    [open, cardW],
  );
  const current: Project | null = menu ? (useProjects.getState().byId[menu] ?? null) : null;
  const deleting: Project | null = confirmDel ? (useProjects.getState().byId[confirmDel] ?? null) : null;

  return (
    <Screen>
      <AppBar
        title={t.projects.title}
        large
        right={
          <Button
            title={home2.projects.newProject}
            icon="plus"
            size="sm"
            variant="text"
            full={false}
            onPress={() => router.push('/home')}
          />
        }
      />
      {list.length ? (
        <T v="caption" muted>
          {home2.projects.count(list.length)}
        </T>
      ) : null}
      <View style={{ flex: 1 }}>
        <FlashList
          data={list}
          numColumns={cols}
          keyExtractor={(p) => p.id}
          renderItem={render}
          ListEmptyComponent={
            <EmptyState
              icon="film"
              title={t.projects.empty}
              body={t.projects.emptyBody}
              action={t.home.newProject}
              onAction={() => router.push('/home')}
            />
          }
        />
      </View>

      <Sheet visible={!!current} onClose={() => setMenu(null)} title={current?.name}>
        {current ? (
          <T v="caption" muted>
            {formatMs(projectMs(current))} · {t.projects.clips(current.main.length)} · {current.canvas.aspect}
          </T>
        ) : null}
        <ListItem
          left={<Thumb icon="play" />}
          title={home2.projects.open}
          onPress={() => {
            if (current) open(current.id);
            setMenu(null);
          }}
        />
        <ListItem
          left={<Thumb icon="edit-3" />}
          title={t.common.rename}
          onPress={() => {
            if (current) setRenaming({ id: current.id, name: current.name ?? '' });
            setMenu(null);
          }}
        />
        <ListItem
          left={<Thumb icon="copy" />}
          title={t.common.duplicate}
          onPress={() => {
            if (current && useProjects.getState().duplicate(current.id)) toast(home2.projects.duplicated);
            setMenu(null);
          }}
        />
        <ListItem
          left={<Thumb icon="trash-2" />}
          title={t.common.delete}
          divider={false}
          onPress={() => {
            setConfirmDel(menu);
            setMenu(null);
          }}
        />
      </Sheet>

      <Sheet
        visible={!!renaming}
        onClose={() => setRenaming(null)}
        title={t.projects.renameTitle}
        footer={
          <Button
            title={t.common.save}
            onPress={() => {
              if (renaming) useProjects.getState().rename(renaming.id, renaming.name);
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
          accessibilityLabel={t.projects.renameTitle}
        />
      </Sheet>

      <Dialog
        visible={!!confirmDel}
        title={deleting?.name ? home2.projects.deleteNamed(deleting.name) : t.projects.deleteTitle}
        body={t.projects.deleteBody}
        confirm={t.common.delete}
        cancel={t.common.cancel}
        destructive
        onCancel={() => setConfirmDel(null)}
        onConfirm={() => {
          if (confirmDel) {
            useProjects.getState().remove(confirmDel);
            toast(home2.projects.deleted);
          }
          setConfirmDel(null);
          cleanMedia();
        }}
      />
    </Screen>
  );
}
