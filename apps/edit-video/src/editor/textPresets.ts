/**
 * 30 mẫu chữ dựng sẵn: phông (mã trong `src/templates-fonts.ts`), màu, viền, bóng, hộp nền và hoạt ảnh vào/ra.
 * File thuần (không nạp phông), chạy được trong test Node. Giao diện copy phông ra máy bằng `prepareFonts` rồi gọi
 * `applyTextPreset` với URI phông. Phông cao cấp theo luật `isPremiumFont` ở `src/monetize.ts`.
 */
import type { OverlayAnimation, TextStyle } from '../engine/types';

export interface TextPreset {
  id: string;
  name: string;
  /** Mã phông trong TEMPLATE_FONT_IDS. Bỏ trống: phông hệ thống. */
  fontId?: string;
  /** Kiểu chữ, chưa có fontUri. */
  style: TextStyle;
  animationIn?: OverlayAnimation;
  animationOut?: OverlayAnimation;
}

const BLACK_SHADOW = { color: '#99000000', blur: 0.12, dx: 0.03, dy: 0.05 };

export const TEXT_PRESETS: readonly TextPreset[] = [
  {
    id: 'classic',
    name: 'Cổ điển',
    fontId: 'be-vietnam-pro',
    style: { size: 0.06, color: '#FFFFFF', bold: true, shadow: BLACK_SHADOW },
    animationIn: { type: 'fade' },
  },
  {
    id: 'outline',
    name: 'Viền đen',
    fontId: 'montserrat',
    style: { size: 0.065, color: '#FFFFFF', bold: true, stroke: { color: '#000000', width: 0.12 } },
    animationIn: { type: 'pop' },
  },
  {
    id: 'yellow-sub',
    name: 'Phụ đề vàng',
    fontId: 'be-vietnam-pro',
    style: { size: 0.05, color: '#FFD84D', bold: true, stroke: { color: '#000000', width: 0.1 } },
    animationIn: { type: 'fade' },
    animationOut: { type: 'fade' },
  },
  {
    id: 'box-black',
    name: 'Hộp đen',
    fontId: 'lexend',
    style: { size: 0.05, color: '#FFFFFF', box: { color: '#CC000000', padding: 0.3, radius: 0.2 } },
    animationIn: { type: 'slide-up' },
  },
  {
    id: 'box-white',
    name: 'Hộp trắng',
    fontId: 'lexend',
    style: { size: 0.05, color: '#111111', bold: true, box: { color: '#FFFFFF', padding: 0.3, radius: 0.25 } },
    animationIn: { type: 'pop' },
  },
  {
    id: 'tiktok',
    name: 'Nhãn đỏ',
    fontId: 'nunito',
    style: { size: 0.055, color: '#FFFFFF', bold: true, box: { color: '#FF2D55', padding: 0.3, radius: 0.15 } },
    animationIn: { type: 'bounce' },
  },
  {
    id: 'mint-box',
    name: 'Bạc hà',
    fontId: 'nunito',
    style: { size: 0.055, color: '#0E3B33', bold: true, box: { color: '#7FF0D2', padding: 0.3, radius: 0.5 } },
    animationIn: { type: 'zoom' },
  },
  {
    id: 'neon-pink',
    name: 'Neon hồng',
    fontId: 'montserrat',
    style: { size: 0.07, color: '#FFE3F3', bold: true, shadow: { color: '#FF2BD6', blur: 0.5 } },
    animationIn: { type: 'blink' },
  },
  {
    id: 'neon-blue',
    name: 'Neon xanh',
    fontId: 'montserrat',
    style: { size: 0.07, color: '#E3FAFF', bold: true, shadow: { color: '#21D4FF', blur: 0.5 } },
    animationIn: { type: 'fade' },
  },
  {
    id: 'comic',
    name: 'Truyện tranh',
    fontId: 'bungee',
    style: {
      size: 0.07,
      color: '#FFD84D',
      stroke: { color: '#1A1A1A', width: 0.14 },
      shadow: { color: '#FF4D6D', dx: 0.06, dy: 0.06 },
    },
    animationIn: { type: 'pop' },
  },
  {
    id: 'headline',
    name: 'Tiêu đề lớn',
    fontId: 'anton',
    style: { size: 0.1, color: '#FFFFFF', letterSpacing: 0.02, shadow: BLACK_SHADOW },
    animationIn: { type: 'zoom' },
    animationOut: { type: 'fade' },
  },
  {
    id: 'sale',
    name: 'Khuyến mãi',
    fontId: 'anton',
    style: { size: 0.09, color: '#FFEB3B', stroke: { color: '#D50000', width: 0.12 } },
    animationIn: { type: 'bounce' },
  },
  {
    id: 'news',
    name: 'Bản tin',
    fontId: 'oswald',
    style: { size: 0.05, color: '#FFFFFF', box: { color: '#1565C0', padding: 0.25, radius: 0 } },
    animationIn: { type: 'slide-right' },
    animationOut: { type: 'slide-left' },
  },
  {
    id: 'cinema',
    name: 'Điện ảnh',
    fontId: 'oswald',
    style: { size: 0.045, color: '#F5F5F5', letterSpacing: 0.3 },
    animationIn: { type: 'fade' },
    animationOut: { type: 'fade' },
  },
  {
    id: 'elegant',
    name: 'Sang trọng',
    fontId: 'playfair',
    style: { size: 0.07, color: '#F3E1B6', italic: true, shadow: { color: '#80000000', blur: 0.2 } },
    animationIn: { type: 'fade' },
  },
  {
    id: 'gold',
    name: 'Ánh vàng',
    fontId: 'playfair',
    style: { size: 0.075, color: '#FFD27A', bold: true, stroke: { color: '#7A4B00', width: 0.06 } },
    animationIn: { type: 'zoom' },
  },
  {
    id: 'love',
    name: 'Tình yêu',
    fontId: 'dancing-script',
    style: { size: 0.085, color: '#FF7AA8', shadow: { color: '#FFFFFF', blur: 0.3 } },
    animationIn: { type: 'typewriter' },
  },
  {
    id: 'wedding',
    name: 'Đám cưới',
    fontId: 'dancing-script',
    style: { size: 0.09, color: '#FFFFFF', shadow: { color: '#B38B59', blur: 0.25 } },
    animationIn: { type: 'fade' },
    animationOut: { type: 'fade' },
  },
  {
    id: 'retro',
    name: 'Retro',
    fontId: 'lobster',
    style: { size: 0.08, color: '#FFB347', stroke: { color: '#3D1F00', width: 0.08 }, shadow: BLACK_SHADOW },
    animationIn: { type: 'slide-up' },
  },
  {
    id: 'sunset',
    name: 'Hoàng hôn',
    fontId: 'lobster',
    style: { size: 0.08, color: '#FF7A45', shadow: { color: '#FFD84D', blur: 0.35 } },
    animationIn: { type: 'fade' },
  },
  {
    id: 'beach',
    name: 'Biển xanh',
    fontId: 'pacifico',
    style: { size: 0.08, color: '#4DD8E8', stroke: { color: '#FFFFFF', width: 0.08 } },
    animationIn: { type: 'bounce' },
  },
  {
    id: 'cute',
    name: 'Dễ thương',
    fontId: 'pacifico',
    style: { size: 0.075, color: '#FFFFFF', stroke: { color: '#FF7AA8', width: 0.12 } },
    animationIn: { type: 'pop' },
  },
  {
    id: 'handwrite',
    name: 'Viết tay',
    fontId: 'patrick-hand',
    style: { size: 0.07, color: '#FFFFFF', shadow: BLACK_SHADOW },
    animationIn: { type: 'typewriter' },
  },
  {
    id: 'note',
    name: 'Giấy ghi chú',
    fontId: 'patrick-hand',
    style: { size: 0.06, color: '#2B2B2B', box: { color: '#FFF59D', padding: 0.35, radius: 0.08 } },
    animationIn: { type: 'spin' },
  },
  {
    id: 'game',
    name: 'Trò chơi',
    fontId: 'bungee',
    style: { size: 0.07, color: '#7AD14D', stroke: { color: '#0B2E00', width: 0.14 } },
    animationIn: { type: 'bounce' },
  },
  {
    id: 'minimal',
    name: 'Tối giản',
    fontId: 'lexend',
    style: { size: 0.045, color: '#FFFFFF', letterSpacing: 0.12 },
    animationIn: { type: 'fade' },
    animationOut: { type: 'fade' },
  },
  {
    id: 'vlog',
    name: 'Vlog',
    fontId: 'montserrat',
    style: { size: 0.06, color: '#FFFFFF', bold: true, box: { color: '#99A996FF', padding: 0.3, radius: 0.4 } },
    animationIn: { type: 'slide-left' },
  },
  {
    id: 'food',
    name: 'Ẩm thực',
    fontId: 'nunito',
    style: { size: 0.065, color: '#FFFFFF', bold: true, stroke: { color: '#E65100', width: 0.12 } },
    animationIn: { type: 'pop' },
  },
  {
    id: 'shadow-3d',
    name: 'Nổi khối',
    fontId: 'be-vietnam-pro',
    style: { size: 0.075, color: '#FFFFFF', bold: true, shadow: { color: '#5B3FD6', dx: 0.08, dy: 0.08 } },
    animationIn: { type: 'zoom' },
  },
  {
    id: 'system',
    name: 'Đơn giản',
    style: { size: 0.06, color: '#FFFFFF', bold: true },
    animationIn: { type: 'fade' },
  },
];

export function findTextPreset(id: string): TextPreset | undefined {
  return TEXT_PRESETS.find((p) => p.id === id);
}
