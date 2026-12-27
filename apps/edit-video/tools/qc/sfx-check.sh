#!/bin/bash
# Kiểm bộ hiệu ứng âm thanh (tools/sfx-gen.py): mỗi file đọc được, mono, có tiếng (không im lặng), đỉnh không vỡ.
# Dùng: sfx-check.sh <thư mục assets/sfx>
set -u
dir="$1"
fail=0
n=0
for f in "$dir"/*.m4a; do
  n=$((n + 1))
  ch=$(ffprobe -v error -select_streams a:0 -show_entries stream=channels -of csv=p=0 "$f")
  stats=$(ffmpeg -hide_banner -nostats -i "$f" -af volumedetect -f null - 2>&1)
  max=$(echo "$stats" | grep -o 'max_volume: [-0-9.]*' | awk '{print $2}')
  mean=$(echo "$stats" | grep -o 'mean_volume: [-0-9.]*' | awk '{print $2}')
  ok=1
  [ "$ch" = "1" ] || ok=0
  awk -v m="$max" 'BEGIN{exit !(m <= -0.5 && m >= -9)}' || ok=0
  awk -v m="$mean" 'BEGIN{exit !(m >= -45)}' || ok=0
  if [ $ok -eq 0 ]; then
    echo "FAIL $(basename "$f"): kênh=$ch đỉnh=${max}dB trung bình=${mean}dB"
    fail=1
  fi
done
echo "đã kiểm $n file"
[ $fail -eq 0 ] && echo "PASS: mọi hiệu ứng có tiếng, mono, không vỡ"
exit $fail
