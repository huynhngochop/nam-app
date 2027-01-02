// Lõi nhận giọng nói: đọc PCM theo cửa sổ, gọi whisper_full với mốc thời gian từng token, ghép token thành chữ.
#include "ev_whisper.h"

#include <atomic>
#include <cmath>
#include <cstdio>
#include <cstring>

#include <cerrno>
#include <unistd.h>

#include "whisper.h"

#ifdef __ANDROID__
#include <android/log.h>
#endif

namespace ev {

static const int kRate = 16000;  // Whisper cần 16 kHz mono

struct Handle {
  whisper_context* ctx = nullptr;
  std::atomic<bool> abort{false};
};

// ---------------------------------------------------------------------------------------------------------------
// Ghi log: chỉ giữ lỗi (bản phát hành không in tiến độ của whisper ra logcat).

static void log_cb(enum ggml_log_level level, const char* text, void* /*user*/) {
#ifdef __ANDROID__
  if (level == GGML_LOG_LEVEL_ERROR) __android_log_print(ANDROID_LOG_ERROR, "evspeech", "%s", text);
#else
  (void)level;
  (void)text;
#endif
}

// ---------------------------------------------------------------------------------------------------------------
// Hàm thuần

// Bỏ phần đuôi là ký tự UTF-8 chưa đủ byte (token cuối có thể dừng giữa một chữ có dấu).
static void trim_utf8_tail(std::string& s) {
  size_t n = s.size();
  if (n == 0) return;
  size_t i = n;
  int back = 0;
  // Lùi qua tối đa 3 byte tiếp nối (10xxxxxx) để tìm byte đầu của ký tự cuối.
  while (i > 0 && back < 4) {
    unsigned char c = (unsigned char)s[i - 1];
    if ((c & 0xC0) != 0x80) break;
    i--;
    back++;
  }
  if (i == 0) {
    s.clear();
    return;
  }
  unsigned char lead = (unsigned char)s[i - 1];
  size_t need = 1;
  if ((lead & 0x80) == 0) need = 1;
  else if ((lead & 0xE0) == 0xC0) need = 2;
  else if ((lead & 0xF0) == 0xE0) need = 3;
  else if ((lead & 0xF8) == 0xF0) need = 4;
  else {
    s.resize(i - 1);  // byte đầu sai: bỏ
    return;
  }
  size_t have = n - (i - 1);
  if (have < need) s.resize(i - 1);
}

static bool is_space(char c) { return c == ' ' || c == '\t' || c == '\n' || c == '\r'; }

void assemble_words(const std::vector<Token>& tokens, std::vector<Word>& out) {
  Word cur{"", 0, 0, 0.f};
  int count = 0;
  float psum = 0.f;
  auto flush = [&]() {
    if (count > 0) {
      trim_utf8_tail(cur.text);
      // bỏ khoảng trắng ở cuối
      while (!cur.text.empty() && is_space(cur.text.back())) cur.text.pop_back();
      if (!cur.text.empty()) {
        cur.p = psum / (float)count;
        if (cur.t1 < cur.t0) cur.t1 = cur.t0;
        out.push_back(cur);
      }
    }
    cur = Word{"", 0, 0, 0.f};
    count = 0;
    psum = 0.f;
  };
  for (const Token& t : tokens) {
    if (t.special || t.text.empty()) continue;
    size_t lead = 0;
    while (lead < t.text.size() && is_space(t.text[lead])) lead++;
    bool starts_new = lead > 0 || count == 0;
    if (starts_new) flush();
    std::string piece = t.text.substr(lead);
    if (piece.empty()) continue;  // token chỉ toàn dấu cách
    if (count == 0) cur.t0 = t.t0;
    cur.text += piece;
    cur.t1 = t.t1;
    psum += t.p;
    count++;
  }
  flush();
}

void json_escape(const std::string& in, std::string& out) {
  for (unsigned char c : in) {
    switch (c) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (c < 0x20) {
          char buf[8];
          snprintf(buf, sizeof(buf), "\\u%04x", c);
          out += buf;
        } else {
          out += (char)c;
        }
    }
  }
}

int64_t quiet_cut(const int16_t* pcm, int64_t from, int64_t to) {
  const int64_t frame = kRate / 10;  // 100 ms
  const int64_t hop = frame / 2;
  if (to - from < frame) return to;
  int64_t best = to;
  double best_e = -1.0;
  for (int64_t s = from; s + frame <= to; s += hop) {
    double e = 0.0;
    for (int64_t i = s; i < s + frame; i++) {
      double v = (double)pcm[i];
      e += v * v;
    }
    if (best_e < 0.0 || e < best_e) {
      best_e = e;
      best = s + hop;
    }
  }
  return best;
}

float rms(const float* pcm, int64_t n) {
  if (n <= 0) return 0.f;
  double e = 0.0;
  for (int64_t i = 0; i < n; i++) e += (double)pcm[i] * (double)pcm[i];
  return (float)std::sqrt(e / (double)n);
}

// ---------------------------------------------------------------------------------------------------------------
// Mô hình

Handle* init(const char* model_path, std::string& err) {
  whisper_log_set(log_cb, nullptr);
  whisper_context_params cp = whisper_context_default_params();
  cp.use_gpu = false;
  whisper_context* ctx = whisper_init_from_file_with_params(model_path, cp);
  if (!ctx) {
    err = "Không nạp được mô hình nhận giọng";
    return nullptr;
  }
  Handle* h = new Handle();
  h->ctx = ctx;
  return h;
}

namespace {

// Bộ đọc cho whisper_init_with_params: đọc tuần tự một đoạn của file bằng pread (không đổi vị trí của fd).
struct FdSlice {
  int fd;
  int64_t offset;
  int64_t length;
  int64_t pos;
};

size_t slice_read(void* ctx, void* output, size_t size) {
  FdSlice* s = (FdSlice*)ctx;
  int64_t left = s->length - s->pos;
  if (left <= 0) return 0;
  if ((int64_t)size > left) size = (size_t)left;
  size_t done = 0;
  char* out = (char*)output;
  while (done < size) {
    ssize_t n = pread(s->fd, out + done, size - done, (off_t)(s->offset + s->pos + (int64_t)done));
    if (n < 0 && errno == EINTR) continue;
    if (n <= 0) break;
    done += (size_t)n;
  }
  s->pos += (int64_t)done;
  return done;
}

bool slice_eof(void* ctx) {
  FdSlice* s = (FdSlice*)ctx;
  return s->pos >= s->length;
}

void slice_close(void* /*ctx*/) {}

}  // namespace

Handle* init_fd(int fd, int64_t offset, int64_t length, std::string& err) {
  if (fd < 0 || offset < 0 || length <= 0) {
    err = "Không mở được mô hình nhận giọng trong app";
    return nullptr;
  }
  whisper_log_set(log_cb, nullptr);
  whisper_context_params cp = whisper_context_default_params();
  cp.use_gpu = false;
  FdSlice slice{fd, offset, length, 0};
  whisper_model_loader loader{};
  loader.context = &slice;
  loader.read = slice_read;
  loader.eof = slice_eof;
  loader.close = slice_close;
  whisper_context* ctx = whisper_init_with_params(&loader, cp);
  if (!ctx) {
    err = "Không nạp được mô hình nhận giọng";
    return nullptr;
  }
  Handle* h = new Handle();
  h->ctx = ctx;
  return h;
}

void release(Handle* h) {
  if (!h) return;
  if (h->ctx) whisper_free(h->ctx);
  delete h;
}

void cancel(Handle* h) {
  if (h) h->abort.store(true);
}

// ---------------------------------------------------------------------------------------------------------------
// Nhận giọng

namespace {

struct ProgressCtx {
  ProgressFn fn;
  void* user;
  int window;
  int windows;
  int last;
};

void on_progress(whisper_context* /*ctx*/, whisper_state* /*state*/, int progress, void* user) {
  ProgressCtx* pc = (ProgressCtx*)user;
  if (!pc || !pc->fn) return;
  int pct = (pc->window * 100 + progress) / (pc->windows > 0 ? pc->windows : 1);
  if (pct > 99) pct = 99;
  if (pct != pc->last) {
    pc->last = pct;
    pc->fn(pct, pc->user);
  }
}

bool on_abort(void* user) { return ((Handle*)user)->abort.load(); }

bool on_encoder_begin(whisper_context* /*ctx*/, whisper_state* /*state*/, void* user) {
  return !((Handle*)user)->abort.load();
}

bool read_samples(FILE* f, int64_t from, int64_t count, std::vector<int16_t>& buf) {
  buf.resize((size_t)count);
  if (count == 0) return true;
  if (fseeko(f, (off_t)(from * 2), SEEK_SET) != 0) return false;
  size_t got = fread(buf.data(), 2, (size_t)count, f);
  if ((int64_t)got < count) std::memset(buf.data() + got, 0, (size_t)(count - (int64_t)got) * 2);
  return true;
}

}  // namespace

Result transcribe_file(Handle* h, const char* pcm_path, const char* language, int threads, int window_sec,
                       ProgressFn progress, void* user, std::string& out_json, std::string& err) {
  out_json.clear();
  if (!h || !h->ctx) {
    err = "Mô hình chưa nạp";
    return FAILED;
  }
  // Không xoá cờ huỷ ở đây: mỗi lần nhận giọng nạp một Handle mới, lệnh Dừng tới sớm vẫn phải có hiệu lực.

  FILE* f = fopen(pcm_path, "rb");
  if (!f) {
    err = "Không mở được file âm thanh tạm";
    return FAILED;
  }
  fseeko(f, 0, SEEK_END);
  const int64_t total = (int64_t)ftello(f) / 2;

  if (window_sec < 30) window_sec = 30;
  const int64_t win = (int64_t)window_sec * kRate;
  const int windows = (int)((total + win - 1) / win);
  const whisper_token eot = whisper_token_eot(h->ctx);

  std::string lang = (language && *language) ? language : "auto";
  std::string detected;
  std::string segs;
  bool first_seg = true;

  std::vector<int16_t> pcm16;
  std::vector<float> pcm;
  std::vector<Token> tokens;
  std::vector<Word> words;

  ProgressCtx pc{progress, user, 0, windows, -1};
  int64_t pos = 0;
  Result result = OK;

  while (pos < total) {
    if (h->abort.load()) {
      result = CANCELLED;
      break;
    }
    int64_t end = pos + win;
    if (end < total) {
      // Tìm chỗ yên lặng trong 2 giây cuối cửa sổ để cắt.
      int64_t from = end - 2 * kRate;
      if (from < pos + kRate) from = pos + kRate;
      if (!read_samples(f, from, end - from, pcm16)) {
        err = "Lỗi đọc âm thanh tạm";
        result = FAILED;
        break;
      }
      end = from + quiet_cut(pcm16.data(), 0, end - from);
    } else {
      end = total;
    }
    const int64_t n = end - pos;
    if (!read_samples(f, pos, n, pcm16)) {
      err = "Lỗi đọc âm thanh tạm";
      result = FAILED;
      break;
    }
    pcm.resize((size_t)n);
    for (int64_t i = 0; i < n; i++) pcm[(size_t)i] = (float)pcm16[(size_t)i] / 32768.0f;

    const int64_t offset_ms = pos * 1000 / kRate;
    // Cửa sổ quá ngắn hoặc gần như im lặng: bỏ qua (Whisper hay "bịa" chữ trên đoạn im lặng).
    if (n >= kRate / 2 && rms(pcm.data(), n) >= 0.003f) {
      whisper_full_params p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
      p.n_threads = threads > 0 ? threads : 4;
      p.print_progress = false;
      p.print_realtime = false;
      p.print_timestamps = false;
      p.print_special = false;
      p.translate = false;
      p.token_timestamps = true;
      // Mốc thời gian từng token; chữ được ghép ở assemble_words và chia dòng ở phía JS (src/speech/lines.ts) nên để
      // max_len = 0 (không bắt whisper cắt đoạn). split_on_word chỉ có tác dụng khi max_len > 0, bật sẵn cho an toàn.
      p.max_len = 0;
      p.split_on_word = true;
      p.suppress_nst = true;
      p.language = lang.c_str();
      p.detect_language = false;
      p.progress_callback = on_progress;
      p.progress_callback_user_data = &pc;
      p.abort_callback = on_abort;
      p.abort_callback_user_data = h;
      p.encoder_begin_callback = on_encoder_begin;
      p.encoder_begin_callback_user_data = h;

      int rc = whisper_full(h->ctx, p, pcm.data(), (int)n);
      if (h->abort.load()) {
        result = CANCELLED;
        break;
      }
      if (rc != 0) {
        err = "Nhận giọng thất bại";
        result = FAILED;
        break;
      }
      int lang_id = whisper_full_lang_id(h->ctx);
      if (detected.empty() && lang_id >= 0) {
        const char* ls = whisper_lang_str(lang_id);
        if (ls) detected = ls;
        // Các cửa sổ sau dùng đúng ngôn ngữ đã nhận ra, đỡ nhảy ngôn ngữ giữa chừng.
        if (lang == "auto" && !detected.empty()) lang = detected;
      }

      const int ns = whisper_full_n_segments(h->ctx);
      for (int i = 0; i < ns; i++) {
        const int64_t st0 = whisper_full_get_segment_t0(h->ctx, i) * 10;
        int64_t st1 = whisper_full_get_segment_t1(h->ctx, i) * 10;
        if (st1 < st0) st1 = st0;
        // Đoạn mà âm thanh gần như im lặng: bỏ.
        int64_t a = st0 * kRate / 1000, b = st1 * kRate / 1000;
        if (a < 0) a = 0;
        if (b > n) b = n;
        if (b > a && rms(pcm.data() + a, b - a) < 0.004f) continue;

        tokens.clear();
        const int nt = whisper_full_n_tokens(h->ctx, i);
        for (int j = 0; j < nt; j++) {
          whisper_token_data d = whisper_full_get_token_data(h->ctx, i, j);
          const char* tx = whisper_full_get_token_text(h->ctx, i, j);
          int64_t t0 = d.t0 * 10, t1 = d.t1 * 10;
          if (t0 < st0) t0 = st0;
          if (t1 > st1) t1 = st1;
          if (t1 < t0) t1 = t0;
          tokens.push_back(Token{tx ? tx : "", t0 + offset_ms, t1 + offset_ms, d.p, d.id >= eot});
        }
        words.clear();
        assemble_words(tokens, words);
        if (words.empty()) continue;

        char num[96];
        if (!first_seg) segs += ',';
        first_seg = false;
        snprintf(num, sizeof(num), "{\"t0\":%lld,\"t1\":%lld,\"ns\":%.3f,\"words\":[", (long long)(st0 + offset_ms),
                 (long long)(st1 + offset_ms), whisper_full_get_segment_no_speech_prob(h->ctx, i));
        segs += num;
        for (size_t k = 0; k < words.size(); k++) {
          const Word& w = words[k];
          if (k) segs += ',';
          segs += "{\"w\":\"";
          json_escape(w.text, segs);
          snprintf(num, sizeof(num), "\",\"t0\":%lld,\"t1\":%lld,\"p\":%.3f}", (long long)w.t0, (long long)w.t1, w.p);
          segs += num;
        }
        segs += "]}";
      }
    }

    pos = end;
    pc.window++;
    if (progress) {
      int pct = pc.window * 100 / windows;
      progress(pct > 99 ? 99 : pct, user);
    }
  }
  fclose(f);

  if (result != OK) return result;
  out_json = "{\"lang\":\"";
  json_escape(detected, out_json);
  out_json += "\",\"segments\":[";
  out_json += segs;
  out_json += "]}";
  return OK;
}

}  // namespace ev
