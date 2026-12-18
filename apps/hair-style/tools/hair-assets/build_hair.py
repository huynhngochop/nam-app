"""Chuyển một kiểu tóc MakeHuman (thư mục có .mhclo, .obj, .mhmat, texture) thành mẫu tóc 3D cho app.

    python build_hair.py <thư mục kiểu tóc> <thư mục ra> [--tex 512]

Ra <thư mục ra>/hair.h3d (mesh nén, cùng khung toạ độ với head.h3d) và hair.webp (texture RGBA, cạnh ≤ --tex).
Tóc MakeHuman được dựng sẵn trên đúng mesh gốc base.obj nên khớp đầu mẫu mà không cần chỉnh.
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image

import mesh3d
import mhclo

HERE = os.path.dirname(os.path.abspath(__file__))
# Cỡ nhắm tới (byte, đã nén) khi bớt lọn; pack3d.py chặn ở 300 KB (mẫu có một mảng liền lớn không bớt lọn được).
MAX_MESH = 240 * 1024


def mhmat_texture(folder):
    for path in glob.glob(os.path.join(folder, "*.mhmat")):
        for line in open(path, encoding="utf-8", errors="replace"):
            parts = line.split(None, 1)
            if len(parts) == 2 and parts[0] == "diffuseTexture":
                cand = os.path.join(folder, os.path.basename(parts[1].strip()))
                if os.path.exists(cand):
                    return cand
    pngs = sorted(glob.glob(os.path.join(folder, "*.png")), key=os.path.getsize, reverse=True)
    return pngs[0] if pngs else None


def obj_of(folder):
    for path in glob.glob(os.path.join(folder, "*.mhclo")):
        for line in open(path, encoding="utf-8", errors="replace"):
            parts = line.split(None, 1)
            if len(parts) == 2 and parts[0] == "obj_file":
                cand = os.path.join(folder, parts[1].strip())
                if os.path.exists(cand):
                    return cand
    objs = glob.glob(os.path.join(folder, "*.obj"))
    return objs[0] if objs else None


PNG_SIG = bytes([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
PNG_KEEP = (b"IHDR", b"PLTE", b"tRNS", b"IDAT", b"IEND")


def open_png(path):
    """Mở ảnh texture. Vài PNG trong gói có khối chữ (zTXt) làm PIL từ chối: bỏ khối phụ, giữ phần ảnh."""
    try:
        return Image.open(path)
    except Exception:  # noqa: BLE001
        import io
        import struct

        data = open(path, "rb").read()
        if data[:8] != PNG_SIG:
            raise
        out, i = [data[:8]], 8
        while i + 8 <= len(data):
            n = struct.unpack(">I", data[i : i + 4])[0]
            kind = data[i + 4 : i + 8]
            if kind in PNG_KEEP:
                out.append(data[i : i + 12 + n])
            i += 12 + n
            if kind == b"IEND":
                break
        return Image.open(io.BytesIO(b"".join(out)))


def texture(src, max_side):
    img = open_png(src)
    if img.mode != "RGBA":
        img = img.convert("RGBA")
    s = max_side / max(img.size)
    if s < 1:
        img = img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.LANCZOS)
    return img


def build(folder, out, max_tex=512):
    frame = json.load(open(os.path.join(HERE, "head_frame.json")))
    origin = np.array(frame["origin"], np.float32)
    v, vt, groups = mesh3d.read_obj(obj_of(folder))
    base_v = np.load(os.path.join(HERE, ".models", "base_v.npy"))
    clo = glob.glob(os.path.join(folder, "*.mhclo"))
    fitted = mhclo.fit(clo[0], base_v, v) if clo else None
    if fitted is None or len(fitted) != len(v):
        raise SystemExit(f"{folder}: không gắn được tóc lên base mesh (mhclo không đọc được)")
    v = fitted
    faces = [f for fs in groups.values() for f in fs]
    b = mesh3d.Builder(v, vt)
    b.add(mesh3d.KIND_HAIR, faces)
    pos, uv, idx = b.arrays()
    pos = pos - origin
    nrm = mesh3d.normals(pos, idx)
    os.makedirs(out, exist_ok=True)
    full = os.path.join(out, "hair_full.h3d")
    if os.path.exists(full):
        os.remove(full)
    size = mesh3d.write_h3d(os.path.join(out, "hair.h3d"), pos, nrm, uv, idx, b.parts)
    thinned = None
    if size > MAX_MESH:
        # Mẫu cộng đồng dày lọn (tới hàng trăm nghìn tam giác): giữ bản đủ để dựng ảnh mặt trước (thử lên ảnh),
        # còn bản tải cho màn xem 3D thì bớt đều số lọn cho vừa cỡ tải.
        os.replace(os.path.join(out, "hair.h3d"), full)
        tris = len(idx) // 3
        target = int(tris * MAX_MESH * 0.9 / size)
        for _ in range(4):
            p2, uv2, idx2 = mesh3d.thin_cards(pos, uv, idx, target)
            size = mesh3d.write_h3d(os.path.join(out, "hair.h3d"), p2, mesh3d.normals(p2, idx2), uv2, idx2,
                                    [(mesh3d.KIND_HAIR, 0, len(idx2))])
            if size <= MAX_MESH:
                break
            target = int(target * MAX_MESH * 0.95 / size)
        thinned = {"keptTris": len(idx2) // 3, "of": tris}
    tex_src = mhmat_texture(folder)
    img = texture(tex_src, max_tex)
    img.save(os.path.join(out, "hair.webp"), "WEBP", quality=82, method=6)
    tsize = os.path.getsize(os.path.join(out, "hair.webp"))
    return {"verts": len(pos), "tris": len(idx) // 3, "meshKB": round(size / 1024, 1), "texKB": round(tsize / 1024, 1),
            "texture": os.path.basename(tex_src), "thinned": thinned, "bboxMin": pos.min(0).round(3).tolist(), "bboxMax": pos.max(0).round(3).tolist()}


if __name__ == "__main__":
    args = sys.argv[1:]
    tex = 512
    if "--tex" in args:
        i = args.index("--tex")
        tex = int(args[i + 1])
        del args[i : i + 2]
    print(json.dumps(build(args[0], args[1], tex)))
