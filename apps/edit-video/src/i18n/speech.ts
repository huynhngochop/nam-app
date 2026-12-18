/** Chữ giao diện của phụ đề tự động và đọc chữ thành giọng (file riêng của luồng giọng nói, không sửa vi.ts). */
import { CAPTION_MODEL, formatMb } from '../speech/model';
import type { SpeechErrorCode, SpeechLanguage } from '../speech/types';

const MODEL_SIZE = formatMb(CAPTION_MODEL.approxBytes);

export const speech = {
  captions: {
    title: 'Phụ đề tự động',
    sub: 'Nhận giọng nói trong video thành phụ đề từng chữ. Chạy ngay trên máy, tiếng không rời khỏi điện thoại.',
    unavailable: 'Phụ đề tự động cần điện thoại Android.',
    start: 'Tạo phụ đề',
    redo: 'Tạo lại phụ đề',
    language: 'Ngôn ngữ trong video',
    languages: { vi: 'Tiếng Việt', en: 'Tiếng Anh', auto: 'Tự nhận ra' } satisfies Record<SpeechLanguage, string>,
    style: 'Kiểu phụ đề',
    working: 'Đang nghe video…',
    progress: (percent: number) => `Đang tạo phụ đề… ${Math.max(0, Math.min(100, Math.round(percent)))}%`,
    cancel: 'Dừng',
    done: (lines: number) => `Đã thêm ${lines} dòng phụ đề`,
    empty: 'Không nghe thấy lời nói nào trong video.',
    noAudio: 'Video chưa có tiếng (hoặc đã tắt tiếng hết) nên chưa tạo được phụ đề.',
    replaceTitle: 'Thay phụ đề cũ?',
    replaceBody: 'Video đã có phụ đề tự động. Phụ đề mới sẽ thay cho phụ đề cũ.',
    replace: 'Thay',
    keep: 'Giữ phụ đề cũ',
    hint: 'Mẹo: chạm vào một dòng để sửa chữ, kéo để đổi vị trí.',
  },
  model: {
    title: 'Tải bộ nhận giọng',
    prompt: `Lần đầu dùng phụ đề tự động cần tải bộ nhận giọng khoảng ${MODEL_SIZE}. Tải một lần, sau đó dùng được cả khi không có mạng.`,
    wifiHint: 'Nên dùng Wi-Fi để đỡ tốn dữ liệu di động.',
    download: `Tải ngay (${MODEL_SIZE})`,
    later: 'Để sau',
    downloading: 'Đang tải bộ nhận giọng…',
    progress: (receivedBytes: number, totalBytes: number) =>
      totalBytes > 0
        ? `Đang tải ${formatMb(receivedBytes)} / ${formatMb(totalBytes)}`
        : `Đang tải ${formatMb(receivedBytes)}`,
    resume: 'Tải tiếp',
    ready: 'Bộ nhận giọng đã sẵn sàng',
    remove: 'Xoá bộ nhận giọng',
    removeBody: (size: string) => `Giải phóng ${size}. Lần sau dùng phụ đề tự động sẽ phải tải lại.`,
    size: (bytes: number) => formatMb(bytes),
  },
  tts: {
    title: 'Đọc chữ thành giọng',
    sub: 'Biến chữ thành giọng đọc rồi thêm vào video.',
    placeholder: 'Nhập chữ cần đọc…',
    voice: 'Giọng đọc',
    rate: 'Tốc độ',
    pitch: 'Cao độ',
    preview: 'Nghe thử',
    add: 'Thêm vào video',
    working: 'Đang tạo giọng đọc…',
    noVoices: 'Máy chưa có giọng đọc nào dùng được khi không có mạng.',
    noVietnamese:
      'Máy chưa có giọng tiếng Việt. Vào Cài đặt > Hệ thống > Ngôn ngữ > Chuyển văn bản thành giọng nói để tải giọng.',
    voiceName: (language: string, index: number, quality?: number) =>
      `${languageName(language)} · Giọng ${index}${quality !== undefined && quality >= 400 ? ' (chất lượng cao)' : ''}`,
    defaultVoice: 'Giọng mặc định của máy',
  },
  errors: {
    UNAVAILABLE: 'Tính năng giọng nói chỉ có trên Android.',
    BUSY: 'Đang có việc khác chạy, chờ xong rồi thử lại.',
    CANCELLED: 'Đã dừng.',
    MODEL_NOT_READY: 'Chưa tải bộ nhận giọng.',
    NO_NETWORK: 'Không có mạng. Kết nối mạng rồi bấm Tải tiếp, phần đã tải vẫn được giữ.',
    NO_SPACE: `Máy không đủ chỗ trống. Cần khoảng ${MODEL_SIZE} để tải bộ nhận giọng.`,
    DOWNLOAD_FAILED: 'Tải chưa được. Thử lại sau ít phút.',
    BAD_MODEL: 'File bộ nhận giọng bị lỗi. Xoá rồi tải lại.',
    CHECKSUM_MISMATCH: 'File tải về không khớp bản gốc. Xoá rồi tải lại.',
    NATIVE_LOAD_FAILED: 'Máy này chưa chạy được bộ nhận giọng.',
    NO_AUDIO: 'Video chưa có tiếng để tạo phụ đề.',
    TRANSCRIBE_FAILED: 'Chưa tạo được phụ đề. Thử lại hoặc cắt video ngắn hơn.',
    TTS_UNAVAILABLE: 'Máy chưa có bộ đọc chữ thành giọng (Google Text-to-Speech).',
    TTS_FAILED: 'Chưa tạo được giọng đọc. Thử giọng khác hoặc rút ngắn chữ.',
    OUT_OF_MEMORY: 'Máy không đủ bộ nhớ. Đóng bớt ứng dụng khác rồi thử lại.',
    UNKNOWN: 'Có lỗi xảy ra. Thử lại nhé.',
  } satisfies Record<SpeechErrorCode, string>,
};

const LANGUAGE_NAMES: Record<string, string> = {
  vi: 'Tiếng Việt',
  en: 'Tiếng Anh',
  ja: 'Tiếng Nhật',
  ko: 'Tiếng Hàn',
  zh: 'Tiếng Trung',
  fr: 'Tiếng Pháp',
  de: 'Tiếng Đức',
  es: 'Tiếng Tây Ban Nha',
  th: 'Tiếng Thái',
  id: 'Tiếng Indonesia',
};

/** Tên ngôn ngữ tiếng Việt từ mã BCP-47 ('vi-VN' → 'Tiếng Việt'). */
export function languageName(tag: string): string {
  const base = tag.toLowerCase().split(/[-_]/)[0];
  return LANGUAGE_NAMES[base] ?? tag;
}
