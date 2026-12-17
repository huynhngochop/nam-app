import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { AppBar, Button, Dialog, EmptyState, ListItem, Screen, Sheet, TextField } from '@nam/ui';
import { selectProjectList, useProjects } from '../../src/store/projects';
import { ProjectCard } from '../../src/ui/components';
import { deleteUnused } from '../../src/ui/media';
import { rename } from '../../src/editor/ops';
import type { Project } from '../../src/editor/model';
import { t } from '../../src/i18n';

/** Sau khi xoá dự án: dọn file media không còn dự án nào dùng (để sau, không chặn giao diện). */
function cleanMedia() {
  setTimeout(() => {
    const used = new Set<string>();
    for (const p of Object.values(useProjects.getState().byId)) {
      for (const c of p.main) used.add(c.uri);
      for (const a of p.audio ?? []) used.add(a.uri);
    }
    deleteUnused(used);
  }, 500);
}

export default function Projects() {
  const list = useProjects(selectProjectList);
  const [menu, setMenu] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  const open = useCallback((id: string) => router.push({ pathname: '/editor/[id]', params: { id } }), []);
  const render = useCallback(
    ({ item }: { item: Project }) => <ProjectCard p={item} onPress={open} onLongPress={setMenu} />,
    [open],
  );
  const current = menu ? useProjects.getState().byId[menu] : null;

  return (
    <Screen>
      <AppBar title={t.projects.title} large />
      <View style={{ flex: 1 }}>
        <FlashList
          data={list}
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
        <ListItem
          title={t.common.rename}
          left={null}
          onPress={() => {
            if (current) setRenaming({ id: current.id, name: current.name ?? '' });
            setMenu(null);
          }}
        />
        <ListItem
          title={t.common.duplicate}
          onPress={() => {
            if (current) useProjects.getState().duplicate(current.id);
            setMenu(null);
          }}
        />
        <ListItem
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
              const p = renaming && useProjects.getState().byId[renaming.id];
              if (p) useProjects.getState().put(rename(p, renaming.name, Date.now()));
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
        title={t.projects.deleteTitle}
        body={t.projects.deleteBody}
        confirm={t.common.delete}
        cancel={t.common.cancel}
        destructive
        onCancel={() => setConfirmDel(null)}
        onConfirm={() => {
          if (confirmDel) useProjects.getState().remove(confirmDel);
          setConfirmDel(null);
          cleanMedia();
        }}
      />
    </Screen>
  );
}
