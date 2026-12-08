import { PIP_COLORS, type KidsConfig } from '@nam/kids';

/** Cấu hình Pip English: cùng bộ máy @nam/kids, khác ngôn ngữ, linh vật và màu. */
export const config: KidsConfig = {
  app: 'pip',
  lang: 'en',
  name: 'Pip English',
  mascot: 'pip',
  ttsLang: 'en-US',
  proProductId: 'pro_yearly',
  androidPackage: 'vn.namapp.pip',
  greeting: { text: 'What shall we explore?', vi: 'Hôm nay mình khám phá gì nào?' },
  thirdTab: 'mic',
  c: PIP_COLORS,
};
