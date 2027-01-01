#!/bin/bash
# Kiểm video xuất của e2e 19: đường cong tốc độ (B9) và hiệu ứng giọng (E6).
# Dùng: curve-fx-check.sh <video xuất>
# e2e 19 chọn video thử đầu tiên trong bộ chọn: clip-landscape (5 giây, sine 660 Hz) hoặc clip-portrait (8 giây,
# 440 Hz). Nó tách tiếng, đặt giọng "Sóc chuột" (Sonic, cao độ x1,6) cho rãnh tách, rồi đặt đường cong "Đạn bay"
# (phần lớn 2,5x) cho đoạn video.
# Đạt khi, với một trong hai nguồn: video ngắn dưới 80% nguồn, và tiếng ở tần số x1,6 to hơn tần số gốc ít nhất 10 dB.
# Video chưa đổi (lượt 25e3b77, detach.mp4: 5 giây, 660 Hz) thì không đạt.
set -u
out="$1"
[ -f "$out" ] || { echo "FAIL: không có video xuất"; exit 1; }
dur=$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 "$out" | head -1)
[ -n "$dur" ] && [ "$dur" != "N/A" ] || dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out")
band() {
  ffmpeg -loglevel info -t 2 -i "$1" -af "bandpass=f=$2:width_type=h:w=20,bandpass=f=$2:width_type=h:w=20,volumedetect" -f null - 2>&1 |
    grep -o 'mean_volume: [-0-9.]*' | awk '{print $2}'
}
l440=$(band "$out" 440)
l660=$(band "$out" 660)
l704=$(band "$out" 704)
l1056=$(band "$out" 1056)
echo "độ dài video xuất: ${dur:-?} giây"
echo "mức tiếng (dB): 440 ${l440:-?}, 704 ${l704:-?} | 660 ${l660:-?}, 1056 ${l1056:-?}"
# pass <độ dài nguồn> <mức gốc> <mức x1,6>
pass() {
  awk -v d="${dur:-99}" -v s="$1" -v a="${2:--99}" -v b="${3:--99}" 'BEGIN{exit !(d > 0.5 && d < 0.8 * s && b > -45 && b > a + 10)}'
}
if pass 5 "$l660" "$l1056" || { pass 8 "$l440" "$l704" && pass 8 "$l660" "$l704"; }; then
  echo "PASS: đường cong tốc độ và hiệu ứng giọng có trong video xuất"
else
  echo "FAIL: video xuất chưa ngắn lại theo đường cong tốc độ, hoặc không có giọng Sóc chuột"
  exit 1
fi
