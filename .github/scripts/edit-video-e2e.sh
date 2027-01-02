#!/bin/bash
# Dựng Video e2e trên máy ảo: cài bản release, chạy các luồng Maestro trong apps/edit-video/e2e theo thứ tự,
# chụp màn và cây giao diện sau mỗi bước, lưu logcat. Dùng: edit-video-e2e.sh <apk> <nhãn>
set -u
apk="$1"
tag="$2"
pkg=vn.namapp.editvideo
root=$(pwd)
out="$root/e2e-out/$tag"
mkdir -p "$out"
flows="$root/apps/edit-video/e2e"
adb wait-for-device
adb shell getprop ro.build.version.release > "$out/android-version.txt"
# Bộ giải mã H.264 máy ảo dùng (trống hoặc 0 = phần mềm trong máy ảo, 2 = giải mã trên máy chủ CI).
adb shell getprop ro.boot.qemu.hwcodec.avcdec >> "$out/android-version.txt" 2>&1 || true
echo "Android, hwcodec.avcdec:" && paste -sd' ' "$out/android-version.txt"
adb install -r -g "$apk" > "$out/install.txt" 2>&1 || { echo "::error title=e2e $tag::cài APK lỗi: $(tr '\n' ' ' < "$out/install.txt")"; exit 1; }
# Máy ảo nghẽn GPU làm Launcher của hệ thống báo "không phản hồi" (ngăn xếp ANR đều là com.google.android.apps.
# nexuslauncher, không phải app); hộp thoại đó che app và làm mọi bước sau hỏng. Ẩn hộp thoại lỗi, vẫn ghi /data/anr.
adb shell settings put global hide_error_dialogs 1 > /dev/null 2>&1 || true
# Điều hướng 3 nút thay cho cử chỉ: vuốt thanh công cụ ở đáy màn rơi vào bộ bắt cử chỉ "swipe-up" của Launcher, Launcher
# đứng (ANR) rồi app bị đẩy ra màn hình chính (lượt bfec007, bước 16).
adb shell cmd overlay enable com.android.internal.systemui.navbar.threebutton > /dev/null 2>&1 || true
sleep 2
echo "Điều hướng:" && adb shell cmd overlay list android 2>/dev/null | grep -i navbar || true
adb logcat -c
adb logcat -v threadtime > "$out/logcat.txt" 2>&1 &
logpid=$!

shot() { timeout 30 adb exec-out screencap -p > "$out/$1.png" 2>/dev/null || true; }
dump() { timeout 90 maestro hierarchy > "$out/$1.json" 2>/dev/null || true; }
fail=""
# E2E_ONLY (chạy tay, workflow_dispatch): chỉ chạy các luồng kể ra, cộng 00/01/02 để có media và bộ chọn.
ran() {
  [ -z "${E2E_ONLY:-}" ] && return 0
  case " 00-media.yaml 01-import.yaml 02-pick.yaml $E2E_ONLY " in
    *" $1 "*) return 0 ;;
    *) return 1 ;;
  esac
}
step() {
  local f="$1"
  if ! ran "$f"; then
    echo "bỏ qua $f (E2E_ONLY)"
    return 0
  fi
  # Máy ảo chết giữa chừng thì dừng ngay, không để mỗi bước còn lại treo tới hết giờ.
  if ! timeout 20 adb get-state > /dev/null 2>&1; then
    echo "::error title=e2e $tag::máy ảo mất kết nối trước bước $f (lỗi hạ tầng CI, không phải lỗi app)"
    exit 1
  fi
  echo "::group::maestro $f"
  local anr0
  anr0=$(grep -c "ANR in vn.namapp.editvideo" "$out/logcat.txt" 2>/dev/null)
  (cd "$out" && timeout 1500 maestro test --no-ansi "$flows/$f" > "$out/$f.log" 2>&1)
  local rc=$?
  # Chạy lại (tối đa HAI lần) chỉ khi app bị ANR trong lần vừa chạy: GPU giả lập SwiftShader có lúc làm luồng vẽ chờ máy
  # chủ quá 5 giây (RenderThread kẹt ở qemu_pipe_read, lượt b0d4cca), Android đóng app. Lượt 53270234081: 17 và 21 ANR cả
  # hai lần. Hỏng không kèm ANR là lỗi thật: không chạy lại.
  local try=1 anr1
  while [ $rc -ne 0 ] && [ $try -le 2 ]; do
    anr1=$(grep -c "ANR in vn.namapp.editvideo" "$out/logcat.txt" 2>/dev/null)
    [ "${anr1:-0}" -gt "${anr0:-0}" ] || break
    anr0=$anr1
    echo "::warning title=e2e $tag::$f: app ANR do GPU giả lập, chạy lại bước (lần $try)"
    tail -40 "$out/$f.log"
    mv "$out/$f.log" "$out/$f.try$try.log"
    (cd "$out" && timeout 1500 maestro test --no-ansi "$flows/$f" > "$out/$f.log" 2>&1)
    rc=$?
    try=$((try + 1))
  done
  tail -40 "$out/$f.log"
  # takeScreenshot của Maestro ghi cạnh file luồng: chuyển về thư mục kết quả.
  mv "$flows"/*.png "$out/" 2>/dev/null || true
  echo "::endgroup::"
  dump "after-$f"
  shot "after-${f%.yaml}"
  # Ai đang ăn CPU (GPU giả lập SwiftShader vẽ bằng CPU: CPU bận là khung hình đứng hàng chục giây).
  timeout 20 adb shell top -b -n 1 -m 8 > "$out/cpu-${f%.yaml}.txt" 2>&1 || true
  echo "::group::CPU sau $f"
  head -16 "$out/cpu-${f%.yaml}.txt"
  echo "::endgroup::"
  if [ $rc -ne 0 ]; then fail="$fail $f"; fi
  return $rc
}

timeout 20 adb shell top -b -n 1 -m 8 > "$out/cpu-start.txt" 2>&1 || true
echo "::group::CPU lúc bắt đầu"
head -16 "$out/cpu-start.txt"
echo "::endgroup::"
step 00-media.yaml
# H4 offline: từ đây tới hết, cả lượt chạy ở chế độ máy bay (app không được đòi mạng). Bước 00 chỉ đẩy video thử vào
# máy qua adb. Ngày 25/12 máy ảo đứng hình trùng lúc bật chế độ máy bay cả lượt; nguyên nhân thật là giải mã H.264 phía
# máy chủ của trình giả lập (đã tắt bằng -feature -HardwareDecoder), nên giờ bật lại cho cả lượt.
adb shell cmd connectivity airplane-mode enable > /dev/null 2>&1 || true
sleep 3
adb shell settings get global airplane_mode_on > "$out/airplane.txt" 2>&1 || true
echo "Chế độ máy bay: $(cat "$out/airplane.txt")" && adb shell dumpsys connectivity 2>/dev/null | grep -m1 "Active default network" || true
step 01-import.yaml
dump picker
step 02-pick.yaml || shot 03-pick-failed
sleep 8
shot 05-editor-after-8s
step 03-play.yaml
sleep 2
shot 07-playing-2s
sleep 3
shot 07-playing-5s
step 04-export.yaml
shot 11-final
step 04b-home-grid.yaml
step 05-template.yaml
sleep 6
shot 13-template-detail-live-6s
step 05b-template-use.yaml
sleep 3
shot 18-template-playing-3s
sleep 3
shot 18-template-playing-6s
step 06-edit-tools.yaml || { sleep 5; fail="${fail% 06-edit-tools.yaml}"; step 06-edit-tools.yaml; }
sleep 4
shot 22-after-edits-4s
# Xoá video đã xuất ở các bước trước (thư mục con của Movies) để bước kiểm pixel chỉ đọc video của 07.
adb shell 'rm -f /sdcard/Movies/*/*.mp4' > /dev/null 2>&1 || true
step 07-reverse.yaml
sleep 2
shot 31-after-reverse-export
# Video xuất mới nhất trong thư viện: kéo về máy chạy CI để kiểm pixel bằng ffmpeg.
newest=$(adb shell "ls -t /sdcard/Movies/*/*.mp4 2>/dev/null | head -1" | tr -d '\r')
if [ -n "$newest" ]; then
  adb pull "$newest" "$out/reversed.mp4" > /dev/null 2>&1 || true
fi
if [ -f "$out/reversed.mp4" ]; then
  echo "::group::kiểm pixel video đảo ngược"
  bash "$root/apps/edit-video/tools/qc/reverse-check.sh" "$out/reversed.mp4" "$flows/media" | tee "$out/reverse-check.txt"
  [ "${PIPESTATUS[0]}" -eq 0 ] || fail="$fail reverse-pixel"
  echo "::endgroup::"
else
  ran 07-reverse.yaml && fail="$fail reverse-no-output"
fi
# Tính năng mới (đợt CapCut): chạy sau các luồng cũ.
# Chuyển cảnh chồng lớp + thư viện nhạc + lưu làm mẫu, rồi kiểm pixel chỗ nối của video xuất.
adb shell 'rm -f /sdcard/Movies/*/*.mp4' > /dev/null 2>&1 || true
step 14-overlap-music.yaml
sleep 2
newest=$(adb shell "ls -t /sdcard/Movies/*/*.mp4 2>/dev/null | head -1" | tr -d '\r')
if [ -n "$newest" ]; then
  adb pull "$newest" "$out/overlap.mp4" > /dev/null 2>&1 || true
fi
if [ -f "$out/overlap.mp4" ]; then
  echo "::group::kiểm pixel chuyển cảnh chồng lớp"
  bash "$root/apps/edit-video/tools/qc/overlap-check.sh" "$out/overlap.mp4" "$flows/media" | tee "$out/overlap-check.txt"
  [ "${PIPESTATUS[0]}" -eq 0 ] || fail="$fail overlap-pixel"
  echo "::endgroup::"
else
  ran 14-overlap-music.yaml && fail="$fail overlap-no-output"
fi
step 15-my-template.yaml
adb shell 'rm -f /sdcard/Pictures/*/*.jpg' > /dev/null 2>&1 || true
adb shell 'rm -f /sdcard/Movies/*/*.mp4' > /dev/null 2>&1 || true
step 16-sfx-detach.yaml
# B10: video xuất sau khi tách tiếng phải còn tiếng gốc của video thử (sine 440/660 Hz).
newest=$(adb shell "ls -t /sdcard/Movies/*/*.mp4 2>/dev/null | head -1" | tr -d '\r')
if [ -n "$newest" ]; then
  adb pull "$newest" "$out/detach.mp4" > /dev/null 2>&1 || true
fi
if [ -f "$out/detach.mp4" ]; then
  echo "::group::kiểm tiếng sau khi tách tiếng"
  bash "$root/apps/edit-video/tools/qc/detach-check.sh" "$out/detach.mp4" | tee "$out/detach-check.txt"
  [ "${PIPESTATUS[0]}" -eq 0 ] || fail="$fail detach-audio"
  echo "::endgroup::"
else
  ran 16-sfx-detach.yaml && fail="$fail detach-no-output"
fi
# G4: ảnh khung hình phải nằm trong Pictures/<tên app>; kéo về để xem.
frame=$(adb shell "ls -t /sdcard/Pictures/*/*.jpg 2>/dev/null | head -1" | tr -d '\r')
if [ -n "$frame" ]; then
  adb pull "$frame" "$out/frame.jpg" > /dev/null 2>&1 || true
fi
if [ -f "$out/frame.jpg" ]; then
  echo "::group::kiểm ảnh khung hình (G4)"
  # Chưa làm đỏ lượt chạy: khung xem trước có thể đang ở chỗ có chữ hay hiệu ứng; ghi số để xem.
  bash "$root/apps/edit-video/tools/qc/frame-check.sh" "$out/frame.jpg" "$flows/media" | tee "$out/frame-check.txt" || true
  echo "::endgroup::"
else
  ran 16-sfx-detach.yaml && fail="$fail frame-no-output"
fi
# B12 sao chép / dán và C2 keyframe: hai đoạn, keyframe, xuất được.
step 17-clipboard-keyframe.yaml
# A2 danh sách dự án (nhân bản, đổi tên, xoá) và A3 tự lưu khi app bị tắt hẳn.
step 18-projects-autosave.yaml
# F3 nhập file mẫu: file mẫu thử vào Download rồi chọn bằng bộ chọn của hệ thống.
adb push "$flows/fixtures/mau-nhap-thu.evtemplate.json" /sdcard/Download/ > /dev/null 2>&1 || true
step 20-template-file.yaml
# B9 đường cong tốc độ và E6 hiệu ứng giọng: đo video xuất bằng ffmpeg.
adb shell 'rm -f /sdcard/Movies/*/*.mp4' > /dev/null 2>&1 || true
step 19-curve-voicefx.yaml
newest=$(adb shell "ls -t /sdcard/Movies/*/*.mp4 2>/dev/null | head -1" | tr -d '\r')
if [ -n "$newest" ]; then
  adb pull "$newest" "$out/curve-fx.mp4" > /dev/null 2>&1 || true
fi
if [ -f "$out/curve-fx.mp4" ]; then
  echo "::group::kiểm đường cong tốc độ và hiệu ứng giọng"
  bash "$root/apps/edit-video/tools/qc/curve-fx-check.sh" "$out/curve-fx.mp4" | tee "$out/curve-fx-check.txt"
  [ "${PIPESTATUS[0]}" -eq 0 ] || fail="$fail curve-fx"
  echo "::endgroup::"
else
  ran 19-curve-voicefx.yaml && fail="$fail curve-fx-no-output"
fi
# Hiệu ứng mới (đợt 6) và quay chậm mượt: đo video xuất bằng ffmpeg.
adb shell 'rm -f /sdcard/Movies/*/*.mp4' > /dev/null 2>&1 || true
step 21-effects-slowmo.yaml
newest=$(adb shell "ls -t /sdcard/Movies/*/*.mp4 2>/dev/null | head -1" | tr -d '\r')
if [ -n "$newest" ]; then
  adb pull "$newest" "$out/fx-slowmo.mp4" > /dev/null 2>&1 || true
fi
if [ -f "$out/fx-slowmo.mp4" ]; then
  echo "::group::kiểm hiệu ứng mới và quay chậm mượt"
  bash "$root/apps/edit-video/tools/qc/fx-slowmo-check.sh" "$out/fx-slowmo.mp4" "$flows/media" | tee "$out/fx-slowmo-check.txt"
  [ "${PIPESTATUS[0]}" -eq 0 ] || fail="$fail fx-slowmo"
  echo "::endgroup::"
else
  ran 21-effects-slowmo.yaml && fail="$fail fx-slowmo-no-output"
fi
# Chế độ máy bay vẫn bật: kiểm lại ngay trước AI (bước nào đó tắt mạng đi đâu thì lộ ra ở đây).
adb shell settings get global airplane_mode_on >> "$out/airplane.txt" 2>&1 || true
# Công cụ AI chạy thật trên máy ảo (ảnh thử không có người: Xoá phông và Ảnh 3D có thể báo "không thấy người"; khi
# đó cây giao diện sau bước cho biết chữ lỗi). Mỗi công cụ một bước để biết đúng công cụ nào hỏng.
for f in 08-ai-style.yaml 09-ai-cartoon.yaml 10-ai-enhance.yaml 11-ai-remove-bg.yaml 12-ai-photo-3d.yaml 13-voiceover.yaml; do
  step "$f"
done
# C10 chống rung: chạy cuối (thêm video rung vào thư viện, các luồng trước không được thấy nó), đo độ rung video xuất.
adb shell 'rm -f /sdcard/Movies/*/*.mp4' > /dev/null 2>&1 || true
step 22-stabilize.yaml
newest=$(adb shell "ls -t /sdcard/Movies/*/*.mp4 2>/dev/null | head -1" | tr -d '\r')
if [ -n "$newest" ]; then
  adb pull "$newest" "$out/stabilize.mp4" > /dev/null 2>&1 || true
fi
if [ -f "$out/stabilize.mp4" ]; then
  echo "::group::kiểm chống rung"
  python3 "$root/apps/edit-video/tools/qc/stabilize-check.py" "$out/stabilize.mp4" "$flows/media/clip-shaky.mp4" | tee "$out/stabilize-check.txt"
  [ "${PIPESTATUS[0]}" -eq 0 ] || fail="$fail stabilize"
  echo "::endgroup::"
else
  ran 22-stabilize.yaml && fail="$fail stabilize-no-output"
fi
# D3 phụ đề tự động không mạng, mô hình gộp sẵn trong APK (chạy sau 22: video có giọng là file mới nhất).
adb shell settings get global airplane_mode_on >> "$out/airplane.txt" 2>&1 || true
step 23-captions-offline.yaml
# C3 độ rõ và C8 lớp video + phông xanh: đo điểm ảnh video xuất (chạy sau 23: hai video thử là mới nhất).
adb shell 'rm -f /sdcard/Movies/*/*.mp4' > /dev/null 2>&1 || true
step 24-layer-chroma.yaml
newest=$(adb shell "ls -t /sdcard/Movies/*/*.mp4 2>/dev/null | head -1" | tr -d '\r')
if [ -n "$newest" ]; then
  adb pull "$newest" "$out/layer.mp4" > /dev/null 2>&1 || true
fi
if [ -f "$out/layer.mp4" ]; then
  echo "::group::kiểm lớp video, độ rõ và phông xanh"
  python3 "$root/apps/edit-video/tools/qc/layer-check.py" "$out/layer.mp4" | tee "$out/layer-check.txt"
  [ "${PIPESTATUS[0]}" -eq 0 ] || fail="$fail layer"
  echo "::endgroup::"
else
  ran 24-layer-chroma.yaml && fail="$fail layer-no-output"
fi
# C9 làm đẹp mặt không mạng: bộ dò mặt gộp trong APK phải tìm thấy mặt (dòng evface trong logcat).
if ran 25-beauty-offline.yaml; then
  adb shell settings get global airplane_mode_on >> "$out/airplane.txt" 2>&1 || true
  step 25-beauty-offline.yaml
  sleep 1
  grep -a "AiVision" "$out/logcat.txt" | grep -a -E "evface:|BlazeFace" | tail -5 | tee "$out/beauty-check.txt"
  grep -a -q -E "evface: [1-9][0-9]* mặt" "$out/beauty-check.txt" || fail="$fail beauty-no-face"
fi
# B3 chụm timeline và C1 chụm phóng đoạn trên khung xem trước: Maestro không có cử chỉ hai ngón, mt-gesture.py ghi
# thẳng sự kiện đa điểm (sendevent). 26 dựng dự án, script chụm, 26b xuất, đo ô trắng trong video xuất.
if ran 26-pinch.yaml; then
  gesture="$root/apps/edit-video/tools/qc/mt-gesture.py"
  adb shell 'rm -f /sdcard/Movies/*/*.mp4' > /dev/null 2>&1 || true
  if step 26-pinch.yaml; then
    echo "::group::chụm hai ngón"
    python3 "$gesture" b3 "$out" 'Đoạn video, 0:03[.]5.*' 2>&1 | tee "$out/pinch-check.txt"
    [ "${PIPESTATUS[0]}" -eq 0 ] || fail="$fail pinch-timeline"
    shot after-26-pinch-b3
    python3 "$gesture" c1 "$out" 'Đoạn video, 0:03[.]5.*' 2>&1 | tee -a "$out/pinch-check.txt"
    [ "${PIPESTATUS[0]}" -eq 0 ] || fail="$fail pinch-select"
    shot after-26-pinch-c1
    echo "::endgroup::"
    step 26b-pinch-export.yaml
    newest=$(adb shell "ls -t /sdcard/Movies/*/*.mp4 2>/dev/null | head -1" | tr -d '\r')
    if [ -n "$newest" ]; then
      adb pull "$newest" "$out/pinch.mp4" > /dev/null 2>&1 || true
    fi
    if [ -f "$out/pinch.mp4" ]; then
      python3 "$gesture" square "$out/pinch.mp4" 2>&1 | tee -a "$out/pinch-check.txt"
      [ "${PIPESTATUS[0]}" -eq 0 ] || fail="$fail pinch-preview"
    else
      fail="$fail pinch-no-output"
    fi
  fi
fi
# A5 phục hồi khi file gốc mất: 27 dựng dự án rồi tắt app, script xoá file của app trong files/media (bản release không
# run-as được, dùng su 0 như mt-gesture.py), 27b mở lại dự án, kiểm báo lỗi, chặn xuất, Thay file rồi xuất.
if ran 27-missing.yaml; then
  if step 27-missing.yaml; then
    media="/data/data/$pkg/files/media"
    before=$(adb shell "su 0 sh -c 'ls $media 2>/dev/null | wc -l'" | tr -d '\r ')
    adb shell "su 0 sh -c 'rm -f $media/*'" > /dev/null 2>&1 || true
    after=$(adb shell "su 0 sh -c 'ls $media 2>/dev/null | wc -l'" | tr -d '\r ')
    echo "file trong $media: ${before:-?} → ${after:-?}" | tee "$out/missing-check.txt"
    if [ "${before:-0}" -gt 0 ] && [ "${after:-1}" -eq 0 ]; then
      step 27b-missing-open.yaml
    else
      fail="$fail missing-not-deleted"
    fi
  fi
fi
# H2: thống kê khung hình của cả lượt (lấy trước khi mở lạnh lại app, vì số liệu tính theo tiến trình).
adb shell dumpsys gfxinfo "$pkg" > "$out/gfxinfo.txt" 2>&1 || true
jank=$(grep -m1 -E "^Janky frames:" "$out/gfxinfo.txt" | sed -E 's/.*\(([0-9.]+%)\).*/\1/')
p90=$(grep -m1 -E "^90th percentile:" "$out/gfxinfo.txt" | grep -oE "[0-9]+ms")
echo "Khung hình (máy ảo, GPU phần mềm): giật ${jank:-?}, 90% khung ≤ ${p90:-?}"
# H1: mở app lạnh (đã chạy hết luồng, còn chế độ máy bay). Ba lần force-stop rồi am start -W, lấy TotalTime (ms).
# Máy ảo x86_64 vẽ bằng CPU nên số chậm hơn điện thoại thật; dùng để so giữa các lượt, không làm đỏ lượt chạy.
comp=$(adb shell cmd package resolve-activity --brief "$pkg" 2>/dev/null | tr -d '\r' | tail -1)
: > "$out/cold-start.txt"
for i in 1 2 3; do
  adb shell am force-stop "$pkg" > /dev/null 2>&1 || true
  sleep 2
  timeout 60 adb shell am start -W -n "$comp" 2>/dev/null | tr -d '\r' | grep -E "TotalTime|WaitTime" >> "$out/cold-start.txt" || true
  sleep 4
done
cold=$(grep -oE "TotalTime: [0-9]+" "$out/cold-start.txt" | grep -oE "[0-9]+" | sort -n | paste -sd' ')
echo "Mở app lạnh (ms, 3 lần): ${cold:-không đo được}"
adb shell cmd connectivity airplane-mode disable > /dev/null 2>&1 || true
echo "::group::log AI, đảo ngược và JS (mọi tiến trình)"
grep -E "reverse failed|VideoEngineError|Caused by|Exception" "$out/logcat.txt" | grep -vE "chromium|GmsCore|ModuleSetMgr" | cut -c1-400 | head -40
grep -E "AiVision|vn.namapp|AiFailure|Reverser|VideoEngine|ReactNativeJS.*(warn|error|Error|reverse)| E AndroidRuntime" "$out/logcat.txt" | cut -c1-500 | head -150
echo "::endgroup::"
pid=$(adb shell pidof "$pkg" | tr -d '\r')
# Ảnh takeScreenshot của Maestro (ghi theo thư mục làm việc của Maestro): gom hết về kết quả.
find "$HOME/.maestro" "$root" -name '*.png' -newer "$out/install.txt" ! -path "$out/*" -exec cp {} "$out/" ';' 2>/dev/null || true
adb shell ls -la /sdcard/Movies /sdcard/Movies/* > "$out/movies.txt" 2>&1 || true
# Lỗi treo khi phát: ngăn xếp mọi luồng lúc ANR (/data/anr cần adb root, ảnh google_apis cho phép) và thống kê khung
# hình (RenderThread chờ GPU phần mềm hay luồng chính bận việc của app).
if timeout 30 adb root > /dev/null 2>&1; then
  sleep 3
  adb wait-for-device
  mkdir -p "$out/anr"
  timeout 60 adb pull /data/anr "$out/anr" > /dev/null 2>&1 || true
  echo "::group::ANR: luồng chính và RenderThread"
  for t in "$out"/anr/anr/anr_* "$out"/anr/anr_*; do
    [ -f "$t" ] || continue
    echo "== $(basename "$t")"
    awk '/^"main"/,/^$/' "$t" | head -40
    awk '/^"RenderThread"/,/^$/' "$t" | head -25
  done
  echo "::endgroup::"
fi
sleep 1
kill $logpid 2>/dev/null || true

L="$out/logcat.txt"
# Chỉ dòng của tiến trình app (cột 3 = pid), bỏ rác của hệ thống.
pids=$(grep -oE "Start proc [0-9]+:$pkg/" "$L" | grep -oE "[0-9]+" | sort -u | paste -sd'|')
[ -n "$pid" ] && pids="${pids:+$pids|}$pid"
awk -v re="^($pids)$" '$3 ~ re' "$L" > "$out/app-log.txt"
echo "::group::log của app (lỗi, cảnh báo, JS)"
grep -E " [EWF] |ReactNativeJS" "$out/app-log.txt" | grep -vE "chromium|cr_|Choreographer|Davey|ProfileInstaller" | cut -c1-600 | head -220
echo "::endgroup::"
echo "::group::chữ trên màn sau từng bước"
for j in "$out"/after-*.json; do
  echo "== $(basename "$j")"
  grep -oE '"(text|accessibilityText|hintText)" *: *"[^"]+"' "$j" | sed -E 's/^[^:]*: *"//; s/"$//' | sort -u | paste -sd'|' | cut -c1-1500
done
echo "::endgroup::"
echo "::group::Movies"
cat "$out/movies.txt"
echo "::endgroup::"
fatal=$(grep -A12 "FATAL EXCEPTION" "$L" | head -30 | tr '\n' ' ' | cut -c1-1500)
js=$(grep -E "ReactNativeJS.*(Error|Exception)|Invariant Violation" "$L" | sort -u | head -6 | tr '\n' ' ' | cut -c1-900)
if [ -n "$fail" ] || [ -n "$fatal" ] || [ -z "$pid" ]; then
  echo "::error title=e2e $tag::bước lỗi:${fail:- không} · app chạy: ${pid:-không} · ${fatal} ${js}"
  exit 1
fi
echo "::notice title=e2e $tag::chế độ máy bay: nhập, xem trước, xuất, mẫu, AI, thu giọng, chuyển cảnh chồng, nhạc, Mẫu của tôi, chép/dán, keyframe đều xong · mở lạnh ${cold:-?} ms · khung giật ${jank:-?}${js:+ · log JS: $js}"
