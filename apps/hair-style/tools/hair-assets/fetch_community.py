"""Tải tệp gốc các mẫu tóc 3D cộng đồng MakeHuman ghi trong community/manifest.json (chỉ máy dev, không vào app).

    python fetch_community.py                 # tải hết 47 mẫu vào src/community/<nid>/ (~515 MB, src/ không lên git)
    python fetch_community.py --only 3662,3677
    python fetch_community.py --sex male      # male | female | unisex
    python fetch_community.py --new           # chỉ mẫu app chưa có (already_in_app trống)

Mỗi tệp được kiểm SHA-256 với manifest; tệp sai hoặc thiếu thì báo lỗi, không dùng.
Trang tệp giới hạn số lần tải (HTTP 429), nên tải lần lượt, nghỉ giữa các tệp và thử lại khi bị 429.
"""
import argparse
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
MANIFEST = os.path.join(HERE, "community", "manifest.json")
OUT = os.path.join(HERE, "src", "community")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch(url, tries=6):
    for n in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=180) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or n == tries - 1:
                raise
            time.sleep(10 * (n + 1))
    raise RuntimeError("unreachable")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="danh sách nid, cách nhau dấu phẩy")
    ap.add_argument("--sex", choices=["male", "female", "unisex"])
    ap.add_argument("--new", action="store_true", help="chỉ mẫu app chưa có")
    ap.add_argument("--pause", type=float, default=1.5, help="giây nghỉ giữa hai tệp")
    a = ap.parse_args()

    assets = json.load(open(MANIFEST, encoding="utf-8"))["assets"]
    if a.only:
        want = {int(x) for x in a.only.split(",")}
        assets = [r for r in assets if r["nid"] in want]
    if a.sex:
        assets = [r for r in assets if r["sex"] == a.sex]
    if a.new:
        assets = [r for r in assets if not r["already_in_app"]]

    bad = 0
    for r in assets:
        folder = os.path.join(OUT, str(r["nid"]))
        os.makedirs(folder, exist_ok=True)
        for f in r["files"]:
            dst = os.path.join(folder, f["kind"] + "__" + os.path.basename(f["name"]))
            if os.path.exists(dst) and sha256(dst) == f["sha256"]:
                continue
            try:
                data = fetch(f["url"])
            except Exception as e:  # noqa: BLE001 - báo rồi đi tiếp
                print("LỖI", r["nid"], f["name"], e, file=sys.stderr)
                bad += 1
                continue
            if hashlib.sha256(data).hexdigest() != f["sha256"]:
                print("SAI SHA-256", r["nid"], f["name"], file=sys.stderr)
                bad += 1
                continue
            with open(dst, "wb") as out:
                out.write(data)
            time.sleep(a.pause)
        print(r["nid"], r["sex"], r["license"], r["title"])
    print(len(assets), "mẫu,", bad, "tệp lỗi")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
