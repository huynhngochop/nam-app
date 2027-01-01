#!/bin/bash
# Kiểm tiếng của video xuất sau khi tách tiếng (B10, e2e 16).
# Dùng: detach-check.sh <video xuất>
# Video thử của e2e có tiếng sine 440 Hz (clip-portrait) hoặc 660 Hz (clip-landscape). Sau khi tách tiếng, đoạn video
# tắt tiếng và tiếng gốc nằm ở rãnh âm riêng; video xuất phải còn tiếng gốc đó (rãnh tách được trộn vào khi xuất).
# Đạt khi: có luồng âm thanh, và một trong hai tần số nổi rõ trên nền (lọc dải hẹp quanh tần số đó to hơn hẳn lọc
# dải hẹp ở tần số không có trong nguồn). Tiếng "Vút nhanh" của hiệu ứng âm thanh là tiếng ồn dải rộng, không đủ để đạt.
set -u
out="$1"
[ -f "$out" ] || { echo "FAIL: không có video xuất"; exit 1; }
if ! ffprobe -v error -select_streams a -show_entries stream=codec_name -of csv=p=0 "$out" | grep -q .; then
  echo "FAIL: video xuất không có luồng âm thanh"
  exit 1
fi
# Mức RMS (dB) sau bộ lọc dải hẹp quanh tần số $2, trong 4 giây đầu.
band() {
  ffmpeg -loglevel info -t 4 -i "$1" -af "bandpass=f=$2:width_type=h:w=30,volumedetect" -f null - 2>&1 |
    grep -o 'mean_volume: [-0-9.]*' | awk '{print $2}'
}
l440=$(band "$out" 440)
l660=$(band "$out" 660)
l1500=$(band "$out" 1500)
echo "mức tiếng (dB): 440 Hz ${l440:-?}, 660 Hz ${l660:-?}, nền 1500 Hz ${l1500:-?}"
[ -n "$l440" ] && [ -n "$l660" ] && [ -n "$l1500" ] || { echo "FAIL: không đo được tiếng"; exit 1; }
# Tần số gốc phải to hơn nền ít nhất 15 dB và không quá nhỏ (> -45 dB).
if awk -v a="$l440" -v b="$l660" -v n="$l1500" 'BEGIN{m=(a>b)?a:b; exit !(m > -45 && m > n + 15)}'; then
  echo "PASS: video xuất còn tiếng gốc sau khi tách tiếng"
else
  echo "FAIL: không thấy tiếng gốc (440/660 Hz) trong video xuất"
  exit 1
fi
