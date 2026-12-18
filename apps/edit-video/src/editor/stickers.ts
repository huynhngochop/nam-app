/**
 * Nhãn dán biểu tượng cảm xúc: là lớp chữ (`TextOverlay`) có nội dung toàn emoji, vẽ bằng phông emoji của hệ thống,
 * nên không tốn dung lượng APK. Không cần cờ riêng trong dự án: `overlayKind()` nhận ra nhãn dán từ nội dung.
 * Chỉ dùng emoji có từ Unicode 12 trở xuống để máy Android cũ vẫn hiện được.
 */
import type { Overlay, TextOverlay } from '../engine/types';

export interface StickerGroup {
  id: string;
  name: string;
  items: readonly string[];
}

const split = (s: string) => s.split(' ');

export const STICKER_GROUPS: readonly StickerGroup[] = [
  {
    id: 'face',
    name: 'Cảm xúc',
    items: split('😀 😂 🤣 😊 😍 🥰 😘 😎 🤩 🥳 😜 🤪 😇 🙂 😉 😋 🤗 🤔 😴 😭 😱 😡 🥺 😳 🤯 😏 🙄 😬 🤤 😷'),
  },
  {
    id: 'love',
    name: 'Yêu thương',
    items: split('❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💖 💗 💓 💞 💕 💘 💝 💟 ❣️ 💔 💋 💌 🌹 💐 🥀 💍 💑 💏 😻 ♥️ 🥂'),
  },
  {
    id: 'hand',
    name: 'Cử chỉ',
    items: split('👍 👎 👏 🙌 🙏 👌 ✌️ 🤞 🤟 🤘 🤙 👋 ✋ 🖐️ 👊 ✊ 🤛 🤜 💪 👆 👇 👉 👈 ☝️ 🤝 ✍️ 💅 🤳 👀 🧠'),
  },
  {
    id: 'animal',
    name: 'Động vật',
    items: split('🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🐤 🦄 🐝 🦋 🐞 🐢 🐍 🐙 🐬 🐳 🦀 🐾'),
  },
  {
    id: 'food',
    name: 'Đồ ăn',
    items: split('🍎 🍓 🍒 🍑 🥭 🍍 🍉 🍌 🥑 🌶️ 🍔 🍟 🍕 🌭 🥪 🍜 🍲 🍣 🍱 🥟 🍦 🍰 🎂 🧁 🍩 🍪 🍫 🧋 ☕ 🍻'),
  },
  {
    id: 'party',
    name: 'Lễ hội',
    items: split('🎉 🎊 🎈 🎁 🎀 🎄 🎃 🧧 🏮 🎆 🎇 ✨ 🎵 🎶 🎤 🎧 🎬 📸 🏆 🥇 🎯 🎮 🛍️ 💃 🕺 👑 💎 💰 🎓 🎟️'),
  },
  {
    id: 'nature',
    name: 'Thiên nhiên',
    items: split('☀️ 🌤️ ⛅ 🌧️ ⛈️ ❄️ ⛄ 🌈 🌙 ⭐ 🌟 💫 ⚡ 🔥 💧 🌊 🌸 🌼 🌻 🌺 🌷 🍀 🌿 🌴 🌵 🍁 🍂 🌍 🏖️ ⛰️'),
  },
  {
    id: 'symbol',
    name: 'Ký hiệu',
    items: split('💯 ✅ ❌ ⭕ ❗ ❓ ‼️ ⁉️ 💥 💢 💤 💦 💨 🆕 🆒 🆗 🆙 🔝 🔔 📌 📍 🔊 ➡️ ⬅️ ⬆️ ⬇️ 🔄 ▶️ ⏸️ 🚀'),
  },
];

/** Mọi nhãn dán, theo thứ tự nhóm. */
export const ALL_STICKERS: readonly string[] = STICKER_GROUPS.flatMap((g) => g.items);

/** Cỡ mặc định của nhãn dán (theo chiều cao khung), lớn hơn chữ thường. */
export const STICKER_SIZE = 0.12;

/** Mã điểm thuộc vùng emoji/ký hiệu hình, hoặc ký tự nối (ZWJ, biến thể, keycap, thẻ cờ). */
function emojiCodePoint(cp: number): boolean {
  return (
    cp === 0x200d || // nối emoji
    cp === 0xfe0f || // biến thể hiện dạng emoji
    cp === 0x20e3 || // keycap
    cp === 0x203c ||
    cp === 0x2049 ||
    cp === 0x00a9 ||
    cp === 0x00ae ||
    (cp >= 0x2190 && cp <= 0x21ff) || // mũi tên
    (cp >= 0x2300 && cp <= 0x23ff) || // ký hiệu kỹ thuật (⌚ ⏸)
    (cp >= 0x24c2 && cp <= 0x24ff) ||
    (cp >= 0x25a0 && cp <= 0x27bf) || // hình học, ký hiệu khác, dingbat
    (cp >= 0x2900 && cp <= 0x297f) ||
    (cp >= 0x2b00 && cp <= 0x2bff) ||
    cp === 0x3030 ||
    cp === 0x303d ||
    cp === 0x3297 ||
    cp === 0x3299 ||
    (cp >= 0x1f000 && cp <= 0x1faff) || // khối emoji chính, gồm màu da và chữ cái cờ
    (cp >= 0xe0020 && cp <= 0xe007f) // thẻ cờ vùng
  );
}

/** Chuỗi chỉ gồm emoji (khoảng trắng giữa các emoji được phép), tối đa 8 emoji. */
export function isEmojiText(s: string): boolean {
  const v = s.trim();
  if (!v || v.length > 32) return false;
  let pictos = 0;
  for (const ch of v) {
    const cp = ch.codePointAt(0)!;
    if (ch === ' ') continue;
    if (!emojiCodePoint(cp)) return false;
    if (cp !== 0x200d && cp !== 0xfe0f && !(cp >= 0x1f3fb && cp <= 0x1f3ff)) pictos++;
  }
  return pictos > 0 && pictos <= 16;
}

/** Loại lớp để giao diện hiện công cụ và rãnh timeline: chữ thường hay nhãn dán (emoji hoặc ảnh). */
export type OverlayKind = 'text' | 'sticker';

export function overlayKind(o: Overlay): OverlayKind {
  if (o.type === 'sticker' || o.type === 'video') return 'sticker';
  return isEmojiText(o.text) && !o.style?.box ? 'sticker' : 'text';
}

export function isEmojiSticker(o: Overlay): o is TextOverlay {
  return o.type === 'text' && overlayKind(o) === 'sticker';
}
