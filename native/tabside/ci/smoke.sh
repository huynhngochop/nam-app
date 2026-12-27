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
  local i
  for i in 1 2 3 4; do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1 && break
    sleep 1
  done
  until_ok 15 closer_bound || bad "Trợ năng không nối lại sau khi đọc màn hình"
  sleep 0.7
}
center() { awk '{print int(($1+$3)/2), int(($2+$4)/2)}'; }
tap_node() {
  local at
  at=$(python3 "$HERE/ui.py" node "$OUT/ui.xml" "$@" | center)
  [ -n "$at" ] || return 1
  # shellcheck disable=SC2086
  adb shell input tap $at
}
tap_arrow() {
  adb shell dumpsys window windows | tr -d '\r' >"$OUT/windows.txt"
  local at
  at=$(python3 "$HERE/ui.py" window "$OUT/windows.txt" "Tabside arrow" | center)
  [ -n "$at" ] || return 1
  # shellcheck disable=SC2086
  adb shell input tap $at
}
open_app() {
  adb shell monkey -p "$1" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 2.5
}
open_sidebar() {
  until_ok 10 has_window "Tabside arrow" || { bad "Không thấy mũi tên ($1)"; return 1; }
  tap_arrow
  until_ok 8 focused SidebarActivity || { bad "Chạm mũi tên không mở sidebar ($1)"; shot "loi-$1"; return 1; }
  sleep 1.2
}
closed_lines() { adb logcat -d -s Tabside:I | grep -c "$1"; }
reported() { [ "$(adb logcat -d -s Tabside:I | grep -Ec ': (ĐÓNG|CHƯA) ')" -ge "$1" ]; }
back_in_sidebar() {
  if until_ok 10 focused SidebarActivity; then ok "Quay lại sidebar sau khi $1"; else bad "Không quay lại sidebar sau khi $1"; fi
  sleep 1
}

# --- Chuẩn bị --------------------------------------------------------------------------------------------------
adb wait-for-device
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb logcat -G 16M
adb logcat -c
adb install -r "$APK" || { bad "Không cài được APK"; exit 1; }
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
adb shell appops set $PKG GET_USAGE_STATS allow
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell settings put secure enabled_accessibility_services $SVC
adb shell settings put secure accessibility_enabled 1
until_ok 20 closer_bound && ok "Trợ năng đã nối" || bad "Trợ năng không nối"

apps=()
for p in com.google.android.contacts com.google.android.calendar com.google.android.apps.messaging com.google.android.apps.maps \
  com.google.android.apps.photos com.google.android.deskclock com.android.chrome com.android.settings; do
  adb shell pm path "$p" >/dev/null 2>&1 && apps+=("$p")
done
echo "App dùng để thử: ${apps[*]}" | tee -a "$OUT/result.txt"
for p in "${apps[@]}"; do open_app "$p"; done
tasks >"$OUT/tasks-truoc.txt"

# --- Bật mũi tên -----------------------------------------------------------------------------------------------
adb shell am start -W -n $PKG/vn.namapp.tabside.MainActivity | tee "$OUT/start.txt"
sleep 2
shot 01-cai-dat
dump
tap_node id enabled || bad "Không thấy công tắc mũi tên"
until_ok 10 has_window "Tabside arrow" && ok "Mũi tên hiện ở mép" || bad "Mũi tên không hiện"

last=com.android.settings
open_app $last
shot 02-mui-ten

# --- Đóng một app bằng X ----------------------------------------------------------------------------------------
open_sidebar x && {
  shot 03-sidebar
  dump
  cp "$OUT/ui.xml" "$OUT/sidebar.xml"
  n=$(grep -o 'resource-id="[^"]*:id/close"' "$OUT/ui.xml" | wc -l)
  [ "$n" -ge 3 ] && ok "Sidebar liệt kê $n app" || bad "Sidebar chỉ có $n app"
  victim=com.android.chrome
  tap_node desc "Close Chrome" || { bad "Không thấy nút X của Chrome"; victim=; }
  if [ -n "$victim" ]; then
    until_ok 30 reported 1 || bad "Không có kết quả sau khi bấm X"
    if until_ok 5 gone $victim; then ok "X đóng Chrome thật"; else bad "Bấm X mà Chrome vẫn còn trong Gần đây"; fi
    back_in_sidebar "bấm X"
    shot 04-sau-khi-bam-x
  fi
}

# --- Đóng một app bằng kéo qua phải -----------------------------------------------------------------------------
focused SidebarActivity || open_sidebar keo
dump
box=$(python3 "$HERE/ui.py" node "$OUT/ui.xml" text "Contacts")
if [ -n "$box" ]; then
  before=$(closed_lines ': ĐÓNG\|: CHƯA')
  read -r x1 y1 _ y2 <<<"$box"
  y=$(((y1 + y2) / 2))
  adb shell input swipe $((x1 + 20)) $y $((x1 + 560)) $y 260
  until_ok 30 reported $((before + 1)) || bad "Không có kết quả sau khi kéo"
  if until_ok 5 gone com.google.android.contacts; then ok "Kéo qua phải đóng Contacts thật"; else bad "Kéo mà Contacts vẫn còn"; fi
  back_in_sidebar "kéo"
  shot 05-sau-khi-keo
else
  bad "Không thấy Contacts trong sidebar"
fi

# --- Giữ lại một app rồi đóng tất cả: phải đóng lần lượt ----------------------------------------------------------
focused SidebarActivity || open_sidebar giu
dump
box=$(python3 "$HERE/ui.py" node "$OUT/ui.xml" text "Settings")
if [ -n "$box" ]; then
  read -r x1 y1 _ y2 <<<"$box"
  y=$(((y1 + y2) / 2))
  adb shell input swipe $((x1 + 10)) $y $((x1 + 10)) $y 900
  sleep 1
  shot 06-giu-lai
  dump
  tap_node id close_all || bad "Không thấy nút Đóng tất cả"
  until_ok 60 focused 'SidebarActivity' && sleep 12
  until_ok 60 focused SidebarActivity || bad "Không quay lại sidebar sau khi đóng tất cả (có giữ lại)"
  in_recents $last && ok "App giữ lại vẫn còn" || bad "App giữ lại đã bị đóng"
  left=0
  for p in "${apps[@]}"; do [ "$p" != $last ] && in_recents "$p" && { left=$((left + 1)); echo "  còn: $p" | tee -a "$OUT/result.txt"; }; done
  [ $left = 0 ] && ok "Đóng tất cả, chừa app giữ lại" || bad "Còn $left app chưa đóng"
  shot 07-sau-khi-dong-het
  dump
  box=$(python3 "$HERE/ui.py" node "$OUT/ui.xml" text "Settings")
  if [ -n "$box" ]; then
    read -r x1 y1 _ y2 <<<"$box"
    y=$(((y1 + y2) / 2))
    adb shell input swipe $((x1 + 10)) $y $((x1 + 10)) $y 900
  fi
else
  bad "Không thấy Settings trong sidebar"
fi

# --- Đóng tất cả bằng nút của máy --------------------------------------------------------------------------------
adb shell input keyevent KEYCODE_HOME
sleep 1
for p in "${apps[@]}"; do open_app "$p"; done
open_sidebar tat-ca && {
  shot 08-truoc-dong-tat-ca
  dump
  tap_node id close_all || bad "Không thấy nút Đóng tất cả"
  sleep 12
  until_ok 60 focused SidebarActivity || bad "Không quay lại sidebar sau khi đóng tất cả"
  left=0
  for p in "${apps[@]}"; do in_recents "$p" && { left=$((left + 1)); echo "  còn: $p" | tee -a "$OUT/result.txt"; }; done
  [ $left = 0 ] && ok "Đóng tất cả ${#apps[@]} app" || bad "Còn $left app sau khi đóng tất cả"
  shot 09-trong
}

# --- Tắt Trợ năng: chỉ ẩn khỏi danh sách ---------------------------------------------------------------------------
adb shell settings put secure enabled_accessibility_services '""'
sleep 1
adb shell input keyevent KEYCODE_HOME
open_app $last
open_sidebar an && {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
  adb pull /sdcard/ui.xml "$OUT/ui.xml" >/dev/null 2>&1
  tap_node desc "Close Settings" || bad "Không thấy nút X của Settings"
  sleep 2
  shot 10-khong-tro-nang
  in_recents $last && ok "Không có Trợ năng: chỉ ẩn, không đóng" || bad "Không có Trợ năng mà app lại bị đóng"
}

# --- Kết quả ----------------------------------------------------------------------------------------------------
tasks >"$OUT/tasks-sau.txt"
adb shell dumpsys meminfo $PKG | tr -d '\r' >"$OUT/meminfo.txt"
adb logcat -d -s Tabside:I >"$OUT/tabside.log"
adb logcat -d -b main,system,crash >"$OUT/logcat.txt"
grep -aE "AndroidRuntime|ActivityTaskManager|ActivityManager|InputDispatcher|Tabside|tabside" "$OUT/logcat.txt" >"$OUT/errors.log"
grep -q "Process: $PKG" "$OUT/errors.log" && bad "Tabside bị dừng đột ngột (xem errors.log)"
grep -E ': (ĐÓNG|CHƯA|Gần đây|LỖI|Không thấy)' "$OUT/tabside.log" | cut -c1-200
grep -E 'TOTAL PSS|TOTAL:|TOTAL ' "$OUT/meminfo.txt" | head -1
echo "Số bước hỏng: $fails" | tee -a "$OUT/result.txt"
exit $((fails > 0))
