#!/bin/bash
# Kiểm video xuất của e2e 21 (hiệu ứng mới và quay chậm mượt).
# Dùng: fx-slowmo-check.sh <video xuất> <thư mục media thử>
# - Quay chậm mượt 0,5x: video nguồn 30 khung/giây, không hoà khung thì chỉ còn khoảng 15 khung/giây. Đạt khi số khung
#   trung bình mỗi giây >= 25 và độ dài gấp đôi nguồn (sai lệch 15%).
# - Hiệu ứng Nắng chiếu (tia nắng từ góc trên phải): góc trên phải của video xuất sáng lên nhiều hơn góc dưới trái, so
#   với cùng góc của video nguồn (trung bình độ sáng Y của mọi khung). Đạt khi chênh lệch > 6.
set -u
out="$1"
media="$2"
[ -f "$out" ] || { echo "FAIL: không có video xuất"; exit 1; }
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out")
frames=$(ffprobe -v error -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0 "$out")
size=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0:s=x "$out")
echo "video xuất: ${size}, ${dur} giây, ${frames} khung"
w=${size%x*}
h=${size#*x}
fail=0
src=""
for f in "$media"/clip-landscape.mp4 "$media"/clip-portrait.mp4; do
  [ -f "$f" ] || continue
  sd=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f")
  if awk -v a="$dur" -v b="$sd" 'BEGIN{r=a/(2*b); exit !(r > 0.85 && r < 1.15)}'; then src="$f"; fi
done
if [ -z "$src" ]; then
  echo "FAIL: độ dài không gấp đôi video thử nào (quay chậm 0,5x không áp)"
  fail=1
else
  echo "nguồn: $(basename "$src")"
fi
fps=$(awk -v f="$frames" -v d="$dur" 'BEGIN{printf "%.1f", (d > 0 ? f / d : 0)}')
if awk -v a="$fps" 'BEGIN{exit !(a >= 25)}'; then
  echo "PASS: quay chậm mượt, ${fps} khung/giây"
else
  echo "FAIL: quay chậm chỉ ${fps} khung/giây (chưa hoà khung)"
  fail=1
fi
yavg() {
  # Trung bình độ sáng Y của một góc (x, y là 0 hoặc 1) qua mọi khung, ảnh thu về cỡ video xuất (cắt giữa như cover).
  ffmpeg -loglevel error -i "$1" -vf "scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},crop=iw/2:ih/2:iw/2*$2:ih/2*$3,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-" -f null - 2>/dev/null |
    grep -oE "YAVG=[0-9.]+" | cut -d= -f2 | awk '{s+=$1; n++} END{printf "%.2f", (n ? s / n : 0)}'
}
if [ -n "$src" ]; then
  otr=$(yavg "$out" 1 0)
  obl=$(yavg "$out" 0 1)
  str=$(yavg "$src" 1 0)
  sbl=$(yavg "$src" 0 1)
  diff=$(awk -v a="$otr" -v b="$str" -v c="$obl" -v d="$sbl" 'BEGIN{printf "%.2f", (a - b) - (c - d)}')
  echo "độ sáng góc trên phải: xuất ${otr}, nguồn ${str}; góc dưới trái: xuất ${obl}, nguồn ${sbl}; chênh ${diff}"
  if awk -v a="$diff" 'BEGIN{exit !(a > 6)}'; then
    echo "PASS: thấy tia nắng ở góc trên phải"
  else
    echo "FAIL: không thấy hiệu ứng Nắng chiếu"
    fail=1
  fi
fi
exit "$fail"
