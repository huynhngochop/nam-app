import { MOMO_COLORS, type KidsConfig } from '@nam/kids';

/** Cấu hình Momo Nihongo: cùng bộ máy @nam/kids, khác ngôn ngữ, linh vật và màu. */
export const config: KidsConfig = {
  app: 'momo',
  lang: 'ja',
  name: 'Momo Nihongo',
  mascot: 'momo',
  ttsLang: 'ja-JP',
  proProductId: 'pro_yearly',
  androidPackage: 'vn.namapp.momo',
  greeting: { text: 'なにを まなぶ？', romaji: 'nani o manabu?', vi: 'Hôm nay mình học gì nào?' },
  thirdTab: 'kana',
  c: MOMO_COLORS,
};
