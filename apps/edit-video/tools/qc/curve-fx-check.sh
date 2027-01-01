#!/bin/bash
# Kiểm video xuất của e2e 19: đường cong tốc độ (B9) và hiệu ứng giọng (E6).
# Dùng: curve-fx-check.sh <video xuất>
# Nguồn là clip-portrait (8 giây, sine 440 Hz). e2e 19 tách tiếng, đặt giọng "Sóc chuột" (Sonic, cao độ x1,6 = 704 Hz)
# cho rãnh tách, rồi đặt đường cong "Đạn bay" (phần lớn 2,5x) cho đoạn video.
# Đạt khi: video ngắn hơn hẳn 8 giây (dưới 6,5 giây) và tiếng quanh 704 Hz to hơn tiếng quanh 440 Hz ít nhất 10 dB.
set -u
out="$1"
[ -f "$out" ] || { echo "FAIL: không có video xuất"; exit 1; }
dur=$(ffprobe -v error -select_streams v:0 -show_entries stream=duration -of csv=p=0 "$out" | head -1)
[ -n "$dur" ] && [ "$dur" != "N/A" ] || dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$out")
echo "độ dài video xuất: ${dur:-?} giây (nguồn 8 giây)"
band() {
  ffmpeg -loglevel info -t 3 -i "$1" -af "bandpass=f=$2:width_type=h:w=40,volumedetect" -f null - 2>&1 |
    grep -o 'mean_volume: [-0-9.]*' | awk '{print $2}'
}
l440=$(band "$out" 440)
l704=$(band "$out" 704)
echo "mức tiếng (dB): 440 Hz ${l440:-?}, 704 Hz ${l704:-?}"
ok=1
if ! awk -v d="${dur:-99}" 'BEGIN{exit !(d > 0.5 && d < 6.5)}'; then
  echo "FAIL: đường cong tốc độ không làm video ngắn lại"
  ok=0
fi
if [ -z "$l440" ] || [ -z "$l704" ] || ! awk -v a="$l440" -v b="$l704" 'BEGIN{exit !(b > -45 && b > a + 10)}'; then
  echo "FAIL: không thấy giọng Sóc chuột (704 Hz) trong video xuất"
  ok=0
fi
[ "$ok" = 1 ] || exit 1
echo "PASS: đường cong tốc độ và hiệu ứng giọng có trong video xuất"
