/**
 * Chế độ Ảnh AI (tuỳ chọn, cần mạng): gửi ảnh mặt đã cắt lên Cổng AI chung để tạo ảnh kiểu tóc như thật.
 *
 * Trạng thái hiện tại: CHƯA nối máy chủ. Nút chỉ hiện khi có cả hai cấu hình
 *   EXPO_PUBLIC_AI_GATEWAY_URL (Cổng AI chung của nam-app) và EXPO_PUBLIC_HAIR_AI=1.
 * Máy chủ mẫu ở server/hair-ai (chưa triển khai, chưa có khoá trả phí). App không bao giờ chứa khoá nhà cung cấp.
 *
 * Quy tắc riêng tư: hỏi đồng ý trước lần gửi đầu tiên (màn ai-consent), chỉ gửi ảnh đã cắt quanh mặt (1024 px),
 * không gửi ảnh gốc, không gửi mã định danh máy. Rút lại đồng ý trong Cài đặt.
 * Hạn mức: miễn phí AI_HAIR_DAILY_FREE lượt/ngày (thiết kế: xem quảng cáo có thưởng để mở, chưa làm),
 * Pro AI_HAIR_DAILY_PRO lượt/ngày (thiết kế: 30 lượt/tháng; máy chủ phải kiểm lại).
 */
import { AiQuotaError, AiUnavailableError, callAi, getConfig, getLimit, quotaLeft, track, uid } from '@nam/core';
import { cropForAi } from './vision';
import { saveBase64, toBase64, remove } from './files';
import { styleById } from './data/styles';
import { colorById } from './data/colors';
import { useHair, type Look, type Portrait, type TryState } from './store';

export function aiEnabled(): boolean {
  return !!getConfig().aiGatewayUrl && process.env.EXPO_PUBLIC_HAIR_AI === '1';
}

export function aiLeft(): number {
  const s = useHair.getState();
  const limit = s.pro ? getLimit('AI_HAIR_DAILY_PRO', 5) : getLimit('AI_HAIR_DAILY_FREE', 1);
  return quotaLeft(s.aiQuota, limit);
}

export type AiResult = { ok: true; look: Look } | { ok: false; message: string };

type AiResponse = { image: string; format?: 'jpg' | 'png' };

export async function makeAiPhoto(p: Portrait, t: TryState): Promise<AiResult> {
  if (!aiEnabled()) return { ok: false, message: 'Chế độ Ảnh AI chưa mở ở bản này.' };
  const s = useHair.getState();
  if (!s.aiConsent) return { ok: false, message: 'Cần bạn đồng ý gửi ảnh trước.' };
  if (aiLeft() <= 0) return { ok: false, message: 'Hôm nay bạn đã dùng hết lượt Ảnh AI. Mai thử lại nhé.' };
  const style = styleById(t.styleId);
  const color = colorById(t.colorId);
  if (!style && !color) return { ok: false, message: 'Chọn một kiểu tóc hoặc màu tóc trước.' };
  let crop: string | null = null;
  try {
    const c = await cropForAi(p.photo, p.box);
    crop = c.uri;
    const image = await toBase64(c.uri);
    const res = await callAi<AiResponse>(
      'hair-try',
      {
        image,
        style: style ? { id: style.id, name: style.name, gender: style.gender, length: style.length } : null,
        color: color ? { name: color.name, hex: color.hex, strength: t.strength } : null,
      },
      { timeoutMs: 60000 },
    );
    if (!res?.image) return { ok: false, message: 'Máy chủ không trả ảnh. Thử lại sau.' };
    const uri = saveBase64(res.image, 'looks', res.format ?? 'jpg');
    s.consumeAi();
    const look: Look = {
      id: uid(),
      uri,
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
    if (e instanceof AiQuotaError) return { ok: false, message: 'Hôm nay đã hết lượt Ảnh AI.' };
    if (e instanceof AiUnavailableError)
      return { ok: false, message: 'Không kết nối được máy chủ AI. Kiểm tra mạng rồi thử lại.' };
    return { ok: false, message: 'Tạo ảnh AI không thành công. Thử lại sau.' };
  } finally {
    remove(crop);
  }
}
