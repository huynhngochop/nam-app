/**
 * Ảnh như thật (AI, cần mạng): gửi ảnh vuông quanh mặt lên Cổng AI chung (nam-cloud, tính năng "hair-try"), máy chủ
 * nhờ Gemini sửa riêng phần tóc rồi trả ảnh về. Phần thử tóc trên máy (xem nhanh) vẫn chạy offline như cũ.
 *
 * Bật khi có EXPO_PUBLIC_AI_GATEWAY_URL (CI đặt sẵn); tắt hẳn bằng EXPO_PUBLIC_HAIR_AI=0.
 * Mã máy chủ: server/nam-cloud (bản sao để đưa vào repo nam-cloud). App không bao giờ chứa khoá nhà cung cấp.
 *
 * Gửi đi: ảnh quanh mặt (≤ 1024 px), ảnh nhỏ của kiểu tóc (đầu mẫu 3D, có sẵn trong app), mô tả kiểu bằng tiếng Anh,
 * màu tóc, và một mã ngẫu nhiên của lần cài app để máy chủ đếm lượt (không phải mã máy). Không gửi ảnh gốc.
 * Hỏi đồng ý (màn ai-consent) trước lần gửi đầu; rút lại trong Cài đặt.
 *
 * Mỗi ảnh tốn tiền nên không tự gọi lại khi lỗi; máy chủ trả lại lượt khi tạo hỏng.
 * Hạn mức trong app: AI_HAIR_DAILY_FREE / AI_HAIR_DAILY_PRO lượt mỗi ngày; máy chủ mới là chỗ chặn thật.
 */
import { Asset } from 'expo-asset';
import {
  AiQuotaError,
  AiUnavailableError,
  callAi,
  getConfig,
  getLimit,
  isOnline,
  quotaLeft,
  track,
  uid,
} from '@nam/core';
import { aiErrorMessage } from './lib/aiError';
import { cropForAi } from './vision';
import { keep, remove, saveBase64, toBase64 } from './files';
import { styleById } from './data/styles';
import { colorById } from './data/colors';
import { HAIR3D } from './data/hair3d';
import { stylePrompt } from './data/stylePrompts';
import { useHair, type Look, type Portrait, type TryState } from './store';

export function aiEnabled(): boolean {
  return !!getConfig().aiGatewayUrl && process.env.EXPO_PUBLIC_HAIR_AI !== '0';
}

export const AI_FREE_DEFAULT = 3;
export const AI_PRO_DEFAULT = 6;

export function aiLimit(pro: boolean): number {
  return pro ? getLimit('AI_HAIR_DAILY_PRO', AI_PRO_DEFAULT) : getLimit('AI_HAIR_DAILY_FREE', AI_FREE_DEFAULT);
}

export function aiLeft(): number {
  const s = useHair.getState();
  return quotaLeft(s.aiQuota, aiLimit(s.pro));
}

export type AiResult = { ok: true; look: Look } | { ok: false; message: string; quota?: boolean };

type AiResponse = { image?: string; format?: 'jpg' | 'png' | 'webp' };

/** Ảnh nhỏ của kiểu (đầu mẫu đội tóc, 160 px) làm ảnh tham chiếu cho AI. Lỗi thì gửi không kèm ảnh. */
async function refImage(styleId: string): Promise<{ mime: 'image/webp'; data: string } | null> {
  const e = HAIR3D[styleId];
  if (!e) return null;
  try {
    const a = Asset.fromModule(e.thumb);
    if (!a.localUri) await a.downloadAsync();
    if (!a.localUri) return null;
    return { mime: 'image/webp', data: await toBase64(a.localUri) };
  } catch {
    return null;
  }
}

export async function makeAiPhoto(p: Portrait, t: TryState): Promise<AiResult> {
  if (!aiEnabled()) return { ok: false, message: 'Ảnh như thật chưa mở ở bản này.' };
  const s = useHair.getState();
  if (!s.aiConsent) return { ok: false, message: 'Cần bạn đồng ý gửi ảnh trước.' };
  if (aiLeft() <= 0)
    return { ok: false, quota: true, message: 'Hôm nay bạn đã dùng hết lượt Ảnh như thật. Mai thử tiếp nhé.' };
  const style = styleById(t.styleId);
  const color = colorById(t.colorId);
  if (!style && !color) return { ok: false, message: 'Chọn một kiểu tóc hoặc màu tóc trước.' };
  // Báo ngay khi mất mạng, khỏi cắt ảnh rồi chờ hết giờ.
  if (!(await isOnline().catch(() => true)))
    return { ok: false, message: 'Cần mạng để tạo Ảnh như thật. Bật Wi-Fi hoặc dữ liệu di động rồi thử lại.' };
  let crop: string | null = null;
  try {
    // Kiểu tóc vừa và dài cần khung dọc để AI có chỗ vẽ phần tóc dưới vai.
    const tall = !!style && style.length !== 'n';
    const c = await cropForAi(p.photo, p.box, tall);
    crop = c.uri;
    const ratio = c.width && c.height ? c.width / c.height : tall ? 0.75 : 1;
    const [image, ref] = await Promise.all([toBase64(c.uri), style ? refImage(style.id) : Promise.resolve(null)]);
    const res = await callAi<AiResponse>(
      'hair-try',
      {
        image,
        ref,
        style: style
          ? { id: style.id, desc: stylePrompt(style.id) ?? style.name, gender: style.gender, length: style.length }
          : null,
        color: color ? { name: color.name, hex: color.hex, strength: t.strength } : null,
        aspect: ratio < 0.9 ? '3:4' : '1:1',
      },
      { timeoutMs: 90000, retries: 0, userId: s.ensureAiId() },
    );
    if (!res?.image) return { ok: false, message: 'Máy chủ không trả ảnh. Thử lại sau.' };
    const uri = saveBase64(res.image, 'looks', res.format ?? 'jpg');
    // Giữ ảnh gốc đã cắt để so trước/sau ở màn ảnh đã lưu.
    const before = keep(c.uri, 'looks', 'jpg');
    s.consumeAi();
    const look: Look = {
      id: uid(),
      uri,
      before,
      ratio,
      styleId: t.styleId,
      colorId: t.colorId,
      strength: t.strength,
      at: Date.now(),
      ai: true,
    };
    s.addLook(look);
    track('ai_photo', { style: t.styleId ?? '', color: t.colorId ?? '' });
    return { ok: true, look };
  } catch (e) {
    track('ai_photo_fail', { code: e instanceof AiUnavailableError ? e.status : e instanceof AiQuotaError ? 429 : -1 });
    return { ok: false, ...aiErrorMessage(e) };
  } finally {
    remove(crop);
  }
}
