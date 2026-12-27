#!/usr/bin/env bash
# Chạy thử Tabside trên máy ảo như người dùng thật, từ lần mở đầu tiên tới lúc khởi động lại máy.
# Kết quả đóng app được đối chiếu với danh sách tác vụ của hệ thống, không chỉ tin lời app.
# Cách dùng: smoke.sh <apk> <thư mục kết quả>
set -uo pipefail

APK=$1
OUT=$2
mkdir -p "$OUT"
# shellcheck source=lib.sh
. "$(dirname "$0")/lib.sh"

# --- Chuẩn bị --------------------------------------------------------------------------------------------------
adb wait-for-device
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
# Máy ảo CI chậm, màn hình chính hay bị báo treo. Ẩn hộp thoại đó; Tabside dừng đột ngột vẫn được kiểm qua logcat ở cuối.
adb shell settings put global hide_error_dialogs 1
adb logcat -G 16M
adb logcat -c
api=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
adb install -r "$APK" || { bad "Không cài được APK"; exit 1; }
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null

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

# --- Lần mở đầu: dùng thử khi chưa có quyền nào -------------------------------------------------------------------
timeout 25 adb shell am start -W -n $MAIN | tee "$OUT/start.txt"
sleep 2
shot 01-dung-thu
dump
if tap_node desc "Open recent apps"; then
  sleep 1.5
  shot 02-dung-thu-mo
  dump
  drag_row Maps 260 220 || bad "Không thấy app mẫu Maps"
  sleep 1
  dump
  if on_screen text Maps; then bad "Kéo app mẫu mà vẫn còn"; else ok "Dùng thử: kéo là đóng"; fi
else
  bad "Không thấy mũi tên trong màn dùng thử"
fi
tap_node id next || bad "Không thấy nút sang bước cấp quyền"
sleep 1
shot 03-cap-quyen
dump
on_screen text "Allow showing over other apps" && ok "Màn cấp quyền dẫn tới quyền đầu tiên" || bad "Màn cấp quyền sai bước"
tap_node text "Accessibility" && sleep 1
shot 04-giai-thich-tro-nang
dump
on_screen text "Agree and open settings" && on_screen text "Not now" && ok "Có màn giải thích Trợ năng với hai lựa chọn" || bad "Thiếu màn giải thích Trợ năng"
tap_node text "Not now"
sleep 1

# Cấp quyền thay người dùng: các trang cài đặt của hệ thống không thuộc app.
adb shell appops set $PKG SYSTEM_ALERT_WINDOW allow
adb shell appops set $PKG GET_USAGE_STATS allow
adb shell settings put secure enabled_accessibility_services $SVC
adb shell settings put secure accessibility_enabled 1
expect 20 "Trợ năng đã nối" closer_bound
open_app $last
timeout 25 adb shell am start -W -n $MAIN >/dev/null
sleep 2
shot 05-du-quyen
dump
tap_node id next || bad "Không thấy nút bắt đầu dùng"
expect 10 "Mũi tên hiện ở mép sau khi bắt đầu dùng" arrow_shown
sleep 7
shot 06-trang-chinh

# --- Đóng một app bằng X ----------------------------------------------------------------------------------------
open_app $last
shot 07-mui-ten
if open_sidebar x; then
  sleep 4
  shot 08-sidebar
  dump cho
  cp "$OUT/ui.xml" "$OUT/sidebar.xml"
  n=$(grep -o 'resource-id="[^"]*:id/close"' "$OUT/ui.xml" | wc -l)
  if [ "$n" -ge ${#apps[@]} ]; then ok "Sidebar liệt kê $n app"; else bad "Sidebar có $n app, cần ít nhất ${#apps[@]}"; fi
  before=$(done_count)
  in_recents com.google.android.apps.messaging || bad "Messages không còn trong Gần đây trước khi thử X"
  if tap_node desc "Close Messages"; then
    wait_done "$before" "bấm X"
    expect 5 "X đóng Messages thật" not in_recents com.google.android.apps.messaging
    shot 09-sau-khi-bam-x
  else
    bad "Không thấy nút X của Messages"
  fi
fi

# --- Đóng một app bằng kéo qua phải -----------------------------------------------------------------------------
focused SidebarActivity || open_sidebar keo
dump cho
before=$(done_count)
in_recents com.google.android.apps.maps || bad "Maps không còn trong Gần đây trước khi thử kéo"
if drag_row Maps 560 260; then
  wait_done "$before" "kéo"
  expect 5 "Kéo qua phải đóng Maps thật" not in_recents com.google.android.apps.maps
else
  bad "Không thấy Maps trong sidebar"
fi

# --- Giữ lại một app từ menu giữ lâu, rồi đóng tất cả: phải đóng lần lượt --------------------------------------------
focused SidebarActivity || open_sidebar giu
dump
if drag_row Photos 0 900; then
  sleep 1
  shot 10-menu
  dump
  tap_node text "Keep when closing all" || bad "Menu giữ lâu không có mục giữ lại"
  sleep 1
  shot 11-giu-lai
  dump cho
  before=$(done_count)
  tap_node id close_all || bad "Không thấy nút Đóng tất cả"
  wait_done "$before" "đóng tất cả, chừa một app"
  if in_recents com.google.android.apps.photos; then ok "App giữ lại vẫn còn"; else bad "App giữ lại đã bị đóng"; fi
  count_left com.google.android.apps.photos
  if [ $left = 0 ]; then ok "Các app khác đều đóng"; else bad "Còn $left app chưa đóng"; fi
  shot 12-sau-khi-dong-het
  dump
  drag_row Photos 0 900 && sleep 1 && dump && tap_node text "Keep when closing all" || bad "Không bỏ được dấu giữ lại"
else
  bad "Không thấy Photos trong sidebar"
fi

# --- Đóng tất cả bằng nút của máy --------------------------------------------------------------------------------
adb shell input keyevent KEYCODE_HOME
sleep 1
for p in "${apps[@]}"; do open_app "$p"; done
if open_sidebar tat-ca; then
  dump cho
  before=$(done_count)
  tap_node id close_all || bad "Không thấy nút Đóng tất cả"
  wait_done "$before" "đóng tất cả"
  count_left
  if [ $left = 0 ]; then ok "Đóng tất cả ${#apps[@]} app"; else bad "Còn $left app sau khi đóng tất cả"; fi
  shot 13-trong
fi

# --- App ghim -------------------------------------------------------------------------------------------------------
open_page PINS
dump
for name in Calendar Chrome Clock Contacts; do tap_node text "$name" && sleep 0.6; done
sleep 1
shot 20-app-ghim
dump
on_screen text "4 apps pinned. Remove one to pin another." && ok "Ghim đủ 4 app" || bad "Không ghim đủ 4 app"
open_app com.google.android.apps.maps
if open_sidebar ghim; then
  sleep 4
  shot 21-sidebar-co-ghim
  dump
  y=$(python3 "$HERE/ui.py" node "$OUT/ui.xml" text Calendar)
  if [ -n "$y" ]; then
    tap_node text Calendar
    expect 10 "Chạm app ghim là mở" started com.google.android.calendar
    sleep 5
  else
    bad "Không thấy app ghim trong sidebar"
  fi
fi

# --- Ẩn mũi tên trong app ------------------------------------------------------------------------------------------
open_page MUTED
dump
tap_node text Clock || bad "Không thấy Clock trong trang ẩn mũi tên"
sleep 1
shot 22-an-mui-ten
open_app $last
expect 8 "Mũi tên tránh đi trong app đã chọn" not arrow_shown
open_app com.google.android.apps.maps
expect 8 "Mũi tên hiện lại ở app khác" arrow_shown
open_page MUTED
dump
tap_node text Clock

# --- Các trang còn lại ----------------------------------------------------------------------------------------------
open_page KEPT
shot 23-giu-lai
open_page ALIVE
shot 24-luon-chay
dump
on_screen text "The arrow is running" && ok "Trang giữ mũi tên báo đúng là đang chạy" || bad "Trang giữ mũi tên báo sai"
open_page ABOUT
shot 25-gioi-thieu
open_page LOOK
shot 26-giao-dien
dump
tap_node text Forest && sleep 1.5 && dump
tap_node text Dark && sleep 1.5 && dump
tap_node text Round && sleep 1.5
shot 27-giao-dien-toi
open_app com.google.android.apps.maps
shot 28-nut-tron
if open_sidebar toi; then
  sleep 4
  shot 29-sidebar-toi
fi

# --- Ngôn ngữ: chữ viết từ phải sang trái, và đóng app khi Tabside khác ngôn ngữ với máy ------------------------------
open_page LANGUAGE
shot 30-ngon-ngu
dump
tap_node text "العربية" || bad "Không thấy tiếng Ả Rập"
sleep 3
shot 31-ngon-ngu-a-rap
open_page HOME
sleep 3
shot 32-trang-chinh-a-rap
open_app $last
if open_sidebar a-rap; then
  sleep 3
  shot 33-sidebar-a-rap
  dump cho
  before=$(done_count)
  if tap_node id close; then
    wait_done "$before" "đóng app bằng tiếng Ả Rập"
    expect 5 "Đóng được app khi Tabside khác ngôn ngữ với máy" not in_recents $last
  else
    bad "Không thấy nút X trong sidebar tiếng Ả Rập"
  fi
fi
for tag in vi es pt-BR id hi fr de ja; do
  if [ "$api" -ge 33 ]; then
    adb shell cmd locale set-app-locales $PKG --locales $tag >/dev/null
    sleep 1
    open_page HOME
    shot "40-trang-chinh-$tag"
    timeout 25 adb shell am start -W -n $MAIN --es page PERMISSIONS >/dev/null
    open_app com.google.android.apps.maps 2
    open_sidebar "$tag" && shot "41-sidebar-$tag"
    adb shell input keyevent KEYCODE_BACK
  fi
done

# --- Cảnh cho Google Play, đủ 10 ngôn ngữ -----------------------------------------------------------------------------
if [ "$api" = 36 ]; then
  mkdir -p "$OUT/store"
  for tag in en vi es pt-BR id hi ar fr de ja; do
    adb shell cmd locale set-app-locales $PKG --locales $tag >/dev/null
    sleep 1
    for n in 1 2 3; do
      timeout 25 adb shell am start -W -n $MAIN --es page STORE --ei shot $n >/dev/null
      sleep 1.5
      shot "store/$tag-$n"
    done
  done
  open_page HOME
fi
[ "$api" -ge 33 ] && adb shell cmd locale set-app-locales $PKG --locales en >/dev/null

# --- Tắt Trợ năng: chỉ ẩn khỏi danh sách ---------------------------------------------------------------------------
adb shell settings put secure enabled_accessibility_services '""'
sleep 1
adb shell input keyevent KEYCODE_HOME
open_app $last
if open_sidebar an; then
  dump
  tap_node id close || bad "Không thấy nút X"
  sleep 2
  if in_recents $last; then ok "Không có Trợ năng: chỉ ẩn, không đóng"; else bad "Không có Trợ năng mà app lại bị đóng"; fi
fi
# Sidebar đóng đủ lâu thì banner quảng cáo phải được bỏ khỏi bộ nhớ.
adb shell input keyevent KEYCODE_HOME
sleep 85
# Dọn rác trước khi đo, để số còn lại là bộ nhớ thật sự bị giữ (máy ảo google_apis cho phép quyền root).
# Máy API 34 bỏ qua bước này vì còn phải khởi động lại: chạy adb root rồi reboot hay làm mất kết nối.
if [ "$api" != 34 ]; then
  timeout 30 adb root >/dev/null 2>&1
  sleep 3
  timeout 60 adb wait-for-device
  for _ in 1 2; do
    adb shell "kill -10 \$(pidof $PKG)"
    sleep 3
  done
fi
finish_report
webs=$(grep -o 'WebViews: *[0-9]*' "$OUT/meminfo.txt" | grep -o '[0-9]*$')
note "Bộ nhớ khi nghỉ: $(grep -m1 -oE 'TOTAL PSS: *[0-9]+|TOTAL +[0-9]+' "$OUT/meminfo.txt") KB, WebView: ${webs:-0}, Activity: $(grep -o 'Activities: *[0-9]*' "$OUT/meminfo.txt" | grep -o '[0-9]*$')"

# --- Khởi động lại máy: mũi tên phải tự hiện lại ---------------------------------------------------------------------
if [ "$api" = 34 ]; then
  # Hệ thống chỉ ghi quyền xuống đĩa theo đợt, phải ép ghi trước khi khởi động lại.
  adb shell appops write-settings
  sleep 3
  adb reboot
  sleep 5
  timeout 180 adb wait-for-device
  booted() { [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; }
  until_ok 240 booted || bad "Máy ảo không khởi động lại được"
  adb shell input keyevent KEYCODE_WAKEUP
  adb shell wm dismiss-keyguard
  expect 90 "Mũi tên tự hiện lại sau khi khởi động máy" arrow_shown
  { adb shell appops get $PKG SYSTEM_ALERT_WINDOW; adb logcat -d | grep -a "abside" | tail -40; } >"$OUT/sau-khoi-dong.log"
  shot 50-sau-khoi-dong
  note "Số bước hỏng: $fails"
fi
exit $((fails > 0))
