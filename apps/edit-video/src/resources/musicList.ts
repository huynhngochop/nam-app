/**
 * Nhạc nền đóng sẵn (assets/music, soạn bằng tools/music-gen.py, không phải nhạc của ai nên đăng mạng xã hội không bị
 * tắt tiếng). Mỗi bài ~32 giây, lặp liền mạch. Hàm thuần, có test.
 */
export type BuiltInTrack = { id: string; name: string; moods: string[]; bpm: number; durationMs: number };

export const BUILT_IN_MUSIC: BuiltInTrack[] = [
  { id: 'vui-tuoi', name: 'Nắng sớm', moods: ['vui-tuoi', 'ruc-ro'], bpm: 118, durationMs: 32542 },
  { id: 'lang-man', name: 'Hẹn hò', moods: ['lang-man', 'am-ap'], bpm: 76, durationMs: 31578 },
  { id: 'nang-dong', name: 'Bứt phá', moods: ['nang-dong', 'manh-me'], bpm: 128, durationMs: 30000 },
  { id: 'binh-yen', name: 'Mây trôi', moods: ['binh-yen', 'toi-gian'], bpm: 70, durationMs: 34285 },
  { id: 'dien-anh', name: 'Hùng ca', moods: ['dien-anh'], bpm: 90, durationMs: 32000 },
  { id: 'hoai-niem', name: 'Ngày xưa', moods: ['hoai-niem'], bpm: 84, durationMs: 34285 },
  { id: 'hai-huoc', name: 'Tinh nghịch', moods: ['hai-huoc'], bpm: 110, durationMs: 34909 },
  { id: 'sang-trong', name: 'Phố đêm', moods: ['sang-trong'], bpm: 100, durationMs: 38400 },
];

export const MUSIC_BY_ID = new Map(BUILT_IN_MUSIC.map((x) => [x.id, x]));

/** Bài hợp tâm trạng của mẫu (mã trong templates/styles.ts). Tâm trạng lạ: bài vui tươi. */
export function musicForMood(mood: string | undefined): BuiltInTrack {
  return BUILT_IN_MUSIC.find((x) => mood && x.moods.includes(mood)) ?? BUILT_IN_MUSIC[0];
}
