#!/bin/bash
# Kiểm ảnh "Lưu khung hình" (G4, e2e 16): ảnh JPG phải là một khung của video thử đã dùng.
# Dùng: frame-check.sh <ảnh jpg> <thư mục media thử>
# Cách đo: với mỗi video thử (dọc và ngang), thu từng khung (10 khung/giây) về đúng cỡ ảnh, lấy SSIM cao nhất. Đạt khi
# > 0,86. Lượt 25e3b77 (ảnh 295x166 của video ngang): khung đúng 0,89, video dọc 0,83, ảnh đen 0,54.
set -u
img="$1"
media="$2"
[ -f "$img" ] || { echo "FAIL: không có ảnh khung hình"; exit 1; }
size=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0:s=x "$img")
[ -n "$size" ] || { echo "FAIL: không đọc được ảnh"; exit 1; }
echo "ảnh: $size"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp "$img" "$tmp/img.jpg"
best=0
bestf=""
for src in "$media"/clip-portrait.mp4 "$media"/clip-landscape.mp4; do
  [ -f "$src" ] || continue
  name=$(basename "$src" .mp4)
  # Khung xem trước giữ tỉ lệ khung dự án; nguồn đặt vừa khung (cover) nên thu về đúng cỡ ảnh rồi cắt giữa.
  w=${size%x*}
  h=${size#*x}
  ffmpeg -loglevel error -y -i "$src" \
    -vf "fps=10,scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}" "$tmp/${name}-%03d.png"
  for f in "$tmp/${name}"-*.png; do
    v=$(ffmpeg -loglevel info -i "$tmp/img.jpg" -i "$f" -lavfi "[0:v]format=yuv444p[a];[1:v]format=yuv444p[b];[a][b]ssim" \
      -f null - 2>&1 | grep -oE "All:[0-9.]+" | cut -d: -f2)

    if awk -v a="${v:-0}" -v b="$best" 'BEGIN{exit !(a > b)}'; then
      best="$v"
      bestf=$(basename "$f")
    fi
  done
done
echo "SSIM cao nhất: $best (khung $bestf)"
if awk -v a="$best" 'BEGIN{exit !(a > 0.86)}'; then
  echo "PASS: ảnh lưu là một khung của video thử"
else
  echo "FAIL: ảnh lưu không khớp khung nào của video thử"
  exit 1
fi
