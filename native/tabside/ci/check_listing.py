"""Kiểm trang Google Play: đủ 10 ngôn ngữ, tên ≤ 30, mô tả ngắn ≤ 80, mô tả đầy đủ ≤ 4000 ký tự."""

import pathlib
import re
import sys

text = (pathlib.Path(__file__).parent.parent / "store" / "listing.md").read_text(encoding="utf-8")
parts = re.split(r"^## ", text, flags=re.M)[1:]
bad = 0
for part in parts:
    lang, rest = part.split("\n", 1)
    name = re.search(r"^- Tên: (.+)$", rest, re.M)
    short = re.search(r"^- Mô tả ngắn: (.+)$", rest, re.M)
    if not name or not short:
        print(f"{lang}: thiếu tên hoặc mô tả ngắn")
        bad = 1
        continue
    full = rest[short.end() :].strip()
    sizes = (len(name[1]), len(short[1]), len(full))
    fine = sizes[0] <= 30 and sizes[1] <= 80 and 200 < sizes[2] <= 4000 and "AccessibilityService" in full
    print(f"{'ĐẠT ' if fine else 'HỎNG'} {lang}: tên {sizes[0]}, ngắn {sizes[1]}, đầy đủ {sizes[2]}")
    bad |= not fine
if len(parts) != 10:
    print(f"Có {len(parts)} ngôn ngữ, cần 10")
    bad = 1
sys.exit(bad)
