#!/bin/bash
# Kiểm pixel chuyển cảnh chồng lớp "Hoà tan chồng" (e2e 14).
# Dùng: overlap-check.sh <video xuất> <video nguồn | thư mục media của e2e>
# Dự án: cùng video nguồn (dài D giây) hai lần, chuyển cảnh chồng 0,5 giây ở chỗ nối D. Lớp chồng là đuôi đoạn 1 (hết
# file thì giữ khung cuối) mờ dần trên đầu đoạn 2. Đạt khi: video xuất dài gần 2D (chuyển cảnh chồng không làm ngắn
# timeline), có tiếng, và khung giữa chỗ nối giống "trung bình khung cuối nguồn + khung đầu nguồn" hơn hẳn từng khung
# riêng (cắt thẳng hay mờ qua đen đều trượt).
set -u
out="$1"
src="$2"
work=$(mktemp -d)
dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1" | cut -d. -f1-2; }
frame() {
  ffmpeg -loglevel error -y -ss "$2" -i "$1" -frames:v 1 \
    -vf "scale=360:640:force_original_aspect_ratio=increase,crop=360:640,format=rgb24" "$3"
}
# Khung cuối cùng của file (lớp chồng giữ khung này khi hết nguồn).
lastframe() {
  ffmpeg -loglevel error -y -sseof -0.5 -i "$1" -update 1 \
    -vf "scale=360:640:force_original_aspect_ratio=increase,crop=360:640,format=rgb24" "$2"
}
psnr() { ffmpeg -loglevel info -i "$1" -i "$2" -lavfi psnr -f null - 2>&1 | grep -o 'average:[0-9.a-z]*' | cut -d: -f2; }
gt() { awk -v a="${1/inf/999}" -v b="${2/inf/999}" -v m="$3" 'BEGIN{exit !(a > b + m)}'; }

od=$(dur "$out")
[ -n "$od" ] || { echo "FAIL: không đọc được video xuất"; exit 1; }
echo "video xuất: ${od}s"
# Đối số 2 là thư mục media: chọn video nguồn mà hai lần độ dài của nó khớp video xuất.
if [ -d "$src" ]; then
  dir="$src"
  src=""
  for f in "$dir"/clip-portrait.mp4 "$dir"/clip-landscape.mp4; do
    d=$(dur "$f")
    if awk -v a="$od" -v b="$d" 'BEGIN{x=a-2*b; if(x<0)x=-x; exit !(x<=0.8)}'; then
      src="$f"
      break
    fi
  done
  [ -n "$src" ] || { echo "FAIL: video xuất ${od}s không dài gấp đôi video nguồn nào"; exit 1; }
fi
sd=$(dur "$src")
echo "nguồn: $src (${sd}s)"
awk -v a="$od" -v b="$sd" 'BEGIN{x=a-2*b; if(x<0)x=-x; exit !(x<=0.8)}' ||
  { echo "FAIL: video xuất không dài gần gấp đôi nguồn"; exit 1; }
ffprobe -v error -select_streams a -show_entries stream=codec_name -of csv=p=0 "$out" | grep -q . ||
  { echo "FAIL: video xuất không có tiếng"; exit 1; }

mid=$(awk -v d="$sd" 'BEGIN{printf "%.2f", d+0.25}')
frame "$out" "$mid" "$work/o.png"
lastframe "$src" "$work/a.png"
frame "$src" 0.25 "$work/b.png"
# Trộn đuôi đoạn 1 với đầu đoạn 2 theo tỉ lệ k (0 = chỉ đoạn 1, 1 = chỉ đoạn 2), tìm k khớp khung xuất nhất.
best_k=""
best_p=0
for k in 0 0.2 0.35 0.5 0.65 0.8 1; do
  ffmpeg -loglevel error -y -i "$work/a.png" -i "$work/b.png" -lavfi "blend=all_expr='A*(1-$k)+B*$k'" "$work/mix.png"
  p=$(psnr "$work/o.png" "$work/mix.png")
  echo "  k=$k: $p dB"
  if gt "$p" "$best_p" 0; then
    best_p="$p"
    best_k="$k"
  fi
done
echo "khớp nhất: k=$best_k ($best_p dB)"
ok=0
case "$best_k" in
  0 | 1) echo "FAIL: khung giữa chỗ nối là một hình (k=$best_k), không phải hai hình chồng"; ok=1 ;;
esac
gt "$best_p" 30 0 || { echo "FAIL: khung giữa chỗ nối không giống hai hình chồng ($best_p dB, cần trên 30 dB)"; ok=1; }
[ $ok -eq 0 ] && echo "PASS: chuyển cảnh chồng lớp hiện đúng"
exit $ok
