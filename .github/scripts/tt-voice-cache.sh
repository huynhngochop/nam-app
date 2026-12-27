#!/usr/bin/env bash
# Cache Actions cho tệp WAV giọng AI của Thành Tâm (kho 'voice' công khai trên Supabase), chạy ở gốc repo.
# Mục tiêu cached egress Supabase dưới 4,9 GB mỗi tháng cho cả tổ chức; trọn bộ WAV ~200 MB, nên mỗi tệp chỉ nên tải một lần.
#   sig   : tải jobs.json (vài chục KB), in dấu của danh sách tệp đã đọc xong ra $GITHUB_OUTPUT (sig=...).
#           Dùng làm khóa cache: khóa chỉ đổi khi máy chủ có tệp mới, không lưu bản cache mới mỗi lượt chạy.
#   prune : chỉ giữ trong .voice-cache các WAV jobs.json còn dùng (bỏ bản đọc cũ, .pcm, .m4a).
# Không bao giờ làm hỏng build: lỗi mạng thì dấu là "none" (cache vẫn khôi phục theo restore-keys).
set -uo pipefail
URL=https://zmyniorgbzpconhyxhtu.supabase.co/storage/v1/object/public/voice/thanh-tam/jobs.json
JOBS=.voice-jobs.json
OUT=${GITHUB_OUTPUT:-/dev/stdout}

case "${1:-}" in
  sig)
    if curl -fsS --retry 3 "$URL" -o "$JOBS"; then
      sig=$(jq -c '[.jobs[] | [.item, .part, .parts, .hash, .file]] | sort' "$JOBS" | sha256sum | cut -c1-16)
    else
      sig=none
    fi
    echo "sig=$sig" >>"$OUT"
    ;;
  prune)
    [ -f "$JOBS" ] || exit 0
    python3 - "$JOBS" <<'PY'
import json, os, sys
keep = {p.rsplit('/', 1)[-1] for j in json.load(open(sys.argv[1]))['jobs'] for p in (j['file'] or '').split(',') if p}
d = '.voice-cache'
if os.path.isdir(d):
    gone = [f for f in os.listdir(d) if f not in keep]
    for f in gone:
        os.remove(os.path.join(d, f))
    mb = sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d)) / 1048576
    print(f'.voice-cache: {len(os.listdir(d))} tệp, {mb:.0f} MB (bỏ {len(gone)})')
PY
    ;;
  *)
    echo "dùng: $0 sig|prune" >&2
    exit 2
    ;;
esac
exit 0
