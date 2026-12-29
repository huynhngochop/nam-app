import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { FlashList } from '@shopify/flash-list';
import { AppBar, Dialog, EmptyState, Icon, Segmented, T, useTheme, useToast } from '@nam/ui';
import { goBack } from '../src/hooks';
import { BottomAd } from '../src/ui/adSlots';

type Kind = 'photo' | 'video';
type Item = { uri: string; name: string; size: number; at: number };

function listDir(dir: Directory, ext: RegExp): Item[] {
  if (!dir.exists) return [];
  return dir
    .list()
    .filter((f): f is File => f instanceof File && ext.test(f.name))
    .map((f) => ({ uri: f.uri, name: f.name, size: f.size ?? 0, at: Number(/(\d{12,})/.exec(f.name)?.[1] ?? 0) }))
    .sort((a, b) => b.at - a.at);
}

/** Ảnh chụp và video ghi từ camera, lưu trong app. Chia sẻ để gửi đi hoặc lưu vào Ảnh của máy. */
export default function Library() {
  const { c } = useTheme();
  const toast = useToast();
  const [kind, setKind] = useState<Kind>('photo');
  const [items, setItems] = useState<Item[]>([]);
  const [del, setDel] = useState<Item | null>(null);
  const load = useCallback(() => {
    try {
      setItems(
        kind === 'photo'
          ? listDir(new Directory(Paths.document, 'snaps'), /\.jpg$/i)
          : listDir(new Directory(Paths.document, 'recordings'), /\.mp4$/i),
      );
    } catch {
      setItems([]);
    }
  }, [kind]);
  useEffect(load, [load]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingHorizontal: 16, gap: 8 }}>
        <AppBar onBack={() => goBack('/(tabs)/ai')} title="Ảnh và video đã lưu" />
        <Segmented<Kind>
          options={[
            { key: 'photo', label: 'Ảnh chụp' },
            { key: 'video', label: 'Video ghi' },
          ]}
          value={kind}
          onChange={setKind}
        />
      </View>
      <View style={{ flex: 1, paddingHorizontal: 12, paddingTop: 8 }}>
        <FlashList
          data={items}
          numColumns={2}
          keyExtractor={(i) => i.uri}
          ListEmptyComponent={
            <EmptyState
              icon={kind === 'photo' ? 'image' : 'film'}
              title="Chưa có gì"
              body="Ảnh chụp và video ghi ở màn xem camera sẽ nằm ở đây."
            />
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Chia sẻ ${item.name}`}
              onPress={() =>
                void Sharing.shareAsync(item.uri).catch(() => toast('Không chia sẻ được', { tone: 'error' }))
              }
              onLongPress={() => setDel(item)}
              style={{
                flex: 1,
                margin: 4,
                aspectRatio: 16 / 9,
                borderRadius: 8,
                overflow: 'hidden',
                backgroundColor: c.surface2,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {kind === 'photo' ? (
                <Image source={{ uri: item.uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
              ) : (
                <>
                  <Icon name="film" size={28} />
                  <T v="caption" muted>
                    {(item.size / 1_048_576).toFixed(1)} MB
                  </T>
                </>
              )}
            </Pressable>
          )}
        />
        <T v="caption" muted center style={{ paddingVertical: 8 }}>
          Chạm để chia sẻ hoặc lưu vào Ảnh · giữ để xoá
        </T>
      </View>
      <BottomAd />
      <Dialog
        visible={!!del}
        title={kind === 'photo' ? 'Xoá ảnh này?' : 'Xoá video này?'}
        body="Tệp bị xoá khỏi máy, không khôi phục được."
        confirm="Xoá"
        cancel="Huỷ"
        destructive
        onCancel={() => setDel(null)}
        onConfirm={() => {
          const it = del;
          setDel(null);
          if (!it) return;
          try {
            new File(it.uri).delete();
            toast('Đã xoá');
            load();
          } catch {
            toast('Không xoá được', { tone: 'error' });
          }
        }}
      />
    </View>
  );
}
