#!/usr/bin/env bash
# Bản nghe thử kinh tụng có chuông mõ (Releases, thẻ thanh-tam-kinh-thu): dựng mọi bài kinh máy chủ đã đọc xong
# bằng apps/thanh-tam/scripts/chant_mix.py (qua voice_ai.py bundle) rồi đăng từng tệp .m4a kèm danh sách link.
# Chạy ở gốc repo, cần GH_TOKEN. Không có bài nào xong thì chỉ cập nhật tiến độ.
set -euo pipefail
BASE=https://zmyniorgbzpconhyxhtu.supabase.co/storage/v1/object/public/voice
APP=apps/thanh-tam
TAG=thanh-tam-kinh-thu
REPO=${GITHUB_REPOSITORY:-huynhngochop/nam-app}

command -v ffmpeg >/dev/null || { sudo apt-get update -qq && sudo apt-get install -y -qq ffmpeg >/dev/null; }
python3 -c 'import numpy' 2>/dev/null || python3 -m pip install -q --break-system-packages numpy
ffmpeg -hide_banner -filters 2>/dev/null | grep -q ' rubberband ' && echo "co giãn: rubberband" || echo "co giãn: atempo"
npx --yes tsx "$APP/scripts/voice-text.ts" > voice-text.json
python3 "$APP/scripts/voice_ai.py" selftest

mkdir -p kinh-assets kinh-dl
VOICE_CACHE=.voice-cache python3 "$APP/scripts/voice_ai.py" bundle voice-text.json "$BASE" kinh-assets kinh-bundle.ts kinh-dl | tee bundle.log

mkdir -p out
for f in kinh-assets/kinh-*.m4a kinh-dl/kinh-*.m4a; do
  [ -e "$f" ] || continue
  id=$(basename "$f" | sed -E 's/-[0-9a-f]{6}\.m4a$//')
  cp "$f" "out/$id.m4a"
done

progress=$(curl -fsS "$BASE/thanh-tam/jobs.json" | python3 -c '
import json,sys
m=json.load(sys.stdin)
print(f"Máy chủ đã đọc xong {m.get(\"done\",0)}/{m.get(\"total\",0)} đoạn (văn khấn + kinh).")' || echo "")

{
  echo "Bản nghe thử kinh tụng của Thành Tâm: giọng AI tụng đều, **chuông mõ trộn sẵn đúng nhịp từng chữ**, vang chánh điện."
  echo "Nhịp, số nhịp ngân, chỗ thỉnh chuông của từng bài: \`apps/thanh-tam/scripts/chant-style.json\`."
  echo
  echo "$progress"
  echo "Cập nhật: $(TZ=Asia/Ho_Chi_Minh date '+%H:%M %d/%m/%Y') (giờ VN). Bài chưa đủ đoạn thì chưa có ở đây."
  echo
  n=0
  for f in out/*.m4a; do
    [ -e "$f" ] || continue
    n=$((n + 1))
    id=$(basename "$f" .m4a)
    echo "- [$id]($(printf 'https://github.com/%s/releases/download/%s/%s.m4a' "$REPO" "$TAG" "$id")) · $(du -k "$f" | cut -f1) KB"
  done
  [ "$n" -gt 0 ] || echo "_Chưa có bài kinh nào đọc xong theo kiểu mới._"
} > notes.md
cat notes.md

gh release view "$TAG" >/dev/null 2>&1 ||
  gh release create "$TAG" --prerelease --title "Thành Tâm · nghe thử kinh tụng có chuông mõ" --notes-file notes.md --target "${GITHUB_SHA:-HEAD}"
gh release edit "$TAG" --notes-file notes.md
if ls out/*.m4a >/dev/null 2>&1; then gh release upload "$TAG" out/*.m4a --clobber; fi
