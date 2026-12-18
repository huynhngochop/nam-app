"""Đọc file .mhclo (cách MakeHuman gắn quần áo, tóc lên mesh gốc) và tính lại vị trí đỉnh tóc trên base.obj.

Dạng tỉ lệ (x_scale, y_scale, z_scale): đỉnh = Σ wᵢ·V[iᵢ] + d ⊙ s, với s trục = |V[a]-V[b]| trên trục đó / mẫu số.
Dạng một chỉ số: đỉnh trùng V[i]. Dạng shear (l_shear_*, r_shear_*) không tính lại: dùng vị trí trong file .obj.
"""
import numpy as np


def parse(path):
    scales, verts, delete, mode = {}, [], [], None
    for raw in open(path, encoding="utf-8", errors="replace"):
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        parts = line.split()
        if parts[0] in ("x_scale", "y_scale", "z_scale"):
            scales[parts[0][0]] = (int(parts[1]), int(parts[2]), float(parts[3]))
            continue
        if parts[0] in ("verts", "delete_verts"):
            mode = parts[0]
            continue
        if mode == "verts" and (parts[0][0].isdigit() or parts[0][0] == "-"):
            verts.append([float(x) for x in parts])
            continue
        if mode == "delete_verts" and parts[0][0].isdigit():
            for tok in parts:
                if "-" in tok:
                    a, b = tok.split("-")
                    delete.extend(range(int(a), int(b) + 1))
                else:
                    delete.append(int(tok))
            continue
        # Từ khoá khác (material, z_depth...) không đóng phần dữ liệu đang đọc.
    return scales, verts, delete


def shear(path):
    """Các dòng l_shear_x/y/z: (đỉnh a, đỉnh b, toạ độ cũ của a, toạ độ cũ của b) theo từng trục."""
    out = {}
    for raw in open(path, encoding="utf-8", errors="replace"):
        parts = raw.split("#", 1)[0].split()
        if len(parts) == 5 and parts[0] in ("l_shear_x", "l_shear_y", "l_shear_z"):
            out[parts[0][-1]] = (int(parts[1]), int(parts[2]), float(parts[3]), float(parts[4]))
    return out if set(out) == {"x", "y", "z"} else None


def fit(path, base_v, obj_v=None):
    """Vị trí đỉnh tóc trên base mesh hiện tại, hoặc None nếu không tính lại được.

    Dạng shear: file .obj được dựng trên base mesh cũ; mỗi trục ánh xạ tuyến tính toạ độ cũ của hai đỉnh mốc sang
    toạ độ hiện tại của chúng.
    """
    sh = shear(path)
    if sh is not None and obj_v is not None:
        out = obj_v.copy()
        for k, c in enumerate("xyz"):
            a, b, xa, xb = sh[c]
            ya, yb = base_v[a, k], base_v[b, k]
            out[:, k] = ya + (obj_v[:, k] - xa) * (ya - yb) / (xa - xb)
        return out
    scales, verts, _ = parse(path)
    if set(scales) != {"x", "y", "z"} or not verts:
        return None
    s = np.array([abs(base_v[a, k] - base_v[b, k]) / den for k, (a, b, den) in enumerate(scales[c] for c in "xyz")],
                 np.float32)
    out = np.zeros((len(verts), 3), np.float32)
    for i, row in enumerate(verts):
        if len(row) == 1:
            out[i] = base_v[int(row[0])]
        else:
            i0, i1, i2, w0, w1, w2, d0, d1, d2 = row[:9]
            out[i] = (w0 * base_v[int(i0)] + w1 * base_v[int(i1)] + w2 * base_v[int(i2)]
                      + np.array([d0, d1, d2], np.float32) * s)
    return out
