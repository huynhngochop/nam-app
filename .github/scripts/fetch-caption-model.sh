#!/bin/bash
# Tải mô hình phụ đề của Dựng Video (Whisper base q5_1, ~57 MB) vào assets của module giọng nói, để gộp sẵn trong APK
# (Hợp duyệt 01/01/2027: phụ đề chạy không mạng ngay từ đầu). Không commit file này (.gitignore); workflow lưu đệm bằng
# actions/cache nên chỉ tải lại khi khoá đệm đổi. Nguồn là Hugging Face (không qua Supabase).
# Dùng: fetch-caption-model.sh   (chạy từ gốc repo)
set -euo pipefail

url="https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin"
dest="apps/edit-video/modules/speech/android/src/main/assets/speech/ggml-base-q5_1.ggml"
# Khoảng dung lượng chấp nhận, giống CAPTION_MODEL.minBytes/maxBytes ở apps/edit-video/src/speech/model.ts.
min=56000000
max=63000000
# SHA-256 của bản đã kiểm (đo ở CI 01/01/2027, 59 707 625 byte); để trống thì chỉ kiểm dung lượng và đầu file.
sha="422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898"

check() {
  local f="$1" n head got
  [ -f "$f" ] || return 1
  n=$(stat -c %s "$f")
  if [ "$n" -lt "$min" ] || [ "$n" -gt "$max" ]; then
    echo "mô hình phụ đề: dung lượng $n byte nằm ngoài [$min, $max]"
    return 1
  fi
  # Mô hình ggml của whisper.cpp mở đầu bằng "lmgg" (số 0x67676d6c, little-endian).
  head=$(head -c 4 "$f")
  if [ "$head" != "lmgg" ]; then
    echo "mô hình phụ đề: đầu file không phải ggml"
    return 1
  fi
  got=$(sha256sum "$f" | cut -d' ' -f1)
  if [ -n "$sha" ] && [ "$got" != "$sha" ]; then
    echo "mô hình phụ đề: SHA-256 $got khác bản đã ghim $sha"
    return 1
  fi
  echo "mô hình phụ đề: $n byte, SHA-256 $got"
}

mkdir -p "$(dirname "$dest")"
if check "$dest"; then
  echo "mô hình phụ đề: dùng bản trong bộ đệm"
  exit 0
fi
rm -f "$dest" "$dest.part"
for i in 1 2 3 4; do
  if curl -fL --retry 3 --retry-delay 5 --connect-timeout 30 -sS -o "$dest.part" "$url" && check "$dest.part"; then
    mv "$dest.part" "$dest"
    echo "mô hình phụ đề: đã tải"
    exit 0
  fi
  echo "mô hình phụ đề: tải lỗi lần $i, thử lại sau 20 giây"
  rm -f "$dest.part"
  sleep 20
done
echo "::error title=Mô hình phụ đề::không tải được $url"
exit 1
