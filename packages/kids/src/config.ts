import { createContext, useContext } from 'react';
import type { Lang, Line } from './content/types';

/** Màu riêng của từng app trẻ em (giao diện luôn sáng, chữ đậm, tương phản cao). */
export type KidColors = {
  bg: string;
  card: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentDark: string;
  soft: string;
  warm: string;
  warmDark: string;
  sun: string;
  sunDark: string;
  green: string;
  greenDark: string;
  night: string;
};

export type KidsConfig = {
  app: 'pip' | 'momo';
  lang: Lang;
  /** Tên app hiển thị. */
  name: string;
  /** Linh vật: Pip (chim xanh) hoặc Momo (mèo hồng). */
  mascot: 'pip' | 'momo';
  /** Giọng đọc của máy (đọc offline nếu máy đã có giọng đó). */
  ttsLang: string;
  /** Mã gói đăng ký Pro theo năm (tự gia hạn) trên Google Play. */
  proProductId: string;
  /** Tên gói Android, để mở trang quản lý gói đăng ký trên Google Play. */
  androidPackage: string;
  greeting: Line;
  /** Tab thứ ba: Pip = Bé nói, Momo = Tập viết chữ. */
  thirdTab: 'mic' | 'kana';
  c: KidColors;
};

const base = {
  card: '#FFFFFF',
  ink: '#2A2140',
  muted: '#5C5470',
  warm: '#F2614C',
  warmDark: '#C2412F',
  sun: '#FFC83D',
  sunDark: '#E0A21B',
  green: '#2F9E5B',
  greenDark: '#217544',
  night: '#2A2140',
};

export const PIP_COLORS: KidColors = {
  ...base,
  bg: '#FFF7E8',
  line: '#EADFC8',
  accent: '#3B5BDB',
  accentDark: '#2A3FA8',
  soft: '#E3E8FF',
};

export const MOMO_COLORS: KidColors = {
  ...base,
  bg: '#FFF1F4',
  line: '#F3C9D6',
  accent: '#C2386B',
  accentDark: '#8A2A52',
  soft: '#FFE1EA',
  night: '#3A1B2C',
};

export const KidsContext = createContext<KidsConfig | null>(null);

export function useKids(): KidsConfig {
  const cfg = useContext(KidsContext);
  if (!cfg) throw new Error('useKids phải nằm trong KidsContext.Provider');
  return cfg;
}
