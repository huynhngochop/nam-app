/**
 * Nhạc nền đóng sẵn (assets/music): 8 bài soạn bằng tools/music-gen.py và 92 bài soạn bằng tools/music-lib.py. Không phải
 * nhạc của ai nên đăng mạng xã hội không bị tắt tiếng. Mỗi bài ~25-38 giây, lặp liền mạch. Hàm thuần, có test.
 */
import { LIBRARY_TRACKS } from './musicCatalog.gen';

export type BuiltInTrack = {
  id: string;
  name: string;
  moods: string[];
  bpm: number;
  durationMs: number;
  /** Phong cách (mã trong GENRE_LABEL). */
  genre?: string;
};

export type LibraryTrack = BuiltInTrack & { genre: string };

const ORIGINAL_TRACKS: BuiltInTrack[] = [
  { id: 'vui-tuoi', name: 'Nắng sớm', moods: ['vui-tuoi', 'ruc-ro'], bpm: 118, durationMs: 32542, genre: 'pop' },
  { id: 'lang-man', name: 'Hẹn hò', moods: ['lang-man', 'am-ap'], bpm: 76, durationMs: 31578, genre: 'lofi' },
  { id: 'nang-dong', name: 'Bứt phá', moods: ['nang-dong', 'manh-me'], bpm: 128, durationMs: 30000, genre: 'edm' },
  { id: 'binh-yen', name: 'Mây trôi', moods: ['binh-yen', 'toi-gian'], bpm: 70, durationMs: 34285, genre: 'ambient' },
  { id: 'dien-anh', name: 'Hùng ca', moods: ['dien-anh'], bpm: 90, durationMs: 32000, genre: 'cinematic' },
  { id: 'hoai-niem', name: 'Ngày xưa', moods: ['hoai-niem'], bpm: 84, durationMs: 34285, genre: 'lofi' },
  { id: 'hai-huoc', name: 'Tinh nghịch', moods: ['hai-huoc'], bpm: 110, durationMs: 34909, genre: 'funk' },
  { id: 'sang-trong', name: 'Phố đêm', moods: ['sang-trong'], bpm: 100, durationMs: 38400, genre: 'jazz' },
];

export const BUILT_IN_MUSIC: BuiltInTrack[] = [...ORIGINAL_TRACKS, ...LIBRARY_TRACKS];

export const MUSIC_BY_ID = new Map(BUILT_IN_MUSIC.map((x) => [x.id, x]));

/** Tên tâm trạng hiện cho người dùng. Mã lạ thì không hiện. */
export const MOOD_LABEL: Record<string, string> = {
  'vui-tuoi': 'vui tươi',
  'ruc-ro': 'rực rỡ',
  'lang-man': 'lãng mạn',
  'am-ap': 'ấm áp',
  'nang-dong': 'sôi động',
  'manh-me': 'mạnh mẽ',
  'binh-yen': 'bình yên',
  'toi-gian': 'tối giản',
  'dien-anh': 'điện ảnh',
  'hoai-niem': 'hoài niệm',
  'hai-huoc': 'hài hước',
  'sang-trong': 'sang trọng',
  'thu-gian': 'thư giãn',
  'tap-trung': 'tập trung',
  buon: 'man mác',
  'huyen-bi': 'huyền bí',
  'hao-hung': 'hào hứng',
  'hung-trang': 'hùng tráng',
  'cam-dong': 'cảm động',
  'tuoi-tre': 'tuổi trẻ',
  thien: 'thiền',
};

export const GENRE_LABEL: Record<string, string> = {
  lofi: 'Lofi',
  pop: 'Pop',
  edm: 'Điện tử',
  cinematic: 'Điện ảnh',
  ambient: 'Êm dịu',
  acoustic: 'Mộc',
  funk: 'Funk',
  hiphop: 'Hiphop',
  jazz: 'Jazz',
  synthwave: 'Retro',
  tropical: 'Nhiệt đới',
  epic: 'Hùng tráng',
  chill: 'Thư giãn',
};

/** Nhóm lọc nhanh trên đầu danh sách: gom tâm trạng gần nhau để người dùng không phải duyệt 20 nhãn. */
export const MUSIC_FILTERS: { id: string; label: string; moods: string[] }[] = [
  { id: 'all', label: 'Tất cả', moods: [] },
  { id: 'happy', label: 'Vui tươi', moods: ['vui-tuoi', 'ruc-ro', 'tuoi-tre', 'hai-huoc'] },
  { id: 'energy', label: 'Sôi động', moods: ['nang-dong', 'manh-me', 'hao-hung'] },
  { id: 'love', label: 'Lãng mạn', moods: ['lang-man', 'am-ap', 'cam-dong'] },
  { id: 'calm', label: 'Thư giãn', moods: ['binh-yen', 'thu-gian', 'thien', 'tap-trung', 'toi-gian'] },
  { id: 'cinema', label: 'Điện ảnh', moods: ['dien-anh', 'hung-trang', 'huyen-bi'] },
  { id: 'nostalgic', label: 'Hoài niệm', moods: ['hoai-niem', 'buon'] },
  { id: 'classy', label: 'Sang trọng', moods: ['sang-trong'] },
];

/** Bỏ dấu tiếng Việt và hạ chữ thường, để gõ "mua" tìm được "Mưa". */
export function foldVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

/** Chuỗi tìm của một bài: tên, phong cách, tâm trạng, nhịp. Dựng một lần. */
const HAYSTACK = new Map(
  BUILT_IN_MUSIC.map((x) => [
    x.id,
    foldVi(
      [x.name, GENRE_LABEL[x.genre ?? ''] ?? '', ...x.moods.map((m) => MOOD_LABEL[m] ?? ''), `${x.bpm} bpm`].join(' '),
    ),
  ]),
);

export type MusicQuery = { text?: string; filter?: string; genre?: string };

/** Tìm và lọc nhạc. Mọi từ trong ô tìm phải khớp (theo thứ tự bất kỳ). */
export function searchMusic(q: MusicQuery = {}, all: readonly BuiltInTrack[] = BUILT_IN_MUSIC): BuiltInTrack[] {
  const words = foldVi(q.text ?? '')
    .split(/\s+/)
    .filter(Boolean);
  const group = MUSIC_FILTERS.find((f) => f.id === q.filter);
  const moods = group && group.moods.length ? group.moods : null;
  return all.filter((x) => {
    if (q.genre && x.genre !== q.genre) return false;
    if (moods && !x.moods.some((m) => moods.includes(m))) return false;
    if (words.length === 0) return true;
    const hay = HAYSTACK.get(x.id) ?? foldVi(x.name);
    return words.every((w) => hay.includes(w));
  });
}

/** Phong cách có mặt trong thư viện, theo thứ tự nhiều bài trước. */
export function genresInLibrary(all: readonly BuiltInTrack[] = BUILT_IN_MUSIC): string[] {
  const count = new Map<string, number>();
  for (const x of all) if (x.genre) count.set(x.genre, (count.get(x.genre) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([g]) => g);
}

/** Bài hợp tâm trạng của mẫu (mã trong templates/styles.ts). Tâm trạng lạ: bài vui tươi. */
export function musicForMood(mood: string | undefined): BuiltInTrack {
  return BUILT_IN_MUSIC.find((x) => mood && x.moods.includes(mood)) ?? BUILT_IN_MUSIC[0];
}
