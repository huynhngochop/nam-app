/**
 * Danh mục 40 phông chữ tiếng Việt của app (đợt 3). File thuần, không nạp phông, chạy được trong test Node.
 *
 * - 12 phông đầu có từ đợt 1 (gói `@expo-google-fonts/*`, giấy phép ở `assets/templates/licenses.json`).
 * - 28 phông mới nằm ở `assets/fonts/<mã>.ttf`, tải từ kho Google Fonts (github.com/google/fonts, thư mục `ofl/`), mỗi họ
 *   đúng một kiểu chữ tĩnh, đã kiểm tra bảng mã có đủ chữ tiếng Việt (ă â đ ê ô ơ ư và dấu chồng). File đã cắt
 *   còn Latin + tiếng Việt và bỏ hinting bằng `assets/fonts/subset_fonts.py` (fonttools), tổng khoảng
 *   2,1 MB (gốc 3,8 MB). Ba phông có Reserved Font Name (Coiny, Lora, Yeseva One) giữ nguyên file
 *   gốc vì OFL không cho sửa mà giữ tên.
 * - Mọi phông theo SIL Open Font License 1.1 (toàn văn ở `src/legal/ofl.ts`), được phép đóng gói trong app.
 *
 * Phông chỉ được copy ra máy hoặc nạp để xem trước khi người dùng chọn (`prepareFonts`, `useFontFamily`), không nạp lúc mở
 * app. Mã phông giữ cố định vì dự án và mẫu chữ lưu theo mã.
 */

export type FontCategory = 'sans' | 'serif' | 'display' | 'handwriting' | 'rounded' | 'condensed';

export const FONT_CATEGORIES: readonly { id: FontCategory; name: string }[] = [
  { id: 'sans', name: 'Không chân' },
  { id: 'serif', name: 'Có chân' },
  { id: 'display', name: 'Tiêu đề' },
  { id: 'handwriting', name: 'Viết tay' },
  { id: 'rounded', name: 'Tròn' },
  { id: 'condensed', name: 'Hẹp' },
];

export interface FontInfo {
  id: string;
  /** Tên họ phông, hiện cho người dùng. */
  name: string;
  category: FontCategory;
  /** Dòng bản quyền trong OFL.txt của họ phông (chỉ phông mới của đợt 3; phông cũ ở licenses.json). */
  copyright?: string;
  /** Tên file gốc trong kho Google Fonts. */
  file?: string;
}

const OLD: FontInfo[] = [
  { id: 'be-vietnam-pro', name: 'Be Vietnam Pro', category: 'sans' },
  { id: 'montserrat', name: 'Montserrat', category: 'sans' },
  { id: 'lexend', name: 'Lexend', category: 'sans' },
  { id: 'nunito', name: 'Nunito', category: 'rounded' },
  { id: 'oswald', name: 'Oswald', category: 'condensed' },
  { id: 'anton', name: 'Anton', category: 'condensed' },
  { id: 'playfair', name: 'Playfair Display', category: 'serif' },
  { id: 'lobster', name: 'Lobster', category: 'handwriting' },
  { id: 'dancing-script', name: 'Dancing Script', category: 'handwriting' },
  { id: 'pacifico', name: 'Pacifico', category: 'handwriting' },
  { id: 'patrick-hand', name: 'Patrick Hand', category: 'handwriting' },
  { id: 'bungee', name: 'Bungee', category: 'display' },
];

const c = (who: string) => `Copyright ${who}`;

const NEW: FontInfo[] = [
  {
    id: 'barlow',
    name: 'Barlow',
    category: 'sans',
    file: 'Barlow-SemiBold.ttf',
    copyright: c('2017 The Barlow Project Authors (https://github.com/jpt/barlow)'),
  },
  {
    id: 'bai-jamjuree',
    name: 'Bai Jamjuree',
    category: 'sans',
    file: 'BaiJamjuree-SemiBold.ttf',
    copyright: c('2018 Bai Jamjuree (https://github.com/cadsondemak/Bai-Jamjuree)'),
  },
  {
    id: 'chakra-petch',
    name: 'Chakra Petch',
    category: 'sans',
    file: 'ChakraPetch-SemiBold.ttf',
    copyright: c('2018 The Chakra Petch Project Authors (https://github.com/m4rc1e/Chakra-Petch.git)'),
  },
  {
    id: 'montserrat-alternates',
    name: 'Montserrat Alternates',
    category: 'sans',
    file: 'MontserratAlternates-SemiBold.ttf',
    copyright: c('2011 The Montserrat Project Authors (https://github.com/JulietaUla/Montserrat)'),
  },
  {
    id: 'philosopher',
    name: 'Philosopher',
    category: 'sans',
    file: 'Philosopher-Bold.ttf',
    copyright: c('2011 The Philosopher Project Authors (https://github.com/alexeiva/philosopher)'),
  },
  {
    id: 'kanit',
    name: 'Kanit',
    category: 'sans',
    file: 'Kanit-SemiBold.ttf',
    copyright: c('2020 The Kanit Project Authors (https://github.com/cadsondemak/kanit)'),
  },
  {
    id: 'lora',
    name: 'Lora',
    category: 'serif',
    file: 'Lora_700Bold.ttf',
    copyright: c(
      '2011 The Lora Project Authors (https://github.com/cyrealtype/Lora-Cyrillic), with Reserved Font Name "Lora".',
    ),
  },
  {
    id: 'spectral',
    name: 'Spectral',
    category: 'serif',
    file: 'Spectral-SemiBold.ttf',
    copyright: c('2017 The Spectral Project Authors (https://github.com/productiontype/Spectral)'),
  },
  {
    id: 'prata',
    name: 'Prata',
    category: 'serif',
    file: 'Prata-Regular.ttf',
    copyright: c('2011 The Prata Project Authors (https://github.com/cyrealtype/Prata)'),
  },
  {
    id: 'yeseva-one',
    name: 'Yeseva One',
    category: 'serif',
    file: 'YesevaOne-Regular.ttf',
    copyright: c('2012 The Yeseva One Project Authors (lemonad@jovanny.ru), with Reserved Font Name "Yeseva".'),
  },
  {
    id: 'bangers',
    name: 'Bangers',
    category: 'display',
    file: 'Bangers-Regular.ttf',
    copyright: c('2010 The Bangers Project Authors (https://github.com/googlefonts/bangers)'),
  },
  {
    id: 'bungee-shade',
    name: 'Bungee Shade',
    category: 'display',
    file: 'BungeeShade-Regular.ttf',
    copyright: c('2023 The Bungee Project Authors (https://github.com/djrrb/Bungee)'),
  },
  {
    id: 'saira-stencil',
    name: 'Saira Stencil One',
    category: 'display',
    file: 'SairaStencilOne-Regular.ttf',
    copyright: c('2019 The Saira Stencil Project Authors (https://github.com/Omnibus-Type/Saira/SairaStencil)'),
  },
  {
    id: 'srisakdi',
    name: 'Srisakdi',
    category: 'display',
    file: 'Srisakdi-Bold.ttf',
    copyright: c('2018 The Srisakdi Project Authors (https://github.com/cadsondemak/Srisakdi)'),
  },
  {
    id: 'sedgwick-ave',
    name: 'Sedgwick Ave Display',
    category: 'display',
    file: 'SedgwickAveDisplay-Regular.ttf',
    copyright: c('2017 The Sedgwick Ave Project Authors (https://github.com/googlefonts/sedgwickave)'),
  },
  {
    id: 'alex-brush',
    name: 'Alex Brush',
    category: 'handwriting',
    file: 'AlexBrush-Regular.ttf',
    copyright: c('2011 The Alex Brush Project Authors (https://github.com/googlefonts/alex-brush)'),
  },
  {
    id: 'updock',
    name: 'Updock',
    category: 'handwriting',
    file: 'Updock-Regular.ttf',
    copyright: c('1991-2021 The Up Dock Project Authors (https://github.com/googlefonts/updock)'),
  },
  {
    id: 'charm',
    name: 'Charm',
    category: 'handwriting',
    file: 'Charm-Bold.ttf',
    copyright: c('2018 The Charm Project Authors (https://github.com/cadsondemak/charm)'),
  },
  {
    id: 'charmonman',
    name: 'Charmonman',
    category: 'handwriting',
    file: 'Charmonman-Bold.ttf',
    copyright: c('2018 The Charmonman Project Authors (https://github.com/cadsondemak/Charmonman)'),
  },
  {
    id: 'mali',
    name: 'Mali',
    category: 'handwriting',
    file: 'Mali-SemiBold.ttf',
    copyright: c('2018 The Mali Project Authors (https://github.com/cadsondemak/Mali)'),
  },
  {
    id: 'fuzzy-bubbles',
    name: 'Fuzzy Bubbles',
    category: 'rounded',
    file: 'FuzzyBubbles-Bold.ttf',
    copyright: c('2005 The Fuzzy Bubbles Project Authors (https://github.com/googlefonts/fuzzy-bubbles)'),
  },
  {
    id: 'kodchasan',
    name: 'Kodchasan',
    category: 'rounded',
    file: 'Kodchasan-SemiBold.ttf',
    copyright: c('2018 The Kodchasan Project Authors (https://github.com/cadsondemak/Kodchasan)'),
  },
  {
    id: 'livvic',
    name: 'Livvic',
    category: 'rounded',
    file: 'Livvic-SemiBold.ttf',
    copyright: c('2019 The Livvic Project Authors (https://github.com/Fonthausen/Livvic)'),
  },
  {
    id: 'paytone-one',
    name: 'Paytone One',
    category: 'rounded',
    file: 'PaytoneOne-Regular.ttf',
    copyright: c(
      '2011 The Paytone Project Authors (https://github.com/googlefonts/paytoneFont), with Reserved Font Names "Paytone" and "Paytone One".',
    ),
  },
  {
    id: 'coiny',
    name: 'Coiny',
    category: 'rounded',
    file: 'Coiny-Regular.ttf',
    copyright: c('2015 Marcelo Magalhaes (marcelommp@gmail.com @marcelommp)'),
  },
  {
    id: 'barlow-condensed',
    name: 'Barlow Condensed',
    category: 'condensed',
    file: 'BarlowCondensed-Bold.ttf',
    copyright: c('2017 The Barlow Project Authors (https://github.com/jpt/barlow)'),
  },
  {
    id: 'asap-condensed',
    name: 'Asap Condensed',
    category: 'condensed',
    file: 'AsapCondensed-SemiBold.ttf',
    copyright: c('2018 The Asap Project Authors (https://github.com/Omnibus-Type/Asap)'),
  },
  {
    id: 'fjalla-one',
    name: 'Fjalla One',
    category: 'condensed',
    file: 'FjallaOne-Regular.ttf',
    copyright: c('2012 The Fjalla One Project Authors (https://github.com/SorkinType/FjallaOne)'),
  },
];

/** Cả 40 phông theo thứ tự hiện trong bộ chọn (12 phông cũ trước để chip cũ không đổi chỗ). */
export const FONT_CATALOG: readonly FontInfo[] = [...OLD, ...NEW];

/** Phông mới của đợt 3 (file ở assets/fonts). */
export const NEW_FONT_IDS: readonly string[] = NEW.map((f) => f.id);

export function fontInfo(id: string | undefined): FontInfo | undefined {
  return id ? FONT_CATALOG.find((f) => f.id === id) : undefined;
}

/** Phông theo nhóm; `null` là tất cả. */
export function fontsIn(category: FontCategory | null): readonly FontInfo[] {
  return category ? FONT_CATALOG.filter((f) => f.category === category) : FONT_CATALOG;
}

/** Câu mẫu đủ dấu để xem trước phông. */
export const FONT_SAMPLE = 'Xin chào Việt Nam';

/**
 * Giấy phép của 28 phông mới, cùng dạng mục `fonts` trong `assets/templates/licenses.json`, để màn Giấy phép gộp vào
 * (file JSON đó thuộc phần mẫu).
 */
export const NEW_FONT_LICENSES = NEW.map((f) => ({
  id: f.id,
  family: f.name,
  copyright: f.copyright ?? '',
  file: `assets/fonts/${f.id}.ttf`,
  original: f.file ?? '',
  license: 'OFL-1.1' as const,
  source: `https://fonts.google.com/specimen/${f.name.replace(/ /g, '+')}`,
  vietnamese: true,
}));
