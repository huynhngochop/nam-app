#!/bin/bash
# Kiểm pixel video đảo ngược. Dùng: reverse-check.sh <video xuất> <thư mục media nguồn>
# Đạt khi: độ dài khớp một video nguồn (±0,7 s), có tiếng, khung đầu giống khung cuối nguồn hơn khung đầu nguồn,
# và khung cuối giống khung đầu nguồn hơn khung cuối nguồn (PSNR hơn ít nhất 3 dB).
set -u
out="$1"
media="$2"
work=$(mktemp -d)
dur() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1" | cut -d. -f1-2; }
# file t png: khung 360x640 phủ kín (cùng cách "cover" của app)
frame() {
  ffmpeg -loglevel error -y -ss "$2" -i "$1" -frames:v 1 \
    -vf "scale=360:640:force_original_aspect_ratio=increase,crop=360:640" "$3"
}
psnr() { ffmpeg -loglevel info -i "$1" -i "$2" -lavfi psnr -f null - 2>&1 | grep -o 'average:[0-9.a-z]*' | cut -d: -f2; }
# gt a b margin: a > b + margin (inf coi là 999)
gt() { awk -v a="${1/inf/999}" -v b="${2/inf/999}" -v m="$3" 'BEGIN{exit !(a > b + m)}'; }

od=$(dur "$out")
echo "video xuất: dài ${od}s"
src=""
sd=""
for f in "$media"/clip-portrait.mp4 "$media"/clip-landscape.mp4; do
  d=$(dur "$f")
  if awk -v a="$od" -v b="$d" 'BEGIN{x=a-b; if(x<0)x=-x; exit !(x<=0.7)}'; then
    src="$f"
    sd="$d"
    break
  fi
done
[ -n "$src" ] || { echo "FAIL: độ dài $od s không khớp video nguồn nào"; exit 1; }
echo "nguồn khớp: $src (${sd}s)"

ffprobe -v error -select_streams a -show_entries stream=codec_name -of csv=p=0 "$out" | grep -q . ||
  { echo "FAIL: video xuất không có tiếng"; exit 1; }

last=$(awk -v d="$sd" 'BEGIN{printf "%.2f", d-0.15}')
olast=$(awk -v d="$od" 'BEGIN{printf "%.2f", d-0.15}')
frame "$out" 0.10 "$work/o0.png"
frame "$out" "$olast" "$work/o1.png"
frame "$src" 0.10 "$work/s0.png"
frame "$src" "$last" "$work/s1.png"

a=$(psnr "$work/o0.png" "$work/s1.png")
b=$(psnr "$work/o0.png" "$work/s0.png")
c=$(psnr "$work/o1.png" "$work/s0.png")
d=$(psnr "$work/o1.png" "$work/s1.png")
echo "PSNR khung đầu xuất ~ khung cuối nguồn: $a dB; ~ khung đầu nguồn: $b dB"
echo "PSNR khung cuối xuất ~ khung đầu nguồn: $c dB; ~ khung cuối nguồn: $d dB"
ok=0
gt "$a" "$b" 3 || { echo "FAIL: khung đầu xuất không giống khung cuối nguồn"; ok=1; }
gt "$c" "$d" 3 || { echo "FAIL: khung cuối xuất không giống khung đầu nguồn"; ok=1; }
[ $ok -eq 0 ] && echo "PASS: video đã đảo ngược"
exit $ok
