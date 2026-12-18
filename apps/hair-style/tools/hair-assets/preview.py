"""Xem trước mẫu tóc trên một ảnh mặt, bằng đúng các bước app làm (bản Python của Render.kt).

    python preview.py <ảnh mặt> <mã kiểu> [màu #rrggbb] [ra.jpg]

Dùng để duyệt mẫu tóc mới trước khi đưa vào app, và để chụp ảnh trước/sau.
"""
import json
import os
import sys

import cv2
import numpy as np

from hairlib import Vision, control_points, luminance, tps_eval, tps_fit

APP = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
GRID = 24


def push_pull_fill(img, known):
    """Lấp vùng chưa biết bằng nội suy kim tự tháp (push-pull). img float32 HxWx3, known 0..1 HxW."""
    levels = []
    c = img * known[..., None]
    w = known.copy()
    while True:
        levels.append((c, w))
        if min(w.shape) <= 2:
            break
        h2, w2 = (w.shape[0] + 1) // 2, (w.shape[1] + 1) // 2
        c = cv2.resize(c, (w2, h2), interpolation=cv2.INTER_AREA) * 4
        w = cv2.resize(w, (w2, h2), interpolation=cv2.INTER_AREA) * 4
        cc = c / np.maximum(w, 1e-6)[..., None]
        w = np.minimum(w, 1.0)
        c = cc * w[..., None]
    c, w = levels[-1]
    col = c / np.maximum(w, 1e-6)[..., None]
    for c, w in reversed(levels[:-1]):
        up = cv2.resize(col, (w.shape[1], w.shape[0]), interpolation=cv2.INTER_LINEAR)
        own = c / np.maximum(w, 1e-6)[..., None]
        ww = np.clip(w, 0, 1)[..., None]
        col = own * ww + up * (1 - ww)
    return col


def hide_hair(rgb, hair, work=480):
    h, w = hair.shape
    s = min(1.0, work / max(h, w))
    small = cv2.resize(rgb, (max(1, int(w * s)), max(1, int(h * s))), interpolation=cv2.INTER_AREA).astype(np.float32)
    hs = cv2.resize(hair, (small.shape[1], small.shape[0]), interpolation=cv2.INTER_AREA)
    grow = cv2.dilate((hs > 0.25).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32)
    filled = push_pull_fill(small, 1 - grow)
    filled = cv2.resize(filled, (w, h), interpolation=cv2.INTER_LINEAR)
    k = cv2.GaussianBlur(np.maximum(hair, cv2.resize(grow, (w, h)) * 0.999), (0, 0), max(1.0, 3 / s))
    k = np.clip(k * 1.4, 0, 1)[..., None]
    return np.clip(rgb * (1 - k) + filled * k, 0, 255)


def recolor(rgb, a, target, base_lum, strength=0.85):
    """Giống Recolor.kt / recolorPixel."""
    t = np.array(target, np.float32)
    lt = max(0.02, float(luminance(t)))
    base = max(0.04, base_lum)
    k = np.minimum(luminance(rgb) / base, 4.0)
    ln = k * lt / (1 + (k - 1) * lt)
    sc = (ln / lt)[..., None]
    m = (a * strength)[..., None]
    return rgb + (np.minimum(255, t * sc) - rgb) * m


def render(rgb, hair_mask, face, meta, hair_rgba, color=None):
    h, w = rgb.shape[:2]
    out = hide_hair(rgb.astype(np.float32), hair_mask)

    src = control_points(np.array(meta["oval"]), np.array(meta["eyes"]))
    dst = control_points(face["oval"], face["eyes"])
    t = tps_fit(src, dst)
    # Lưới 32×32 trên mẫu tóc → vị trí trên ảnh (đúng như drawBitmapMesh ở Render.kt).
    aw, ah = meta["w"], meta["h"]
    gx, gy = np.meshgrid(np.linspace(0, aw, GRID + 1), np.linspace(0, ah, GRID + 1))
    verts = tps_eval(t, np.stack([gx.ravel(), gy.ravel()], -1)).reshape(GRID + 1, GRID + 1, 2)
    layer = np.zeros((h, w, 4), np.float32)
    src_img = hair_rgba.astype(np.float32)
    for j in range(GRID):
        for i in range(GRID):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            s_quad = np.float32([[gx[b, a], gy[b, a]] for a, b in q])
            d_quad = np.float32([verts[b, a] for a, b in q])
            for tri in ((0, 1, 2), (0, 2, 3)):
                st, dt = s_quad[list(tri)], d_quad[list(tri)]
                x0, y0 = np.floor(dt.min(0)).astype(int)
                x1, y1 = np.ceil(dt.max(0)).astype(int)
                x0, y0 = max(x0, 0), max(y0, 0)
                x1, y1 = min(x1, w), min(y1, h)
                if x1 <= x0 or y1 <= y0:
                    continue
                M = cv2.getAffineTransform(st, dt - np.float32([x0, y0]))
                patch = cv2.warpAffine(src_img, M, (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR,
                                       borderMode=cv2.BORDER_CONSTANT, borderValue=0)
                tm = np.zeros((y1 - y0, x1 - x0), np.uint8)
                cv2.fillConvexPoly(tm, np.round(dt - [x0, y0]).astype(np.int32), 1)
                sel = tm > 0
                layer[y0:y1, x0:x1][sel] = patch[sel]
    a = layer[..., 3] / 255.0
    hair_rgb = layer[..., :3]

    # Ánh sáng: theo tỉ lệ màu da ảnh người dùng / ảnh mẫu.
    user_skin = face_skin(rgb, hair_mask, face)
    gain = np.clip(user_skin / np.maximum(np.array(meta["skin"]), 1), 0.55, 1.6)
    lum_gain = float(luminance(gain * 255))
    gain = lum_gain + (gain - lum_gain) * 0.5
    hair_rgb = np.clip(hair_rgb * gain, 0, 255)
    if color is not None:
        hair_rgb = recolor(hair_rgb, (a > 0).astype(np.float32), color, meta["hairLum"] * float(np.mean(gain)))

    # Bóng mờ dưới mép tóc.
    sh = cv2.GaussianBlur(a, (0, 0), max(2.0, w * 0.006))
    dy = int(max(1, h * 0.004))
    sh = np.roll(sh, dy, 0) * 0.3
    out = out * (1 - sh[..., None])
    out = out * (1 - a[..., None]) + hair_rgb * a[..., None]
    return np.clip(out, 0, 255).astype(np.uint8)


def face_skin(rgb, hair, face):
    h, w = hair.shape
    poly = np.zeros((h, w), np.uint8)
    cv2.fillPoly(poly, [face["oval"].astype(np.int32)], 1)
    ey = face["eyes"][:, 1].mean()
    region = (poly > 0) & (np.arange(h)[:, None] > ey) & (hair < 0.1)
    px = rgb[region].astype(np.float32)
    lum = luminance(px)
    lo, hi = np.percentile(lum, [20, 80])
    return px[(lum >= lo) & (lum <= hi)].mean(0)


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        raise SystemExit(2)
    photo, sid = argv[0], argv[1]
    color = None
    if len(argv) > 2 and argv[2].startswith("#"):
        hx = argv[2][1:]
        color = [int(hx[i:i + 2], 16) for i in (0, 2, 4)]
    out = argv[3] if len(argv) > 3 else f"preview-{sid}.jpg"
    d = os.path.join(APP, "assets", "hair", sid)
    meta = json.load(open(os.path.join(d, "meta.json"), encoding="utf-8"))
    hair_rgba = cv2.cvtColor(cv2.imread(os.path.join(d, "hair.webp"), cv2.IMREAD_UNCHANGED), cv2.COLOR_BGRA2RGBA)
    rgb = cv2.cvtColor(cv2.imread(photo), cv2.COLOR_BGR2RGB)
    v = Vision()
    face = v.face(rgb)
    if face is None:
        raise SystemExit("Không thấy khuôn mặt")
    res = render(rgb, v.hair(rgb), face, meta, hair_rgba, color)
    cv2.imwrite(out, cv2.cvtColor(res, cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 90])
    print(out)


if __name__ == "__main__":
    main(sys.argv[1:])
