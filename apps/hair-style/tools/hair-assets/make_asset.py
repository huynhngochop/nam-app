"""Cắt tóc thật từ ảnh chân dung thành mẫu tóc cho app.

    python make_asset.py <ảnh chân dung> <mã kiểu tóc>   # một ảnh
    python make_asset.py --all                           # mọi ảnh trong src/<mã kiểu>.jpg|png|webp

Ra assets/hair/<mã>/hair.webp (tóc nền trong suốt), thumb.webp (ảnh nhỏ cho danh sách) và meta.json
(16 điểm viền mặt, 2 mắt, màu da, độ sáng tóc). Sau đó chạy `node build_registry.mjs` để app nhận mẫu mới.
"""
import os
import sys

import cv2
import numpy as np

from hairlib import HERE, Vision, control_points, luminance, save_json

APP = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(APP, "assets", "hair")
SRC = os.path.join(HERE, "src")
MAX_SIDE = 640
THUMB = 192


def refine_alpha(conf):
    a = np.clip((conf - 0.3) / 0.45, 0, 1)
    a = a * a * (3 - 2 * a)
    # Bỏ đốm lẻ: chỉ giữ các mảng tóc lớn.
    hard = (a > 0.5).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(hard, 8)
    if n > 1:
        big = stats[1:, cv2.CC_STAT_AREA].max()
        keep = np.zeros(n, bool)
        keep[1:] = stats[1:, cv2.CC_STAT_AREA] >= big * 0.04
        soft = cv2.dilate(keep[lab].astype(np.uint8), np.ones((9, 9), np.uint8))
        a = a * soft
    return a.astype(np.float32)


def decontaminate(rgb, a, r=6):
    """Mép tóc còn lẫn màu nền: lấy màu tóc lân cận (trung bình theo alpha) cho các điểm bán trong suốt."""
    f = rgb.astype(np.float32)
    k = (2 * r + 1, 2 * r + 1)
    num = cv2.blur(f * a[..., None], k)
    den = cv2.blur(a, k)[..., None] + 1e-4
    fg = num / den
    w = np.clip((0.95 - a) / 0.6, 0, 1)[..., None]
    return np.clip(f * (1 - w) + fg * w, 0, 255).astype(np.uint8)


def face_stats(rgb, a, face):
    h, w = a.shape
    poly = np.zeros((h, w), np.uint8)
    cv2.fillPoly(poly, [face["oval"].astype(np.int32)], 1)
    ey = face["eyes"][:, 1].mean()
    rows = np.arange(h)[:, None]
    region = (poly > 0) & (rows > ey) & (a < 0.1)
    skin = rgb[region]
    if len(skin) < 50:
        skin = rgb[(poly > 0) & (a < 0.1)]
    lum = luminance(skin.astype(np.float32))
    lo, hi = np.percentile(lum, [20, 80])
    skin = skin[(lum >= lo) & (lum <= hi)]
    hair = rgb[a > 0.8].astype(np.float32)
    return skin.mean(0), float(luminance(hair).mean()) if len(hair) else 0.15


def make(vision, path, sid):
    bgr = cv2.imread(path, cv2.IMREAD_COLOR)
    if bgr is None:
        raise SystemExit(f"Không đọc được {path}")
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    face = vision.face(rgb)
    if face is None:
        raise SystemExit(f"{sid}: không thấy khuôn mặt trong {path}")
    a = refine_alpha(vision.hair(rgb))
    if a.max() < 0.5:
        raise SystemExit(f"{sid}: không thấy tóc trong {path}")
    skin, hair_lum = face_stats(rgb, a, face)
    rgb = decontaminate(rgb, a)

    # Khung cắt: tóc + mặt, chừa lề.
    ys, xs = np.where(a > 0.02)
    ox, oy = face["oval"][:, 0], face["oval"][:, 1]
    x0, x1 = min(xs.min(), ox.min()), max(xs.max(), ox.max())
    y0, y1 = min(ys.min(), oy.min()), max(ys.max(), oy.max())
    m = 0.04 * max(x1 - x0, y1 - y0)
    x0, y0 = int(max(0, x0 - m)), int(max(0, y0 - m))
    x1, y1 = int(min(rgb.shape[1], x1 + m)), int(min(rgb.shape[0], y1 + m))
    crop = rgb[y0:y1, x0:x1]
    ca = a[y0:y1, x0:x1]
    s = min(1.0, MAX_SIDE / max(crop.shape[:2]))
    size = (max(1, round(crop.shape[1] * s)), max(1, round(crop.shape[0] * s)))
    crop = cv2.resize(crop, size, interpolation=cv2.INTER_AREA)
    ca = cv2.resize(ca, size, interpolation=cv2.INTER_AREA)
    off = np.array([x0, y0], float)
    oval = (face["oval"] - off) * s
    eyes = (face["eyes"] - off) * s
    if control_points(oval, eyes) is None:
        raise SystemExit(f"{sid}: viền mặt không đủ để khớp")

    d = os.path.join(OUT, sid)
    os.makedirs(d, exist_ok=True)
    bgra = np.dstack([cv2.cvtColor(crop, cv2.COLOR_RGB2BGR), np.round(ca * 255).astype(np.uint8)])
    cv2.imwrite(os.path.join(d, "hair.webp"), bgra, [cv2.IMWRITE_WEBP_QUALITY, 80])
    # Ảnh nhỏ cho danh sách: vuông, giữa là mặt và tóc (ảnh gốc, không cắt nền).
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    half = max(x1 - x0, y1 - y0) / 2
    tx0, ty0 = int(max(0, cx - half)), int(max(0, cy - half))
    thumb = cv2.cvtColor(rgb[ty0:int(cy + half), tx0:int(cx + half)], cv2.COLOR_RGB2BGR)
    thumb = cv2.resize(thumb, (THUMB, THUMB), interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(d, "thumb.webp"), thumb, [cv2.IMWRITE_WEBP_QUALITY, 72])
    save_json(
        os.path.join(d, "meta.json"),
        {
            "w": size[0],
            "h": size[1],
            "oval": np.round(oval, 1).tolist(),
            "eyes": np.round(eyes, 1).tolist(),
            "skin": np.round(skin, 1).tolist(),
            "hairLum": round(hair_lum, 4),
        },
    )
    kb = os.path.getsize(os.path.join(d, "hair.webp")) / 1024
    print(f"{sid}: {size[0]}×{size[1]}, hair.webp {kb:.0f} KB")


def main(argv):
    vision = Vision()
    if argv[:1] == ["--all"]:
        files = sorted(f for f in os.listdir(SRC) if f.lower().endswith((".jpg", ".jpeg", ".png", ".webp")))
        if not files:
            raise SystemExit(f"Chưa có ảnh nào trong {SRC}")
        for f in files:
            make(vision, os.path.join(SRC, f), os.path.splitext(f)[0])
    elif len(argv) == 2:
        make(vision, argv[0], argv[1])
    else:
        print(__doc__)
        raise SystemExit(2)


if __name__ == "__main__":
    main(sys.argv[1:])
