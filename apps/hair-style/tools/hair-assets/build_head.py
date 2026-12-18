"""Dựng đầu mẫu trung tính (CC0, từ base.obj của MakeHuman) cho màn xem tóc 3D.

    python build_head.py <đường dẫn base.obj>

Ghi head.h3d vào assets của module hair-vision và in khung đầu (gốc, cao đầu) mà build_hair.py dùng lại.
"""
import json
import os
import sys

import numpy as np

import mesh3d

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "..", "modules", "hair-vision", "android", "src", "main", "assets")


def main(base_obj):
    v, vt, groups = mesh3d.read_obj(base_obj)
    os.makedirs(os.path.join(HERE, ".models"), exist_ok=True)
    np.save(os.path.join(HERE, ".models", "base_v.npy"), v)  # build_hair.py dùng để gắn tóc lên base mesh
    origin, head_h, eyes = mesh3d.head_frame(v, groups)
    # Giữ phần thân từ đỉnh đầu xuống tới giữa cổ: mặt nào có mọi đỉnh trên mức cắt.
    cut = eyes[0][1] - head_h * 0.95
    body = [f for f in groups["body"] if all(v[vi, 1] > cut for vi, _ in f)]
    b = mesh3d.Builder(v, None)
    b.add(mesh3d.KIND_SKIN, body)
    b.add(mesh3d.KIND_EYE, groups["helper-l-eye"] + groups["helper-r-eye"])
    pos, _, idx = b.arrays()
    pos = pos - origin
    nrm = mesh3d.normals(pos, idx)
    os.makedirs(OUT, exist_ok=True)
    size = mesh3d.write_h3d(os.path.join(OUT, "head.h3d"), pos, nrm, None, idx, b.parts)
    frame = {"origin": origin.tolist(), "headH": float(head_h), "cutY": float(cut - origin[1])}
    with open(os.path.join(HERE, "head_frame.json"), "w") as f:
        json.dump(frame, f, indent=1)
    print(f"head.h3d: {len(pos)} đỉnh, {len(idx) // 3} tam giác, {size / 1024:.1f} KB; khung {frame}")
    # Thân dài hơn (tới ngang ngực dưới), chỉ để che phần tóc dài nằm sau lưng khi dựng ảnh mặt trước (build_front.py).
    # Không đưa vào app.
    low = eyes[0][1] - head_h * 2.6
    torso = [f for f in groups["body"] if all(v[vi, 1] > low for vi, _ in f)]
    t = mesh3d.Builder(v, None)
    t.add(mesh3d.KIND_SKIN, torso)
    tpos, _, tidx = t.arrays()
    tpos = tpos - origin
    mesh3d.write_h3d(os.path.join(HERE, ".models", "torso.h3d"), tpos, mesh3d.normals(tpos, tidx), None, tidx, t.parts)


if __name__ == "__main__":
    main(sys.argv[1])
