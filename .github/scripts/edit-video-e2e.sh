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
adb install -r -g "$apk" > "$out/install.txt" 2>&1 || { echo "::error title=e2e $tag::cài APK lỗi: $(tr '\n' ' ' < "$out/install.txt")"; exit 1; }
adb logcat -c
adb logcat -v threadtime > "$out/logcat.txt" 2>&1 &
logpid=$!

shot() { adb exec-out screencap -p > "$out/$1.png" 2>/dev/null || true; }
dump() { maestro hierarchy > "$out/$1.json" 2>/dev/null || true; }
fail=""
step() {
  local f="$1"
  echo "::group::maestro $f"
  (cd "$out" && maestro test --no-ansi "$flows/$f" > "$out/$f.log" 2>&1)
  local rc=$?
  tail -40 "$out/$f.log"
  echo "::endgroup::"
  dump "after-$f"
  if [ $rc -ne 0 ]; then fail="$fail $f"; fi
  return $rc
}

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
pid=$(adb shell pidof "$pkg" | tr -d '\r')
adb shell ls -la /sdcard/Movies /sdcard/Movies/* > "$out/movies.txt" 2>&1 || true
sleep 1
kill $logpid 2>/dev/null || true

L="$out/logcat.txt"
echo "::group::logcat lỗi"
grep -nE "FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|Media3|ExoPlayer|CompositionPlayer|Transformer|VideoEngine|vn\.namapp|GlUtil|GLES|MediaCodec.*(rror|xception)|ExportException|PlaybackException" "$L" | grep -viE "chatty|D/MediaCodec" | head -250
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
echo "::notice title=e2e $tag::nhập, xem trước, phát, xuất 720p đều xong${js:+ · log JS: $js}"
