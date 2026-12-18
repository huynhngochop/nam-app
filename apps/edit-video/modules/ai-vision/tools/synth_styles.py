"""
Vẽ 3 ảnh phong cách tự tạo (không có bản quyền của ai khác): kính màu, pop art chấm tròn, sơn mài.
Dùng: python -I synth_styles.py <thư mục ra>
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

out = sys.argv[1]
rng = np.random.default_rng(7)
N = 512


def stained_glass():
    pts = rng.random((90, 2)) * N
    pal = np.array([[180, 30, 40], [30, 70, 170], [240, 190, 40], [40, 140, 70], [120, 40, 140], [230, 110, 30],
                    [60, 160, 200], [200, 60, 120]], dtype=np.float32)
    cols = pal[rng.integers(0, len(pal), len(pts))] * (0.75 + 0.35 * rng.random((len(pts), 1)))
    yy, xx = np.mgrid[0:N, 0:N]
    d = (xx[..., None] - pts[:, 0]) ** 2 + (yy[..., None] - pts[:, 1]) ** 2
    o = np.argsort(d, axis=2)
    a = o[..., 0]
    d1 = np.take_along_axis(d, o[..., :1], 2)[..., 0]
    d2 = np.take_along_axis(d, o[..., 1:2], 2)[..., 0]
    edge = (np.sqrt(d2) - np.sqrt(d1)) < 5
    img = cols[a]
    # Ánh sáng xuyên kính: sáng ở giữa mảnh, tối dần ra mép.
    shade = np.clip((np.sqrt(d2) - np.sqrt(d1)) / 40, 0, 1)[..., None]
    img = img * (0.7 + 0.5 * shade)
    noise = rng.normal(0, 10, (N, N, 1))
    img = np.clip(img + noise, 0, 255)
    img[edge] = [25, 22, 20]
    return Image.fromarray(img.astype(np.uint8))


def pop_art():
    # Mảng màu phẳng lớn, chấm tròn to thưa, viền đen dày.
    img = Image.new("RGB", (N, N), (255, 225, 0))
    dr = ImageDraw.Draw(img)
    cols = [(235, 40, 70), (30, 110, 230), (255, 225, 0), (250, 130, 180)]
    for _ in range(9):
        x0, y0 = rng.integers(-100, N, 2)
        w, h = rng.integers(140, 320, 2)
        dr.rectangle([x0, y0, x0 + w, y0 + h], fill=cols[int(rng.integers(0, 4))])
    step = 26
    for yy in range(0, N, step):
        for xx in range((yy // step % 2) * step // 2, N, step):
            if (xx // 128 + yy // 128) % 2 == 0:
                dr.ellipse([xx - 7, yy - 7, xx + 7, yy + 7], fill=(255, 255, 255))
    for _ in range(10):
        x1, y1, x2, y2 = rng.integers(0, N, 4)
        dr.line([x1, y1, x2, y2], fill=(10, 10, 10), width=12)
    return img


def ink():
    # Mực tàu trên giấy dó: nét cọ đen đậm nhạt trên nền giấy ngà.
    img = Image.new("RGB", (N, N), (238, 228, 205))
    dr = ImageDraw.Draw(img)
    for _ in range(70):
        x, y = rng.random(2) * N
        ang = rng.random() * np.pi
        L = rng.integers(40, 200)
        g = int(rng.integers(10, 110))
        wdt = int(rng.integers(2, 14))
        pts = []
        for t in np.linspace(0, 1, 12):
            pts.append((x + np.cos(ang) * L * t + np.sin(t * 6) * 6, y + np.sin(ang) * L * t))
        dr.line(pts, fill=(g, g, g), width=wdt, joint="curve")
    noise = rng.normal(0, 6, (N, N, 1))
    a = np.clip(np.asarray(img, np.float32) + noise, 0, 255).astype(np.uint8)
    return Image.fromarray(a).filter(ImageFilter.SMOOTH)


def lacquer():
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    base = np.zeros((N, N, 3), np.float32)
    base[:] = [35, 12, 10]
    # Dải đỏ son, mảng vàng lá, vỏ trứng nứt.
    f = np.sin(xx / 37.0 + np.sin(yy / 53.0) * 2.0) + np.cos(yy / 41.0 + np.sin(xx / 67.0) * 1.5)
    red = (f > 0.6)[..., None]
    base = np.where(red, np.array([150, 20, 18], np.float32), base)
    g = np.sin((xx + yy) / 29.0) * np.cos((xx - yy) / 47.0)
    gold = (g > 0.55)[..., None]
    tex = rng.normal(0, 18, (N, N, 1))
    base = np.where(gold, np.array([210, 160, 60], np.float32) + tex, base)
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    dr = ImageDraw.Draw(img)
    # Vỏ trứng: mảnh trắng ngà nhỏ.
    for _ in range(260):
        cx, cy = rng.integers(0, N, 2)
        if np.sin(cx / 23.0) * np.cos(cy / 31.0) < 0.4:
            continue
        r = rng.integers(3, 9)
        poly = [(cx + r * np.cos(t) * (0.7 + 0.5 * rng.random()), cy + r * np.sin(t) * (0.7 + 0.5 * rng.random()))
                for t in np.linspace(0, 2 * np.pi, 6, endpoint=False)]
        dr.polygon(poly, fill=(235, 225, 200))
    return img.filter(ImageFilter.SMOOTH)


stained_glass().save(out + "/stained_glass.png")
pop_art().save(out + "/pop_art.png")
ink().save(out + "/ink.png")
lacquer().save(out + "/lacquer.png")
print("ok")
