"""Đóng gói các kiểu tóc 3D trong styles3d.txt cho app.

    python pack3d.py <thư mục nguồn đã giải nén> <thư mục làm việc> [--reuse] [--ref <commit>]

<thư mục nguồn> do extract_packs.py tạo: catalog.json và <gói>/<khoá kiểu>/ (.mhclo, .obj, .mhmat, texture).
Với mỗi kiểu:
  - build_hair.py: hair.h3d + hair.webp (bỏ qua nếu --reuse và đã có trong thư mục làm việc)
  - build_front.py: front.webp (ảnh mặt trước để thử lên ảnh) và thumb.webp (ảnh nhỏ cho danh sách)
Ghi ra:
  - hair3d/<phiên bản>/<mã>.h3d, .tex.webp, .front.webp   nằm trong repo (không vào APK); app tải theo kiểu qua
    raw.githubusercontent.com, ghim theo commit (--ref) để tệp đã phát hành không bao giờ đổi
  - assets/hair3d/<mã>.webp                           ảnh nhỏ, nằm sẵn trong app
  - src/data/hair3d.ts                                danh sách cho app (cỡ byte để kiểm tệp tải về)
"""
import json
import os
import shutil
import sys

from PIL import Image

import build_front
import build_hair
import gen_hair

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.normpath(os.path.join(HERE, "..", ".."))
VERSION = "v1"
REPO = "huynhngochop/nam-app"
PAGES = {
    "makehuman_system_assets": "https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html",
    "hair01": "https://static.makehumancommunity.org/assets/assetpacks/hair01.html",
    "hair02": "https://static.makehumancommunity.org/assets/assetpacks/hair02.html",
    "hair03": "https://static.makehumancommunity.org/assets/assetpacks/hair03.html",
    # Kiểu tóc tự dựng bằng gen_hair.py (khoá bắt đầu bằng gen_), phát hành CC0 cùng app.
    "tochop": "https://github.com/huynhngochop/nam-app/blob/main/apps/hair-style/tools/hair-assets/gen_hair.py",
}
LIMIT_KB = {"mesh": 250, "tex": 100, "front": 90, "thumb": 16}


def read_list():
    rows = []
    for line in open(os.path.join(HERE, "styles3d.txt"), encoding="utf-8"):
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        key, author, lic, sid = line.split("|")
        assert lic in ("CC0-1.0", "CC-BY"), line
        rows.append({"key": key, "author": author, "license": lic, "id": sid})
    return rows


def ts(entries, meta, ref):
    def q(s):
        return json.dumps(s, ensure_ascii=False).replace('"', "'")

    out = [
        "/**",
        " * Mẫu tóc 3D thật (gói MakeHuman, CC0 hoặc CC BY; kiểu gen_ do app tự dựng, CC0). Tệp do tools/hair-assets/pack3d.py sinh: đừng sửa tay.",
        " * Tệp mesh, texture và ảnh mặt trước tải theo từng kiểu từ HAIR3D_BASE (src/hair3d.ts); ảnh nhỏ nằm sẵn trong app.",
        " */",
        "import type { HairMeta } from '../lib/warp';",
        "",
        "export type Hair3DFile = 'mesh' | 'tex' | 'front';",
        "export type Hair3D = {",
        "  id: string;",
        "  /** Khoá kiểu trong gói gốc. */",
        "  src: string;",
        "  author: string;",
        "  license: 'CC0-1.0' | 'CC-BY';",
        "  page: string;",
        "  /** Độ sáng trung bình của tóc trên ảnh mặt trước. */",
        "  hairLum: number;",
        "  bytes: Record<Hair3DFile, number>;",
        "  thumb: number;",
        "};",
        "",
        f"export const HAIR3D_VERSION = '{VERSION}';",
        f"export const HAIR3D_BASE = 'https://raw.githubusercontent.com/{REPO}/{ref}/apps/hair-style/hair3d/{VERSION}/';",
        "",
        "/** Viền mặt, mắt và màu da của đầu mẫu trên ảnh mặt trước (giống nhau cho mọi kiểu). */",
        "export const FRONT_META: Omit<HairMeta, 'hairLum'> = "
        + json.dumps({k: meta[k] for k in ("w", "h", "oval", "eyes", "skin")}, separators=(",", ":"))
        + ";",
        "",
        "export const HAIR3D: Record<string, Hair3D> = {",
    ]
    for e in entries:
        b = e["bytes"]
        out.append(
            f"  {e['id']}: {{ id: '{e['id']}', src: '{e['key']}', author: {q(e['author'])}, license: '{e['license']}', "
            f"page: '{e['page']}', hairLum: {e['hairLum']}, bytes: {{ mesh: {b['mesh']}, tex: {b['tex']}, front: {b['front']} }}, "
            f"thumb: require('../../assets/hair3d/{e['id']}.webp') }},"
        )
    out.append("};")
    out.append("")
    return "\n".join(out)


def main():
    args = sys.argv[1:]
    reuse = "--reuse" in args
    args = [a for a in args if a != "--reuse"]
    ref = "main"
    if "--ref" in args:
        i = args.index("--ref")
        ref = args[i + 1]
        del args[i : i + 2]
    src, work = args
    dist = os.path.join(APP, "hair3d", VERSION)
    if os.path.isdir(dist):
        shutil.rmtree(dist)
    catalog = {c["key"]: c for c in json.load(open(os.path.join(src, "catalog.json")))}
    meta = json.load(open(os.path.join(HERE, "front_meta.json")))
    os.makedirs(dist, exist_ok=True)
    thumbs = os.path.join(APP, "assets", "hair3d")
    os.makedirs(thumbs, exist_ok=True)
    entries, problems = [], []
    for r in read_list():
        gen = r["key"].startswith("gen_")
        c = {"pack": "tochop"} if gen else catalog[r["key"]]
        w = os.path.join(work, r["key"])
        if not (reuse and os.path.exists(os.path.join(w, "hair.h3d"))):
            if gen:
                gen_hair.build(r["key"], w)
            else:
                build_hair.build(os.path.join(src, c["pack"], r["key"]), w)
        fj = os.path.join(w, "front.json")
        fresh = reuse and os.path.exists(fj) and os.path.getmtime(fj) > max(
            os.path.getmtime(os.path.join(w, "hair.h3d")), os.path.getmtime(build_front.__file__))
        info = json.load(open(fj)) if fresh else build_front.hair_front(os.path.join(w, "hair.h3d"), w)
        files = {
            "mesh": (os.path.join(w, "hair.h3d"), os.path.join(dist, r["id"] + ".h3d")),
            "tex": (os.path.join(w, "hair.webp"), os.path.join(dist, r["id"] + ".tex.webp")),
            "front": (os.path.join(w, "front.webp"), os.path.join(dist, r["id"] + ".front.webp")),
            "thumb": (os.path.join(w, "thumb.webp"), os.path.join(thumbs, r["id"] + ".webp")),
        }
        size = {}
        for kind, (a, b) in files.items():
            shutil.copyfile(a, b)
            size[kind] = os.path.getsize(b)
            if kind == "tex":
                # Texture nhiều sợi nén khó: hạ chất lượng WebP từng bậc cho vừa giới hạn.
                src_img = Image.open(a)
                for q, scale in ((78, 1), (72, 1), (66, 1), (76, 0.85), (70, 0.85), (72, 0.75)):
                    if size[kind] <= LIMIT_KB[kind] * 1024:
                        break
                    img = src_img
                    if scale < 1:
                        img = src_img.resize((round(src_img.width * scale), round(src_img.height * scale)), Image.LANCZOS)
                    img.save(b, "WEBP", quality=q, method=6)
                    size[kind] = os.path.getsize(b)
            if size[kind] > LIMIT_KB[kind] * 1024:
                problems.append(f"{r['id']} {kind} {size[kind] // 1024} KB > {LIMIT_KB[kind]} KB")
        entries.append({**r, "page": PAGES[c["pack"]], "hairLum": info["hairLum"],
                        "bytes": {k: size[k] for k in ("mesh", "tex", "front")}})
        print(r["id"], r["key"], {k: round(v / 1024, 1) for k, v in size.items()}, flush=True)
    open(os.path.join(APP, "src", "data", "hair3d.ts"), "w", encoding="utf-8").write(ts(entries, meta, ref))
    total = sum(sum(e["bytes"].values()) for e in entries)
    print(f"{len(entries)} kiểu, tải về tổng {total / 1024 / 1024:.2f} MB")
    if problems:
        raise SystemExit("Vượt giới hạn:\n" + "\n".join(problems))


if __name__ == "__main__":
    main()
