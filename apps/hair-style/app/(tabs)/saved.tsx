import React, { useCallback, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { Button, Dialog, EmptyState, Icon, Row, Screen, T, useLayout, useTheme } from '@nam/ui';
import { useHair, type Look } from '../../src/store';
import { remove } from '../../src/files';

const Cell = React.memo(function Cell({
  look,
  size,
  selected,
  selecting,
  onPress,
  onLongPress,
}: {
  look: Look;
  size: number;
  selected: boolean;
  selecting: boolean;
  onPress: (id: string) => void;
  onLongPress: (id: string) => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => onPress(look.id)}
      onLongPress={() => onLongPress(look.id)}
      accessibilityLabel={selecting ? (selected ? 'Bỏ chọn ảnh' : 'Chọn ảnh') : 'Mở ảnh đã lưu'}
      style={{ padding: 3 }}
    >
      <Image source={{ uri: look.uri }} style={{ width: size - 6, height: (size - 6) * 1.25, borderRadius: 10 }} />
      {look.ai ? (
        <View
          style={{
            position: 'absolute',
            left: 8,
            bottom: 8,
            backgroundColor: c.a,
            borderRadius: 6,
            paddingHorizontal: 5,
          }}
        >
          <T v="micro" color={c.onAccent}>
            AI
          </T>
        </View>
      ) : null}
      {selecting ? (
        <View
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: selected ? c.a : 'rgba(0,0,0,0.35)',
            borderWidth: 2,
            borderColor: '#fff',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {selected ? <Icon name="check" size={14} color="#fff" /> : null}
        </View>
      ) : null}
    </Pressable>
  );
});

/** Đã lưu: lưới ảnh; giữ một ảnh để chọn, chọn 2 đến 4 ảnh để so sánh hoặc xoá. */
export default function Saved() {
  const layout = useLayout();
  const looks = useHair((s) => s.looks);
  const removeLooks = useHair((s) => s.removeLooks);
  const [sel, setSel] = useState<string[]>([]);
  const [ask, setAsk] = useState(false);
  const selecting = sel.length > 0;
  const cols = layout.width >= 700 ? 5 : 3;
  const size = (Math.min(layout.width, 1100) - 24) / cols;

  const toggle = useCallback(
    (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id])),
    [],
  );
  const press = useCallback(
    (id: string) => (selecting ? toggle(id) : router.push({ pathname: '/look/[id]', params: { id } })),
    [selecting, toggle],
  );

  const del = () => {
    looks.filter((l) => sel.includes(l.id)).forEach((l) => remove(l.uri));
    removeLooks(sel);
    setSel([]);
    setAsk(false);
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 4 }}>
        <Row between>
          <T v="display" accessibilityRole="header">
            Đã lưu
          </T>
          {selecting ? <Button title="Huỷ chọn" size="sm" variant="text" onPress={() => setSel([])} /> : null}
        </Row>
        <T v="caption" muted>
          {looks.length ? 'Giữ một ảnh để chọn, so sánh 2 đến 4 ảnh.' : 'Ảnh bạn lưu khi thử tóc sẽ nằm ở đây.'}
        </T>
      </View>
      {looks.length ? (
        <FlashList
          data={looks}
          numColumns={cols}
          keyExtractor={(l) => l.id}
          extraData={sel}
          contentContainerStyle={{ padding: 12 }}
          renderItem={({ item }) => (
            <Cell
              look={item}
              size={size}
              selected={sel.includes(item.id)}
              selecting={selecting}
              onPress={press}
              onLongPress={toggle}
            />
          )}
        />
      ) : (
        <EmptyState
          icon="image"
          title="Chưa có ảnh nào"
          body="Thử một kiểu tóc rồi bấm Lưu ảnh."
          action="Thử tóc ngay"
          onAction={() => router.push('/(tabs)/try')}
        />
      )}
      {selecting ? (
        <Row gap={8} style={{ padding: 12 }}>
          <View style={{ flex: 1 }}>
            <Button
              title={`So sánh (${sel.length})`}
              icon="columns"
              full
              disabled={sel.length < 2 || sel.length > 4}
              onPress={() => router.push({ pathname: '/compare', params: { ids: sel.join(',') } })}
            />
          </View>
          <Button title="Xoá" icon="trash-2" variant="danger" onPress={() => setAsk(true)} />
        </Row>
      ) : null}
      <Dialog
        visible={ask}
        title={`Xoá ${sel.length} ảnh?`}
        body="Ảnh sẽ bị xoá khỏi máy, không lấy lại được."
        confirm="Xoá"
        cancel="Giữ lại"
        destructive
        onConfirm={del}
        onCancel={() => setAsk(false)}
      />
    </Screen>
  );
}
