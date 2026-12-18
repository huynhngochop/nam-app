"""Lấy riêng thư mục tóc từ các gói tài sản MakeHuman đã tải (xem sources.json).

    python extract_packs.py <thư mục chứa zip> <thư mục ra>

Mỗi kiểu tóc là một thư mục có file .mhclo nằm dưới nhánh "hair". Chép thư mục đó sang <ra>/<gói>/<tên>, cùng các
file giấy phép của gói, rồi in danh sách kiểu, tác giả và giấy phép đọc từ chính file .mhclo.
"""
import json
import os
import posixpath
import sys
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))


def meta_of(text):
    out = {}
    for line in text.splitlines():
        parts = line.strip().lstrip("#").strip().split(None, 1)
        if len(parts) == 2 and parts[0] in ("name", "author", "license", "uuid", "homepage"):
            out.setdefault(parts[0], parts[1].strip())
    return out


def main(src, dst):
    sources = json.load(open(os.path.join(HERE, "sources.json")))
    rows = []
    for pack in sources["packs"]:
        zpath = os.path.join(src, pack["file"])
        with zipfile.ZipFile(zpath) as z:
            names = z.namelist()
            dirs = sorted({posixpath.dirname(n) for n in names if n.endswith(".mhclo") and "hair" in n.lower()})
            for d in dirs:
                key = posixpath.basename(d)
                out = os.path.join(dst, pack["id"], key)
                for n in names:
                    if n.startswith(d + "/") and not n.endswith("/") and "/" not in n[len(d) + 1 :]:
                        os.makedirs(out, exist_ok=True)
                        with open(os.path.join(out, posixpath.basename(n)), "wb") as f:
                            f.write(z.read(n))
                mh = [n for n in names if n.startswith(d + "/") and n.endswith(".mhclo")][0]
                m = meta_of(z.read(mh).decode("utf-8", "replace"))
                rows.append({"pack": pack["id"], "key": key, "packLicense": pack["license"], **m})
            for n in names:
                if "licen" in n.lower() and not n.endswith("/"):
                    os.makedirs(os.path.join(dst, pack["id"]), exist_ok=True)
                    with open(os.path.join(dst, pack["id"], posixpath.basename(n)), "wb") as f:
                        f.write(z.read(n))
    with open(os.path.join(dst, "catalog.json"), "w") as f:
        json.dump(rows, f, indent=1, ensure_ascii=False)
    for r in rows:
        print(f"{r['pack']:26} {r['key']:40} {r.get('author', '?'):22} {r.get('license', '?'):10} {r['packLicense']}")
    print(len(rows), "kiểu")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
