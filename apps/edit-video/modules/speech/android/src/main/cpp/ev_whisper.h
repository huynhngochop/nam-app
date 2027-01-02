// Phần lõi nhận giọng nói của app edit video, không phụ thuộc JNI (dịch thử được trên máy tính).
#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace ev {

// Một mảnh (token) do Whisper trả về, thời gian theo ms tính từ đầu cửa sổ âm thanh.
struct Token {
  std::string text;  // byte UTF-8, có thể chỉ là một phần của một ký tự
  int64_t t0;
  int64_t t1;
  float p;
  bool special;  // token đặc biệt (<|endoftext|>, mốc thời gian…): bỏ
};

// Một chữ hoàn chỉnh (với tiếng Việt: một âm tiết), thời gian ms.
struct Word {
  std::string text;
  int64_t t0;
  int64_t t1;
  float p;
};

// Ghép các token thành chữ: token bắt đầu bằng dấu cách mở chữ mới, token còn lại nối vào chữ trước (dấu câu, phần
// sau của một ký tự UTF-8 nhiều byte). Bỏ token đặc biệt và chữ rỗng.
void assemble_words(const std::vector<Token>& tokens, std::vector<Word>& out);

// Thoát chuỗi cho JSON (", \, ký tự điều khiển). Byte UTF-8 giữ nguyên.
void json_escape(const std::string& in, std::string& out);

// Chọn điểm cắt cửa sổ trong [from, to) ở khung 100 ms yên lặng nhất (đỡ cắt ngang một chữ).
int64_t quiet_cut(const int16_t* pcm, int64_t from, int64_t to);

// Năng lượng trung bình (RMS) của đoạn float, 0..1.
float rms(const float* pcm, int64_t n);

struct Handle;

// Nạp mô hình ggml. Lỗi thì trả nullptr và ghi err.
Handle* init(const char* model_path, std::string& err);
// Nạp mô hình từ đoạn [offset, offset + length) của file đã mở (mô hình không nén nằm trong APK). Đọc hết lúc nạp,
// fd đóng được ngay sau khi hàm trả về.
Handle* init_fd(int fd, int64_t offset, int64_t length, std::string& err);
void release(Handle* h);
// Đặt cờ huỷ: việc đang chạy dừng ở lần kiểm tra kế tiếp (giữa các lớp mạng).
void cancel(Handle* h);

typedef void (*ProgressFn)(int percent, void* user);

enum Result { OK = 0, CANCELLED = 1, FAILED = -1 };

// Nhận giọng từ file PCM s16le 16 kHz mono. Âm thanh dài được chia cửa sổ `window_sec` giây (cắt ở chỗ yên lặng).
// Kết quả JSON: {"lang":"vi","segments":[{"t0":0,"t1":1200,"ns":0.1,"words":[{"w":"xin","t0":0,"t1":300,"p":0.9}]}]}
// với thời gian ms tính từ đầu file.
Result transcribe_file(Handle* h, const char* pcm_path, const char* language, int threads, int window_sec,
                       ProgressFn progress, void* user, std::string& out_json, std::string& err);

}  // namespace ev
