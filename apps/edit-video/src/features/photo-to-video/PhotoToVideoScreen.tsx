// Màn "Video từ ảnh": chọn ảnh, sắp thứ tự, chọn khung, nhạc, kiểu, rồi dựng dự án và mở trình chỉnh sửa.
// Phần A gắn màn này vào route và truyền onCreate (mở trình chỉnh sửa) cùng danh sách nhạc.
import React, { memo, useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import * as ImagePicker from 'expo-image-picker';
import {
  AppBar,
  Button,
  Chip,
  Chips,
  EmptyState,
  Icon,
  Screen,
  Segmented,
  Stepper,
  T,
  TextField,
  Toggle,
  useTheme,
} from '@nam/ui';
import { pickAudio } from '../../ui/media';
import { home2 } from '../../i18n/home2';
import { analyzeMusic, BeatSourceError } from './beatSource';
import {
  buildPhotoVideo,
  MAX_PHOTOS,
  PhotoVideoError,
  type MusicInput,
  type PhotoVideoOptions,
} from './buildPhotoVideo';
import type { Project } from '../../engine/types';
import type { PhotoAspect } from './geometry';
import { movePhoto, sortByTaken, toPickedPhotos, type PickedPhoto } from './photoList';
import type { TransitionMood } from './transitions';

export interface MusicChoice extends MusicInput {
  id: string;
  title: string;
}

export interface PhotoToVideoScreenProps {
  /** Nhạc đóng sẵn trong app (do phần template/tài nguyên cung cấp). */
  music?: MusicChoice[];
  /** Nhận dự án đã dựng: lưu và mở trình chỉnh sửa. */
  onCreate: (project: Project) => void;
  onBack?: () => void;
  /** Mở từ nút "Ghép theo nhịp": bật sẵn khớp nhịp và gợi ý chọn nhạc. */
  initialBeatSync?: boolean;
}

const ASPECTS: { key: PhotoAspect; label: string }[] = [
  { key: '9:16', label: '9:16' },
  { key: '1:1', label: '1:1' },
  { key: '4:5', label: '4:5' },
  { key: '16:9', label: '16:9' },
];
const MOODS: { key: TransitionMood; label: string }[] = [
  { key: 'calm', label: 'Nhẹ nhàng' },
  { key: 'energetic', label: 'Sôi động' },
];
const COLS = 4;

const Thumb = memo(function Thumb({
  photo,
  index,
  selected,
  onPress,
  onRemove,
}: {
  photo: PickedPhoto;
  index: number;
  selected: boolean;
  onPress: (i: number) => void;
  onRemove: (i: number) => void;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => onPress(index)}
      accessibilityLabel={`Ảnh ${index + 1}${selected ? ', đang chọn để đổi chỗ' : ''}`}
      style={[s.cell, { borderColor: selected ? c.a : 'transparent' }]}
    >
      {/* resizeMethod="resize": Android giải mã ảnh nhỏ bằng ô lưới, không giữ ảnh 12 MP trong bộ nhớ. */}
      <Image source={{ uri: photo.uri }} style={s.img} resizeMethod="resize" fadeDuration={0} />
      <View style={[s.badge, { backgroundColor: selected ? c.a : c.scrim }]}>
        <T v="caption" color={selected ? c.onAccent : '#fff'} weight="semibold">
          {index + 1}
        </T>
      </View>
      {selected ? (
        <Pressable
          onPress={() => onRemove(index)}
          accessibilityLabel="Bỏ ảnh này"
          style={[s.remove, { backgroundColor: c.scrim }]}
          hitSlop={8}
        >
          <Icon name="x" size={14} color="#fff" />
        </Pressable>
      ) : null}
    </Pressable>
  );
});

export function PhotoToVideoScreen({ music = [], onCreate, onBack, initialBeatSync }: PhotoToVideoScreenProps) {
  const { c } = useTheme();
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [aspect, setAspect] = useState<PhotoAspect>('9:16');
  const [mood, setMood] = useState<TransitionMood>('calm');
  const [musicId, setMusicId] = useState<string | null>(initialBeatSync ? null : (music[0]?.id ?? null));
  // Nhạc chọn từ máy (đã dò nhịp). Khớp nhịp: điểm chuyển ảnh hút vào mốc nhịp gần nhất.
  const [deviceMusic, setDeviceMusic] = useState<MusicChoice | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [syncBeats, setSyncBeats] = useState(true);
  const [seconds, setSeconds] = useState(2.5);
  const [title, setTitle] = useState('');
  // Đổi seed = "Kiểu khác": cùng ảnh nhưng chuyển động và chuyển cảnh khác.
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  const [busy, setBusy] = useState(false);

  const pick = useCallback(async () => {
    const room = MAX_PHOTOS - photos.length;
    if (room <= 0) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      orderedSelection: true,
      selectionLimit: room,
      // Không chép ảnh gốc hay nén lại lúc chọn: bộ máy video giải mã thu nhỏ khi dựng.
      quality: 1,
      exif: true,
    });
    if (res.canceled) return;
    const added = toPickedPhotos(res.assets).slice(0, room);
    setPhotos((p) => p.concat(added));
  }, [photos.length]);

  const onCell = useCallback(
    (i: number) => {
      // Chạm một ảnh để chọn, chạm ảnh khác để chuyển ảnh đã chọn tới đó.
      if (selected === null) setSelected(i);
      else {
        if (selected !== i) setPhotos((p) => movePhoto(p, selected, i));
        setSelected(null);
      }
    },
    [selected],
  );
  const onRemove = useCallback((i: number) => {
    setPhotos((p) => p.filter((_, j) => j !== i));
    setSelected(null);
  }, []);

  const allMusic = useMemo(() => (deviceMusic ? [...music, deviceMusic] : music), [music, deviceMusic]);
  const chosenMusic = useMemo(() => allMusic.find((m) => m.id === musicId), [allMusic, musicId]);
  const hasBeats = !!(chosenMusic && (chosenMusic.beatsMs?.length || chosenMusic.bpm));
  const beatSynced = hasBeats && syncBeats;

  const pickDeviceMusic = useCallback(async () => {
    if (analyzing) return;
    const a = await pickAudio().catch(() => null);
    if (!a) return;
    setAnalyzing(true);
    try {
      const r = await analyzeMusic(a.uri);
      const m: MusicChoice = { id: `device:${a.uri}`, title: a.title, uri: a.uri, ...r };
      setDeviceMusic(m);
      setMusicId(m.id);
      setSyncBeats(true);
    } catch (e) {
      Alert.alert(
        home2.beat.fail,
        e instanceof BeatSourceError && e.code === 'noEngine' ? home2.beat.needEngine : undefined,
      );
    } finally {
      setAnalyzing(false);
    }
  }, [analyzing]);

  const create = useCallback(() => {
    if (!photos.length || busy) return;
    setBusy(true);
    try {
      const opts: PhotoVideoOptions = {
        aspect,
        mood,
        seed,
        title,
        music: chosenMusic,
        timing: beatSynced
          ? {
              mode: 'snap',
              perPhotoMs: Math.round(seconds * 1000),
              beatsMs: chosenMusic?.beatsMs,
              bpm: chosenMusic?.bpm,
            }
          : { mode: 'perPhoto', perPhotoMs: Math.round(seconds * 1000) },
      };
      onCreate(buildPhotoVideo(photos, opts));
    } catch (e) {
      Alert.alert('Chưa tạo được video', e instanceof PhotoVideoError ? e.message : 'Có lỗi khi dựng video từ ảnh.');
    } finally {
      setBusy(false);
    }
  }, [photos, busy, aspect, mood, seed, title, chosenMusic, beatSynced, seconds, onCreate]);

  const beatLine = analyzing
    ? home2.beat.analyzing
    : chosenMusic && hasBeats
      ? home2.beat.found(
          chosenMusic.bpm ? String(chosenMusic.bpm).replace('.', ',') : '?',
          chosenMusic.beatsMs?.length ?? 0,
        )
      : chosenMusic
        ? home2.beat.notFound
        : home2.beat.syncSub;

  const renderItem = useCallback(
    ({ item, index }: { item: PickedPhoto; index: number }) => (
      <Thumb photo={item} index={index} selected={selected === index} onPress={onCell} onRemove={onRemove} />
    ),
    [selected, onCell, onRemove],
  );

  return (
    <Screen
      padded={false}
      footer={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            title="Kiểu khác"
            variant="secondary"
            size="md"
            full={false}
            icon="shuffle"
            disabled={!photos.length}
            onPress={() => setSeed((x) => (x * 1103515245 + 12345) & 0x7fffffff)}
          />
          <View style={{ flex: 1 }}>
            <Button
              title={photos.length ? `Tạo video (${photos.length} ảnh)` : 'Tạo video'}
              icon="film"
              disabled={!photos.length}
              loading={busy}
              onPress={create}
            />
          </View>
        </View>
      }
    >
      <View style={{ paddingHorizontal: 16 }}>
        <AppBar
          title="Video từ ảnh"
          onBack={onBack}
          right={
            photos.length ? (
              <Button title="Thêm ảnh" variant="text" size="sm" icon="plus" full={false} onPress={pick} />
            ) : null
          }
        />
      </View>
      <View style={{ flex: 1, paddingHorizontal: 12 }}>
        {photos.length ? (
          <FlashList
            data={photos}
            numColumns={COLS}
            keyExtractor={(p: PickedPhoto) => p.key}
            renderItem={renderItem}
            extraData={selected}
          />
        ) : (
          <EmptyState
            icon="image"
            title="Chọn ảnh để dựng video"
            body={
              initialBeatSync
                ? home2.beat.emptyHint
                : music.length
                  ? `Tối đa ${MAX_PHOTOS} ảnh. App tự thêm chuyển động, chuyển cảnh và nhạc, bạn sửa tiếp trong trình chỉnh sửa.`
                  : `Tối đa ${MAX_PHOTOS} ảnh. App tự thêm chuyển động và chuyển cảnh, bạn thêm nhạc và sửa tiếp trong trình chỉnh sửa.`
            }
            action="Chọn ảnh"
            onAction={pick}
          />
        )}
      </View>
      {photos.length ? (
        <View style={[s.panel, { borderTopColor: c.line }]}>
          <T v="caption" muted>
            {selected === null ? 'Chạm một ảnh rồi chạm chỗ mới để đổi thứ tự.' : 'Chạm vị trí mới cho ảnh đang chọn.'}
          </T>
          <Chips scroll>
            <Chip label="Theo ngày chụp" icon="calendar" onPress={() => setPhotos((p) => sortByTaken(p))} />
            <Chip label="Đảo ngược" icon="repeat" onPress={() => setPhotos((p) => p.slice().reverse())} />
            <Chip label="Bỏ hết" icon="trash-2" onPress={() => (setPhotos([]), setSelected(null))} />
          </Chips>
          <Segmented options={ASPECTS} value={aspect} onChange={setAspect} />
          <Segmented options={MOODS} value={mood} onChange={setMood} />
          <Chips scroll>
            <Chip label="Không nhạc" icon="volume-x" selected={musicId === null} onPress={() => setMusicId(null)} />
            {allMusic.map((m) => (
              <Chip
                key={m.id}
                label={m.title}
                icon="music"
                selected={musicId === m.id}
                onPress={() => setMusicId(m.id)}
              />
            ))}
            <Chip
              label={home2.beat.pickMusic}
              icon="folder"
              disabled={analyzing}
              onPress={() => void pickDeviceMusic()}
            />
          </Chips>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T weight="semibold">{home2.beat.sync}</T>
              <T v="caption" muted>
                {beatLine}
              </T>
            </View>
            {analyzing ? (
              <ActivityIndicator />
            ) : hasBeats ? (
              <Toggle value={syncBeats} onChange={setSyncBeats} label={home2.beat.sync} />
            ) : (
              <Button
                title={home2.beat.pickMusic}
                variant="secondary"
                size="sm"
                full={false}
                icon="music"
                onPress={() => void pickDeviceMusic()}
              />
            )}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T>{beatSynced ? home2.beat.perPhotoBeat : 'Mỗi ảnh'}</T>
            <Stepper
              value={seconds}
              onChange={setSeconds}
              min={0.5}
              max={10}
              step={0.5}
              format={(n) => `${n.toString().replace('.', ',')} giây`}
            />
          </View>
          <TextField
            placeholder="Tiêu đề mở đầu (không bắt buộc)"
            value={title}
            onChangeText={setTitle}
            maxLength={60}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  cell: { flex: 1, aspectRatio: 1, margin: 3, borderRadius: 8, borderWidth: 2, overflow: 'hidden' },
  img: { width: '100%', height: '100%' },
  badge: {
    position: 'absolute',
    left: 4,
    top: 4,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  remove: {
    position: 'absolute',
    right: 4,
    top: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  panel: { paddingHorizontal: 16, paddingTop: 10, gap: 10, borderTopWidth: StyleSheet.hairlineWidth },
});
