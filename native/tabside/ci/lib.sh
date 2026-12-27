# Hàm dùng chung cho các bài thử trên máy ảo. Nạp bằng: . lib.sh

PKG=vn.namapp.tabside.preview
MAIN=$PKG/vn.namapp.tabside.MainActivity
SVC=$PKG/vn.namapp.tabside.CloserService
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
fails=0

ok() { echo "ĐẠT   $*" | tee -a "$OUT/result.txt"; }
bad() {
  echo "HỎNG  $*" | tee -a "$OUT/result.txt"
  echo "::error title=Tabside::$*"
  fails=$((fails + 1))
}
note() { echo "      $*" | tee -a "$OUT/result.txt"; }
shot() { adb exec-out screencap -p >"$OUT/$1.png"; }

# Đợi tới khi lệnh đúng, tối đa <giây>.
until_ok() {
  local end=$((SECONDS + $1))
  shift
  while ((SECONDS < end)); do
    "$@" && return 0
    sleep 0.5
  done
  return 1
}
# expect <giây> <mô tả> <lệnh…>
expect() {
  local t=$1 what=$2
  shift 2
  if until_ok "$t" "$@"; then ok "$what"; else bad "$what"; fi
}
not() { ! "$@"; }

closer_bound() { adb shell dumpsys accessibility | tr -d '\r' | grep -A3 'Bound services' | grep -q 'Tabside'; }
has_window() { adb shell dumpsys window windows | grep -q "$1"; }
focused() { adb shell dumpsys window | grep mCurrentFocus | grep -q "$1"; }
# Mũi tên có đang nằm trên màn hình không (có cửa sổ và không bị hệ thống che).
arrow_shown() { has_window 'Tabside arrow'; }
# Dòng gốc của từng tác vụ, dạng "* Recent #0: Task{... A=10123:com.example ...}".
tasks() { adb shell dumpsys activity recents | tr -d '\r' | grep 'Recent #'; }
in_recents() { tasks | grep -Eq "[:=]$1[ }/:]"; }
# Hệ thống vừa nhận lệnh mở app này (tên tác vụ của vài app khác tên gói nên không dò theo tác vụ).
started() { adb logcat -d -s ActivityTaskManager:I | tail -25 | grep START | grep -q "cmp=$1/"; }

# uiautomator tạm ngắt mọi dịch vụ Trợ năng. Cần đóng app ngay sau đó thì gọi "dump cho" để đợi Tabside nối lại.
dump() {
  for _ in 1 2 3 4; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1 && break
    sleep 1
  done
  if [ "${1:-}" = cho ]; then
    until_ok 15 closer_bound || bad "Trợ năng không nối lại sau khi đọc màn hình"
    sleep 1
  fi
}
center() { awk '{print int(($1+$3)/2), int(($2+$4)/2)}'; }
tap_node() {
  local at
  at=$(python3 "$HERE/ui.py" node "$OUT/ui.xml" "$@" | center)
  [ -n "$at" ] || return 1
  # shellcheck disable=SC2086
  adb shell input tap $at
}
on_screen() { python3 "$HERE/ui.py" node "$OUT/ui.xml" "$@" >/dev/null; }
# Kéo trên dòng có tên <1>: đi ngang <2> px trong <3> ms. Đi 0 px là giữ lâu.
drag_row() {
  local box x1 y1 y2 y
  box=$(python3 "$HERE/ui.py" node "$OUT/ui.xml" text "$1")
  [ -n "$box" ] || return 1
  read -r x1 y1 _ y2 <<<"$box"
  y=$(((y1 + y2) / 2))
  adb shell input swipe $((x1 + 20)) $y $((x1 + 20 + $2)) $y "$3"
}
tap_arrow() {
  local at
  adb shell dumpsys window windows | tr -d '\r' >"$OUT/windows.txt"
  at=$(python3 "$HERE/ui.py" window "$OUT/windows.txt" "Tabside arrow" | center)
  [ -n "$at" ] || return 1
  # shellcheck disable=SC2086
  adb shell input tap $at
}
open_app() {
  adb shell monkey -p "$1" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep "${2:-4}"
}
open_page() {
  # "am start -W" có thể đợi mãi nếu app trước đang mở dở, nên có giới hạn và kiểm lại bằng cửa sổ đang hiện.
  timeout 25 adb shell am start -W -n $MAIN --es page "$1" >/dev/null || note "am start -W quá 25 giây ($1)"
  until_ok 15 focused MainActivity || { bad "Trang $1 không hiện"; shot "loi-trang-$1"; }
  sleep 2
}
open_sidebar() {
  until_ok 10 arrow_shown || { bad "Không thấy mũi tên ($1)"; return 1; }
  sleep 1
  tap_arrow
  until_ok 8 focused SidebarActivity || { bad "Chạm mũi tên không mở sidebar ($1)"; shot "loi-$1"; return 1; }
  sleep 1.5
}
done_count() { adb logcat -d -s Tabside:I | grep -c ': XONG '; }
done_more_than() { [ "$(done_count)" -gt "$1" ]; }
# Đợi lượt đóng xong và sidebar hiện lại.
wait_done() {
  until_ok 60 done_more_than "$1" || bad "Không có kết quả sau khi $2"
  expect 10 "Quay lại sidebar sau khi $2" focused SidebarActivity
  sleep 1
}
count_left() {
  left=0
  for p in "${apps[@]}"; do
    if [ "$p" != "${1:-}" ] && in_recents "$p"; then
      left=$((left + 1))
      note "còn: $p"
    fi
  done
}
finish_report() {
  tasks >"$OUT/tasks-sau.txt"
  adb shell dumpsys meminfo $PKG | tr -d '\r' >"$OUT/meminfo.txt"
  adb logcat -d -s Tabside:I >>"$OUT/tabside.log"
  adb logcat -d -b main,system,crash >"$OUT/logcat-full.txt"
  grep -aE "AndroidRuntime|ActivityTaskManager|ActivityManager|InputDispatcher|abside| Ads " "$OUT/logcat-full.txt" >>"$OUT/errors.log"
  rm -f "$OUT/logcat-full.txt" "$OUT/windows.txt"
  grep -Eq "Process: $PKG|ANR in $PKG" "$OUT/errors.log" && bad "Tabside bị dừng đột ngột hoặc bị treo (xem errors.log)"
  grep -aE ': (ĐÓNG|CHƯA|XONG|Gần đây|LỖI|Không thấy|Quảng cáo)' "$OUT/tabside.log" | cut -d: -f4- | tee -a "$OUT/result.txt"
  note "Số bước hỏng: $fails"
}
