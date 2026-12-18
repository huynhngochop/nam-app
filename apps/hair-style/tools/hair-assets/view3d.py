"""Xem trước đầu mẫu và một kiểu tóc 3D từ nhiều góc (ảnh PNG ghép ngang).

    python view3d.py <ra.png> [tóc.h3d] [màu hex]
"""
import os
import sys

import numpy as np
from PIL import Image

import mesh3d
import render3d

HERE = os.path.dirname(os.path.abspath(__file__))
HEAD = os.path.join(HERE, "..", "..", "modules", "hair-vision", "android", "src", "main", "assets", "head.h3d")


def load_hair(path):
    pos, nrm, uv, idx, parts = mesh3d.read_h3d(path)
    tex_path = path[: -len(".h3d")] + ".webp"
    tex = np.asarray(Image.open(tex_path).convert("RGBA"), np.float32) / 255
    return pos, nrm, uv, idx, tex


def render(yaw, hair=None, tint=None, size=360, ss=2):
    hp, hn, _, hi, parts = mesh3d.read_h3d(HEAD)
    rot = render3d.rot_y(yaw)
    w = size * ss
    c = render3d.Canvas(w, w, w / 3.4, (0, 0.05, 0), bg=(0.93, 0.93, 0.95))
    p, n = hp @ rot.T, hn @ rot.T
    for kind, start, count in parts:
        c.draw(p, n, None, hi[start : start + count], 1 if kind == mesh3d.KIND_SKIN else 3)
    if hair:
        pos, nrm, uv, idx, tex = hair
        c.draw(pos @ rot.T, nrm @ rot.T, uv, idx, 2, tex=tex, tint=tint)
    return render3d.to_image(c, ss).convert("RGB")


def main(out, hair_path=None, color=None):
    hair = load_hair(hair_path) if hair_path else None
    tint = None
    if color:
        tint = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    shots = [render(y, hair, tint) for y in (0, 45, 90, 180)]
    sheet = Image.new("RGB", (sum(s.width for s in shots), shots[0].height), "white")
    x = 0
    for s in shots:
        sheet.paste(s, (x, 0))
        x += s.width
    sheet.save(out)
    print(out)


if __name__ == "__main__":
    main(*sys.argv[1:])
