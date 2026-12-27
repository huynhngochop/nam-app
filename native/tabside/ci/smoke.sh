#!/usr/bin/env bash
# Chạy thử Tabside trên máy ảo như người dùng thật: bật mũi tên, mở sidebar, đóng app bằng X, bằng kéo, rồi đóng tất cả.
# Kết quả đóng được đối chiếu với danh sách tác vụ của hệ thống, không chỉ tin lời app.
# Cách dùng: smoke.sh <apk> <thư mục kết quả>
set -uo pipefail

APK=$1
OUT=$2
PKG=vn.namapp.tabside.preview
SVC=$PKG/vn.namapp.tabside.CloserService
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$OUT"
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

closer_bound() { adb shell dumpsys accessibility | tr -d '\r' | grep -A3 'Bound services' | grep -q 'Tabside'; }
has_window() { adb shell dumpsys window windows | grep -q "$1"; }
focused() { adb shell dumpsys window | grep mCurrentFocus | grep -q "$1"; }
# Dòng gốc của từng tác vụ, dạng "* Recent #0: Task{... A=10123:com.example ...}".
tasks() { adb shell dumpsys activity recents | tr -d '\r' | grep 'Recent #'; }
in_recents() { tasks | grep -Eq "[:=]$1[ }/:]"; }
gone() { ! in_recents "$1"; }

# uiautomator tạm ngắt mọi dịch vụ Trợ năng, nên phải đợi Tabside nối lại rồi mới bấm.
dump() {
  for _ in 1 2 3 4; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1 && break
    sleep 1
  done
  [ "${1:-}" = khong-doi ] && return
  until_ok 15 closer_bound || bad "Trợ năng không nối lại sau khi đọc màn hình"
  sleep 1
}
center() { awk '{print int(($1+$3)/2), int(($2+$4)/2)}'; }
tap_node() {
  local at
  at=$(python3 "$HERE/ui.py" node "$OUT/ui.xml" "$@" | center)
  [ -n "$at" ] || return 1
  # shellcheck disable=SC2086
  adb shell input tap $at
}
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
  sleep 4
}
open_sidebar() {
  until_ok 10 has_window "Tabside arrow" || { bad "Không thấy mũi tên ($1)"; return 1; }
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
  if until_ok 10 focused SidebarActivity; then ok "Quay lại sidebar sau khi $2"; else bad "Không quay lại sidebar sau khi $2"; fi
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

# --- Chuẩn bị --------------------------------------------------------------------------------------------------
adb wait-for-device
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
# Máy ảo CI chậm, màn hình chính hay bị báo treo. Ẩn hộp thoại đó; Tabside dừng đột ngột vẫn được kiểm qua logcat ở cuối.
adb shell settings put global hide_error_dialogs 1
adb logcat -G 16M
adb logcat -c
adb install -r "$APK" || { bad "Không cài được APK"; exit 1; }
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
adb shell appops set $PKG GET_USAGE_STATS allow
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell settings put secure enabled_accessibility_services $SVC
adb shell settings put secure accessibility_enabled 1
if until_ok 20 closer_bound; then ok "Trợ năng đã nối"; else bad "Trợ năng không nối"; fi

# Từ Android 12, app Cài đặt tự ẩn mọi cửa sổ nổi nên không dùng nó làm app đứng trước.
last=com.google.android.deskclock
apps=()
for p in com.android.settings com.google.android.contacts com.google.android.apps.messaging com.google.android.apps.photos \
  com.android.chrome com.google.android.apps.maps $last; do
  adb shell pm path "$p" >/dev/null 2>&1 || continue
  open_app "$p"
  if in_recents "$p"; then apps+=("$p"); else note "$p không vào Gần đây, bỏ qua"; fi
done
note "App dùng để thử: ${apps[*]}"
tasks >"$OUT/tasks-truoc.txt"

# --- Bật mũi tên -----------------------------------------------------------------------------------------------
adb shell am start -W -n $PKG/vn.namapp.tabside.MainActivity | tee "$OUT/start.txt"
sleep 2
shot 01-cai-dat
dump
tap_node id enabled || bad "Không thấy công tắc mũi tên"
if until_ok 10 has_window "Tabside arrow"; then ok "Mũi tên hiện ở mép"; else bad "Mũi tên không hiện"; fi
sleep 1
shot 01b-da-bat
open_app $last
shot 02-mui-ten

# --- Đóng một app bằng X ----------------------------------------------------------------------------------------
if open_sidebar x; then
  shot 03-sidebar
  dump
  cp "$OUT/ui.xml" "$OUT/sidebar.xml"
  n=$(grep -o 'resource-id="[^"]*:id/close"' "$OUT/ui.xml" | wc -l)
  if [ "$n" -ge ${#apps[@]} ]; then ok "Sidebar liệt kê $n app"; else bad "Sidebar có $n app, cần ít nhất ${#apps[@]}"; fi
  before=$(done_count)
  in_recents com.google.android.apps.messaging || bad "Messages không còn trong Gần đây trước khi thử X"
  if tap_node desc "Close Messages"; then
    wait_done "$before" "bấm X"
    if until_ok 5 gone com.google.android.apps.messaging; then ok "X đóng Messages thật"; else bad "Bấm X mà Messages vẫn còn trong Gần đây"; fi
    shot 04-sau-khi-bam-x
  else
    bad "Không thấy nút X của Messages"
  fi
fi

# --- Đóng một app bằng kéo qua phải -----------------------------------------------------------------------------
focused SidebarActivity || open_sidebar keo
dump
before=$(done_count)
in_recents com.google.android.apps.maps || bad "Maps không còn trong Gần đây trước khi thử kéo"
if drag_row Maps 560 260; then
  wait_done "$before" "kéo"
  if until_ok 5 gone com.google.android.apps.maps; then ok "Kéo qua phải đóng Maps thật"; else bad "Kéo mà Maps vẫn còn trong Gần đây"; fi
  shot 05-sau-khi-keo
else
  bad "Không thấy Maps trong sidebar"
fi

# --- Giữ lại một app rồi đóng tất cả: phải đóng lần lượt ----------------------------------------------------------
focused SidebarActivity || open_sidebar giu
dump
if drag_row Photos 0 900; then
  sleep 1
  shot 06-giu-lai
  dump
  before=$(done_count)
  tap_node id close_all || bad "Không thấy nút Đóng tất cả"
  wait_done "$before" "đóng tất cả, chừa một app"
  if in_recents com.google.android.apps.photos; then ok "App giữ lại vẫn còn"; else bad "App giữ lại đã bị đóng"; fi
  count_left com.google.android.apps.photos
  if [ $left = 0 ]; then ok "Các app khác đều đóng"; else bad "Còn $left app chưa đóng"; fi
  shot 07-sau-khi-dong-het
  dump
  drag_row Photos 0 900 || bad "App giữ lại không còn trong sidebar"
else
  bad "Không thấy Photos trong sidebar"
fi

# --- Đóng tất cả bằng nút của máy --------------------------------------------------------------------------------
adb shell input keyevent KEYCODE_HOME
sleep 1
for p in "${apps[@]}"; do open_app "$p"; done
if open_sidebar tat-ca; then
  shot 08-truoc-dong-tat-ca
  dump
  before=$(done_count)
  tap_node id close_all || bad "Không thấy nút Đóng tất cả"
  wait_done "$before" "đóng tất cả"
  count_left
  if [ $left = 0 ]; then ok "Đóng tất cả ${#apps[@]} app"; else bad "Còn $left app sau khi đóng tất cả"; fi
  shot 09-trong
fi

# --- Tắt Trợ năng: chỉ ẩn khỏi danh sách ---------------------------------------------------------------------------
adb shell settings put secure enabled_accessibility_services '""'
sleep 1
adb shell input keyevent KEYCODE_HOME
open_app $last
if open_sidebar an; then
  dump khong-doi
  tap_node desc "Close Clock" || bad "Không thấy nút X của Clock"
  sleep 2
  shot 10-khong-tro-nang
  if in_recents $last; then ok "Không có Trợ năng: chỉ ẩn, không đóng"; else bad "Không có Trợ năng mà app lại bị đóng"; fi
fi

# --- Kết quả ----------------------------------------------------------------------------------------------------
tasks >"$OUT/tasks-sau.txt"
adb shell dumpsys meminfo $PKG | tr -d '\r' >"$OUT/meminfo.txt"
adb logcat -d -s Tabside:I >"$OUT/tabside.log"
adb logcat -d -b main,system,crash >"$OUT/logcat-full.txt"
grep -aE "AndroidRuntime|ActivityTaskManager|ActivityManager|InputDispatcher|abside" "$OUT/logcat-full.txt" >"$OUT/errors.log"
rm -f "$OUT/logcat-full.txt" "$OUT/windows.txt"
grep -Eq "Process: $PKG|ANR in $PKG" "$OUT/errors.log" && bad "Tabside bị dừng đột ngột hoặc bị treo (xem errors.log)"
grep -aE ': (ĐÓNG|CHƯA|XONG|Gần đây|LỖI|Không thấy)' "$OUT/tabside.log" | cut -d: -f4- | tee -a "$OUT/result.txt"
note "Số bước hỏng: $fails"
exit $((fails > 0))
