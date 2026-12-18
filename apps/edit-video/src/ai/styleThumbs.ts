/** Ảnh nhỏ xem trước của mẫu phong cách (WebP 128 px, tổng ~45 KB). Tách khỏi styles.ts để kiểm thử không phải nạp ảnh. */
import type { ImageSourcePropType } from 'react-native';

export const STYLE_THUMBS: Record<string, ImageSourcePropType> = {
  'starry-night': require('./style-thumbs/starry-night.webp'),
  'great-wave': require('./style-thumbs/great-wave.webp'),
  scream: require('./style-thumbs/scream.webp'),
  kandinsky: require('./style-thumbs/kandinsky.webp'),
  turner: require('./style-thumbs/turner.webp'),
  udnie: require('./style-thumbs/udnie.webp'),
  matisse: require('./style-thumbs/matisse.webp'),
  'stained-glass': require('./style-thumbs/stained-glass.webp'),
  'pop-art': require('./style-thumbs/pop-art.webp'),
  lacquer: require('./style-thumbs/lacquer.webp'),
  ink: require('./style-thumbs/ink.webp'),
};
