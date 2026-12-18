"""Dựng ảnh mặt trước của tóc 3D làm mẫu thử lên ảnh chân dung (2D), cùng một khung hình cho mọi kiểu.

Đầu mẫu trung tính được dựng một lần ở cùng khung hình, rồi MediaPipe tìm viền mặt và hai mắt trên ảnh đó: các điểm
này (front_meta.json) dùng chung cho mọi kiểu vì camera không đổi. Mỗi kiểu chỉ khác ảnh tóc và độ sáng tóc.

    python build_front.py head                      ghi front_meta.json (viền mặt, mắt, màu da của đầu mẫu)
    python build_front.py hair <hair.h3d> <ra_thư_mục>   ghi front.webp (tóc, nền trong) và thumb.webp (đầu + tóc)

Tóc được nhuộm về nâu đen tự nhiên theo độ sáng của texture, để kiểu nào cũng ra màu tóc thật (texture gốc có kiểu
xanh lá, hồng); app đổi màu sau bằng hairLum.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

import mesh3d
import render3d

HERE = os.path.dirname(os.path.abspath(__file__))
HEAD = os.path.join(HERE, "..", "..", "modules", "hair-vision", "android", "src", "main", "assets", "head.h3d")
META = os.path.join(HERE, "front_meta.json")

# Khung hình chung: đơn vị của mesh (gốc ở tâm đầu, y lên). Đủ rộng cho tóc dài tới vai.
W, H = 480, 600
SPAN_W = 4.6
CENTER = (0.0, -0.55, 0.0)
SS = 2
NATURAL = (0.23, 0.165, 0.125)  # nâu đen
BG = (0.93, 0.92, 0.91)


def canvas(bg=None):
    return render3d.Canvas(W * SS, H * SS, W * SS / SPAN_W, CENTER, bg=bg)


TORSO = os.path.join(HERE, ".models", "torso.h3d")


def draw_head(c, torso=False):
    hp, hn, _, hi, parts = mesh3d.read_h3d(HEAD)
    for kind, start, count in parts:
        c.draw(hp, hn, None, hi[start : start + count], 1 if kind == mesh3d.KIND_SKIN else 3)
    if torso:
        # Thân dài hơn để che tóc dài sau lưng (build_head.py ghi .models/torso.h3d).
        tp, tn, _, ti, _ = mesh3d.read_h3d(TORSO)
        c.draw(tp, tn, None, ti, 1)


def load_hair(path):
    pos, nrm, uv, idx, _ = mesh3d.read_h3d(path)
    tex_path = path[: -len(".h3d")] + ".webp"
    if not os.path.exists(tex_path):  # hair_full.h3d dùng chung texture hair.webp
        tex_path = os.path.join(os.path.dirname(path), "hair.webp")
    tex = np.asarray(Image.open(tex_path).convert("RGBA"), np.float32) / 255
    return pos, nrm, uv, idx, tex


def _half_width(v, y, z_min=0.55, band=0.05):
    sel = v[(np.abs(v[:, 1] - y) < band) & (v[:, 2] > z_min)]
    return float(np.abs(sel[:, 0]).max()) if len(sel) else 0.0


def head_meta():
    """Viền mặt (36 điểm) và hai mắt của đầu mẫu theo cùng quy ước với MediaPipe FACE_OVAL.

    Tính từ hình học của đầu: hai bên lấy mép má phía trước tai (bỏ tai), đáy là cằm, đỉnh là giữa trán theo tỉ lệ
    ba phần khuôn mặt (từ mắt lên trán bằng khoảng 0,7 lần từ mắt xuống cằm), phần trán bo tròn như elip.
    """
    hp, hn, _, hi, parts = mesh3d.read_h3d(HEAD)
    skin = [p for p in parts if p[0] == mesh3d.KIND_SKIN][0]
    v = hp[np.unique(hi[skin[1] : skin[1] + skin[2]])]
    eye_ids = np.unique(np.concatenate([hi[s : s + c] for k, s, c in parts if k == mesh3d.KIND_EYE]))
    ev = hp[eye_ids]
    eyes = [ev[ev[:, 0] < 0].mean(0), ev[ev[:, 0] >= 0].mean(0)]
    eye_y = float((eyes[0][1] + eyes[1][1]) / 2)
    # Cằm: điểm thấp nhất của mặt trước ở giữa.
    front_mid = v[(np.abs(v[:, 0]) < 0.08) & (v[:, 2] > 0.9)]
    chin = float(front_mid[:, 1].min())
    top = eye_y + 0.7 * (eye_y - chin)
    y0 = eye_y + 0.2
    w0 = _half_width(v, y0)
    right = []
    for i in range(10):  # trán: cung elip từ đỉnh xuống y0
        th = (i / 10) * (np.pi / 2)
        right.append((w0 * np.sin(th), y0 + (top - y0) * np.cos(th)))
    for i in range(8):  # má và hàm: theo mép mặt thật
        y = y0 - (y0 - chin) * (i / 8)
        right.append((_half_width(v, y), y))
    pts = right + [(0.0, chin)] + [(-x, y) for x, y in reversed(right[1:])]
    scale = W / SPAN_W

    def px(x, y):
        return [round(float((x - CENTER[0]) * scale + W / 2), 1), round(float(-(y - CENTER[1]) * scale + H / 2), 1)]

    c = canvas(bg=BG)
    draw_head(c)
    img = render3d.to_image(c, SS).convert("RGB")
    rgb = np.asarray(img).astype(np.float32)
    ex = [px(e[0], e[1]) for e in eyes]
    # Màu da: vùng má dưới mắt.
    cy = int(ex[0][1] + 0.35 * scale)
    patch = np.concatenate(
        [rgb[cy - 4 : cy + 4, int(e[0]) - 4 : int(e[0]) + 4].reshape(-1, 3) for e in ex]
    )
    meta = {
        "w": W,
        "h": H,
        "oval": [px(x, y) for x, y in pts],
        "eyes": ex,
        "skin": [int(round(float(k))) for k in patch.mean(0)],
    }
    json.dump(meta, open(META, "w"))
    os.makedirs(os.path.join(HERE, ".models"), exist_ok=True)
    from PIL import ImageDraw

    d = ImageDraw.Draw(img)
    d.line([tuple(p) for p in meta["oval"]] + [tuple(meta["oval"][0])], fill=(255, 0, 0), width=2)
    for e in ex:
        d.ellipse([e[0] - 4, e[1] - 4, e[0] + 4, e[1] + 4], outline=(0, 0, 255), width=2)
    img.save(os.path.join(HERE, ".models", "front_head.png"))
    print("front_meta.json:", len(meta["oval"]), "điểm viền mặt, mắt", ex, "da", meta["skin"])


def hair_front(h3d, out):
    os.makedirs(out, exist_ok=True)
    hair = load_hair(h3d)
    pos, nrm, uv, idx, tex = hair
    # Ảnh tóc: dựng cả đầu để che phần tóc nằm sau mặt, rồi chỉ giữ điểm ảnh là tóc.
    c = canvas()
    draw_head(c, torso=True)
    c.draw(pos, nrm, uv, idx, 2, tex=tex, tint=NATURAL)
    hair_mask = (c.mask == 2).astype(np.float32)
    rgb = np.clip(c.rgb, 0, 1)
    rgba = np.dstack([rgb, hair_mask])
    img = Image.fromarray((rgba * 255).astype(np.uint8), "RGBA").resize((W, H), Image.LANCZOS)
    a = np.asarray(img)[..., 3] > 8
    lum = float((np.asarray(img)[..., :3][a] / 255.0 @ np.array([0.299, 0.587, 0.114])).mean()) if a.any() else 0.2
    img.save(os.path.join(out, "front.webp"), "WEBP", quality=80, method=6)
    # Ảnh nhỏ: đầu mẫu + tóc, cắt vuông quanh đầu.
    t = canvas(bg=BG)
    draw_head(t, torso=True)
    t.draw(pos, nrm, uv, idx, 2, tex=tex, tint=NATURAL)
    full = render3d.to_image(t, SS).convert("RGB")
    side = int(W * 0.86)
    x0 = (W - side) // 2
    y0 = int(H * 0.06)
    thumb = full.crop((x0, y0, x0 + side, y0 + side)).resize((160, 160), Image.LANCZOS)
    thumb.save(os.path.join(out, "thumb.webp"), "WEBP", quality=72, method=6)
    full.save(os.path.join(out, "preview.png"))
    info = {
        "hairLum": round(lum, 3),
        "frontKB": round(os.path.getsize(os.path.join(out, "front.webp")) / 1024, 1),
        "thumbKB": round(os.path.getsize(os.path.join(out, "thumb.webp")) / 1024, 1),
    }
    json.dump(info, open(os.path.join(out, "front.json"), "w"))
    return info


if __name__ == "__main__":
    if sys.argv[1] == "head":
        head_meta()
    else:
        print(hair_front(sys.argv[2], sys.argv[3]))
