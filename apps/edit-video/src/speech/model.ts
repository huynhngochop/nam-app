/**
 * Mô hình phụ đề: Whisper "base" đa ngôn ngữ (có tiếng Việt), lượng tử q5_1, định dạng ggml của whisper.cpp.
 * Gộp sẵn trong APK (Hợp duyệt 01/01/2027, +~57 MB): CI tải một lần bằng .github/scripts/fetch-caption-model.sh, đặt ở
 * assets/`assetPath` không nén, native đọc thẳng từ APK (không chép ra máy). Bản dựng thiếu file đó (dựng tay) thì vẫn
 * mời tải như cũ, lưu ở bộ nhớ riêng của app (files/speech).
 */
export interface CaptionModelSpec {
  /** Đường dẫn trong assets của APK; đuôi .ggml để giữ không nén (noCompress 'ggml'). */
  assetPath: string;
  fileName: string;
  url: string;
  /** Dung lượng để hiện trong lời mời tải. */
  approxBytes: number;
  /** Khoảng dung lượng chấp nhận (chặn file sai, trang lỗi HTML…). */
  minBytes: number;
  maxBytes: number;
  /**
   * SHA-256 của file. null: chưa có mã băm được công bố ở nguồn đọc được lúc viết (Hugging Face bị chặn trong môi
   * trường dựng, kho whisper.cpp chỉ công bố SHA-1 cho mô hình chưa lượng tử). Khi null, máy vẫn kiểm tra dung lượng
   * đúng như máy chủ báo, đầu file ggml và nạp thử được. Điền mã băm khi đã đo trên một bản tải thật.
   */
  sha256: string | null;
}

export const CAPTION_MODEL: CaptionModelSpec = {
  assetPath: 'speech/ggml-base-q5_1.ggml',
  fileName: 'ggml-base-q5_1.bin',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin',
  approxBytes: 59_700_000,
  minBytes: 56_000_000,
  maxBytes: 63_000_000,
  sha256: null,
};

/** Dung lượng dạng "57 MB" (MB = 1024 × 1024 byte, như trình quản lý file trên Android). */
export function formatMb(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`.replace('.', ',');
}
