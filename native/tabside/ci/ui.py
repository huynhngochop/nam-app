"""Tìm toạ độ để bấm khi chạy thử trên máy ảo.

ui.py node <dump.xml> <id|desc|text> <giá trị> [thứ tự]  -> x1 y1 x2 y2
ui.py window <dumpsys-window.txt> <tên cửa sổ>            -> x1 y1 x2 y2
"""

import re
import sys
import xml.etree.ElementTree as ET

BOX = re.compile(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]")


def node(path, key, value, index=0):
    attr = {"id": "resource-id", "desc": "content-desc", "text": "text"}[key]
    hits = []
    for n in ET.parse(path).iter("node"):
        got = n.get(attr, "")
        if got == value or (key == "id" and got.endswith(":id/" + value)) or (value.endswith("*") and got.startswith(value[:-1])):
            hits.append(n.get("bounds"))
    return hits[index] if len(hits) > index else None


def window(path, title):
    block = ""
    for part in re.split(r"\n\s+Window #\d+ ", open(path, encoding="utf-8", errors="replace").read())[1:]:
        if title in part.splitlines()[0]:
            block = part
            break
    m = re.search(r"\b(?:frame|mFrame|Frame)=(\[-?\d+,-?\d+\]\[-?\d+,-?\d+\])", block)
    return m.group(1) if m else None


def main():
    mode, args = sys.argv[1], sys.argv[2:]
    if mode == "node":
        found = node(args[0], args[1], args[2], int(args[3]) if len(args) > 3 else 0)
    else:
        found = window(args[0], args[1])
    if not found:
        sys.exit(1)
    print(*BOX.match(found).groups())


main()
