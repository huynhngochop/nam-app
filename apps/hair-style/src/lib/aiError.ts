import { AiQuotaError, AiUnavailableError } from '@nam/core';

/** Lỗi khi tạo Ảnh như thật → câu cho người dùng (theo mã máy chủ của Cổng AI). Thuần TS để kiểm thử. */
export function aiErrorMessage(e: unknown): { message: string; quota?: boolean } {
  if (e instanceof AiQuotaError)
    return {
      message: 'Hôm nay đã hết lượt Ảnh như thật. Mai thử tiếp, hoặc dùng bản xem nhanh trên máy.',
      quota: true,
    };
  if (e instanceof AiUnavailableError) {
    const status = (e as { status?: number }).status ?? 0;
    if (status === 404) return { message: 'Ảnh như thật chưa mở trên máy chủ. Thử lại sau nhé.' };
    if (status === 422)
      return { message: 'AI không tạo được ảnh này. Thử ảnh khác (mặt rõ, nhìn thẳng) hoặc chọn kiểu khác.' };
    if (status === 400 || status === 413) return { message: 'Ảnh không gửi được. Chụp hoặc chọn lại ảnh rồi thử.' };
    return { message: 'Không kết nối được máy chủ AI. Kiểm tra mạng rồi thử lại.' };
  }
  return { message: 'Tạo ảnh không thành công. Thử lại sau.' };
}
