#!/usr/bin/env python3
"""
Vẽ bộ "ảnh mẫu" cho ô xem trước của mẫu video (Dựng Video). Ảnh tự vẽ bằng thuật toán (phong cảnh, bokeh, tiệc,
Tết...), không lấy ảnh của ai, nên không vướng bản quyền. Chạy lại khi muốn đổi bộ ảnh:

    python3 apps/edit-video/tools/demo-photos.py

Ghi ra apps/edit-video/assets/demo/<tên>.webp (540x960, WebP q72, ~20-40 KB mỗi ảnh).
"""
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter

W, H = 540, 960
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'demo')


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def vgrad(stops, w=W, h=H):
    """Dải màu dọc qua nhiều điểm [(vị trí 0..1, màu)]."""
    img = Image.new('RGB', (w, h))
    px = img.load()
    for y in range(h):
        t = y / (h - 1)
        for i in range(len(stops) - 1):
            p0, c0 = stops[i]
            p1, c1 = stops[i + 1]
            if p0 <= t <= p1:
                c = lerp(c0, c1, (t - p0) / max(1e-6, p1 - p0))
                break
        else:
            c = stops[-1][1]
        for x in range(w):
            px[x, y] = c
    return img


def glow(img, cx, cy, r, color, alpha=255, blur=None):
    """Đốm sáng mềm: chỉ làm mờ kênh alpha, màu giữ nguyên (không bị viền tối)."""
    a = Image.new('L', img.size, 0)
    ImageDraw.Draw(a).ellipse([cx - r, cy - r, cx + r, cy + r], fill=alpha)
    a = a.filter(ImageFilter.GaussianBlur(blur if blur is not None else r * 0.6))
    img.paste(Image.new('RGB', img.size, color), (0, 0), a)


def ridge(rnd, y0, amp, rough, n=9):
    """Đường núi bằng chia đôi trung điểm."""
    pts = [y0 + rnd.uniform(-amp, amp), y0 + rnd.uniform(-amp, amp)]
    a = amp
    for _ in range(n):
        nxt = []
        for i in range(len(pts) - 1):
            nxt += [pts[i], (pts[i] + pts[i + 1]) / 2 + rnd.uniform(-a, a)]
        nxt.append(pts[-1])
        pts = nxt
        a *= rough
    return [(i * W / (len(pts) - 1), y) for i, y in enumerate(pts)]


def mountains(img, rnd, layers):
    for y0, amp, color, haze in layers:
        poly = ridge(rnd, y0, amp, 0.55) + [(W, H), (0, H)]
        layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
        ImageDraw.Draw(layer).polygon(poly, fill=color + (255,))
        if haze:
            layer = layer.filter(ImageFilter.GaussianBlur(haze))
        img.paste(layer, (0, 0), layer)


def bokeh(img, rnd, n, colors, rmin, rmax, blur, alpha=(70, 170), area=(0, 0, W, H)):
    for _ in range(n):
        r = rnd.uniform(rmin, rmax)
        x = rnd.uniform(area[0], area[2])
        y = rnd.uniform(area[1], area[3])
        glow(img, x, y, r, rnd.choice(colors), int(rnd.uniform(*alpha)), blur)


def grain(img, rnd, amount=7):
    noise = Image.effect_noise(img.size, amount * 4).convert('RGB')
    return Image.blend(img, Image.merge('RGB', [noise] * 3 if noise.mode == 'L' else noise.split()), 0.035)


def vignette(img, strength=0.45):
    mask = Image.new('L', img.size, 0)
    d = ImageDraw.Draw(mask)
    d.ellipse([-W * 0.25, -H * 0.15, W * 1.25, H * 1.15], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(120))
    dark = Image.new('RGB', img.size, (0, 0, 0))
    return Image.composite(img, Image.blend(img, dark, strength), mask)


# ---------------------------------------------------------------------------------------------- cảnh


def sunset_sea(rnd):
    img = vgrad([(0, (44, 32, 92)), (0.32, (214, 92, 112)), (0.52, (255, 176, 104)), (0.56, (255, 196, 140)),
                 (0.6, (70, 60, 120)), (1, (18, 22, 58))])
    glow(img, W * 0.5, H * 0.53, 170, (255, 160, 90), 140, 90)
    glow(img, W * 0.5, H * 0.53, 62, (255, 236, 190), 255, 4)
    d = ImageDraw.Draw(img, 'RGBA')
    for i in range(70):
        y = H * 0.565 + (i ** 1.4) * 2.2
        if y > H:
            break
        w = rnd.uniform(20, 160) * (1 - i / 90)
        d.rectangle([W * 0.5 - w, y, W * 0.5 + w, y + 2 + i * 0.05], fill=(255, 200, 140, int(150 * (1 - i / 75))))
    mountains(img, rnd, [(H * 0.555, 10, (54, 40, 90), 2)])
    return img


def mountain_dawn(rnd):
    img = vgrad([(0, (120, 160, 220)), (0.45, (250, 206, 176)), (0.62, (255, 226, 200)), (1, (240, 220, 210))])
    glow(img, W * 0.68, H * 0.38, 54, (255, 244, 220), 255, 8)
    mountains(img, rnd, [(H * 0.48, 70, (164, 150, 190), 3), (H * 0.56, 60, (122, 112, 160), 2),
                         (H * 0.66, 50, (84, 80, 128), 1), (H * 0.78, 40, (46, 46, 84), 0)])
    return img


def night_city(rnd):
    img = vgrad([(0, (10, 12, 40)), (0.6, (40, 30, 90)), (1, (90, 40, 110))])
    bokeh(img, rnd, 55, [(255, 190, 90), (255, 120, 140), (120, 180, 255), (255, 230, 160)], 12, 42, 6)
    d = ImageDraw.Draw(img)
    x = 0
    while x < W:
        bw = rnd.uniform(36, 90)
        bh = rnd.uniform(H * 0.18, H * 0.45)
        d.rectangle([x, H - bh, x + bw, H], fill=(12, 12, 30))
        for wy in range(int(H - bh + 12), H - 10, 18):
            for wx in range(int(x + 6), int(x + bw - 8), 14):
                if rnd.random() < 0.38:
                    d.rectangle([wx, wy, wx + 6, wy + 8], fill=(255, 214, 140))
        x += bw + rnd.uniform(2, 10)
    return img


def beach_day(rnd):
    img = vgrad([(0, (64, 150, 230)), (0.45, (160, 214, 245)), (0.5, (60, 170, 200)), (0.66, (110, 210, 210)),
                 (0.7, (236, 214, 170)), (1, (222, 190, 140))])
    for _ in range(5):
        cx, cy = rnd.uniform(0, W), rnd.uniform(H * 0.08, H * 0.35)
        for k in range(5):
            glow(img, cx + k * 28 - 50, cy + rnd.uniform(-10, 10), rnd.uniform(26, 44), (255, 255, 255), 210, 14)
    d = ImageDraw.Draw(img, 'RGBA')
    for i in range(6):
        y = H * 0.66 + i * 7
        d.line([(0, y), (W, y + rnd.uniform(-6, 6))], fill=(255, 255, 255, 120), width=3)
    # Ô dù
    d.pieslice([W * 0.12, H * 0.66, W * 0.52, H * 0.78], 180, 360, fill=(240, 80, 90))
    d.line([(W * 0.32, H * 0.72), (W * 0.34, H * 0.84)], fill=(90, 70, 60), width=5)
    return img


def forest_mist(rnd):
    img = vgrad([(0, (200, 222, 214)), (0.5, (170, 204, 190)), (1, (60, 96, 80))])
    for k, (base, col, blur) in enumerate([(0.5, (130, 170, 150), 4), (0.62, (84, 128, 106), 2),
                                           (0.76, (44, 84, 64), 1), (0.9, (22, 52, 38), 0)]):
        layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        x = -20
        while x < W + 20:
            h = rnd.uniform(90, 190) * (1 + k * 0.3)
            w = h * 0.38
            y = H * base + rnd.uniform(-20, 20)
            d.polygon([(x, y), (x - w / 2, y + h), (x + w / 2, y + h)], fill=col + (255,))
            if y + h < H:
                d.rectangle([x - w / 2, y + h, x + w / 2, H], fill=col + (255,))
            x += w * rnd.uniform(0.45, 0.8)
        img.paste(layer.filter(ImageFilter.GaussianBlur(blur)), (0, 0), layer.filter(ImageFilter.GaussianBlur(blur)))
        glow(img, W / 2, H * (base + 0.05), 400, (230, 240, 236), 60, 60)
    return img


def starry(rnd):
    img = vgrad([(0, (6, 8, 26)), (0.7, (24, 30, 78)), (1, (46, 40, 96))])
    glow(img, W * 0.55, H * 0.3, 260, (120, 110, 200), 70, 110)
    d = ImageDraw.Draw(img)
    for _ in range(700):
        x, y = rnd.uniform(0, W), rnd.uniform(0, H * 0.8)
        b = int(rnd.uniform(140, 255))
        r = rnd.choice([0.6, 0.8, 1, 1.4, 2])
        d.ellipse([x - r, y - r, x + r, y + r], fill=(b, b, min(255, b + 20)))
    mountains(img, rnd, [(H * 0.8, 50, (10, 12, 26), 0)])
    return img


def flowers(rnd):
    img = vgrad([(0, (255, 226, 232)), (1, (250, 190, 205))])
    bokeh(img, rnd, 40, [(255, 255, 255), (255, 200, 220), (255, 240, 200)], 20, 70, 14, (60, 140))
    d = ImageDraw.Draw(img, 'RGBA')
    for _ in range(9):
        cx, cy = rnd.uniform(40, W - 40), rnd.uniform(H * 0.45, H - 40)
        r = rnd.uniform(36, 70)
        col = rnd.choice([(240, 90, 130), (255, 140, 170), (250, 120, 90), (255, 255, 255)])
        for k in range(6):
            a = k * math.pi / 3 + rnd.uniform(0, 0.3)
            px, py = cx + math.cos(a) * r * 0.55, cy + math.sin(a) * r * 0.55
            d.ellipse([px - r * 0.45, py - r * 0.45, px + r * 0.45, py + r * 0.45], fill=col + (230,))
        d.ellipse([cx - r * 0.25, cy - r * 0.25, cx + r * 0.25, cy + r * 0.25], fill=(255, 210, 90, 255))
    return img


def party(rnd):
    img = vgrad([(0, (40, 20, 70)), (1, (90, 30, 90))])
    bokeh(img, rnd, 30, [(255, 200, 80), (255, 120, 180), (120, 200, 255)], 14, 40, 8)
    d = ImageDraw.Draw(img, 'RGBA')
    for _ in range(5):  # bóng bay
        cx, cy = rnd.uniform(60, W - 60), rnd.uniform(H * 0.1, H * 0.45)
        col = rnd.choice([(255, 90, 120), (255, 200, 60), (90, 180, 255), (170, 110, 255)])
        d.line([(cx, cy + 70), (cx + rnd.uniform(-30, 30), cy + 300)], fill=(255, 255, 255, 140), width=2)
        d.ellipse([cx - 52, cy - 66, cx + 52, cy + 70], fill=col + (255,))
        d.ellipse([cx - 30, cy - 46, cx - 10, cy - 20], fill=(255, 255, 255, 120))
    for _ in range(160):  # giấy kim tuyến
        x, y = rnd.uniform(0, W), rnd.uniform(0, H)
        col = rnd.choice([(255, 220, 80), (255, 110, 160), (110, 220, 255), (180, 255, 140)])
        a = rnd.uniform(0, math.pi)
        dx, dy = math.cos(a) * 8, math.sin(a) * 8
        d.line([(x - dx, y - dy), (x + dx, y + dy)], fill=col + (230,), width=5)
    # bánh kem
    d.rectangle([W * 0.25, H * 0.72, W * 0.75, H * 0.88], fill=(255, 236, 220))
    d.rectangle([W * 0.25, H * 0.72, W * 0.75, H * 0.75], fill=(255, 120, 160))
    for k in range(5):
        x = W * (0.32 + k * 0.09)
        d.rectangle([x - 4, H * 0.66, x + 4, H * 0.72], fill=(140, 200, 255))
        glow(img, x, H * 0.65, 12, (255, 210, 120), 255, 5)
    return img


def tet(rnd):
    img = vgrad([(0, (150, 16, 24)), (1, (90, 6, 14))])
    bokeh(img, rnd, 40, [(255, 200, 80), (255, 140, 60)], 10, 34, 8)
    d = ImageDraw.Draw(img, 'RGBA')
    # cành mai/đào
    x, y = 0, H * 0.18
    for i in range(40):
        nx, ny = x + 14, y + rnd.uniform(-8, 10)
        d.line([(x, y), (nx, ny)], fill=(70, 30, 20, 255), width=6)
        if rnd.random() < 0.6:
            col = rnd.choice([(255, 200, 40), (255, 160, 190)])
            for k in range(5):
                a = k * 2 * math.pi / 5
                d.ellipse([nx + math.cos(a) * 9 - 7, ny + math.sin(a) * 9 - 7 - 10, nx + math.cos(a) * 9 + 7,
                           ny + math.sin(a) * 9 + 7 - 10], fill=col + (255,))
        x, y = nx, ny
    for k, cx in enumerate([W * 0.28, W * 0.72]):  # đèn lồng
        cy = H * (0.5 + k * 0.08)
        d.line([(cx, H * 0.3), (cx, cy - 70)], fill=(255, 200, 80, 255), width=3)
        glow(img, cx, cy, 120, (255, 80, 40), 110, 50)
        d.ellipse([cx - 70, cy - 70, cx + 70, cy + 70], fill=(225, 30, 30, 255))
        for j in range(-2, 3):
            d.arc([cx - 70 + abs(j) * 18, cy - 70, cx + 70 - abs(j) * 18, cy + 70], 270, 90, fill=(255, 190, 70), width=2)
        d.rectangle([cx - 26, cy - 80, cx + 26, cy - 66], fill=(255, 200, 70))
        d.rectangle([cx - 26, cy + 66, cx + 26, cy + 80], fill=(255, 200, 70))
        for t in range(8):
            d.line([(cx - 14 + t * 4, cy + 80), (cx - 14 + t * 4, cy + 130)], fill=(255, 190, 60), width=2)
    return img


def wedding(rnd):
    img = vgrad([(0, (252, 240, 232)), (1, (236, 206, 200))])
    bokeh(img, rnd, 45, [(255, 255, 255), (255, 220, 200), (250, 210, 160)], 18, 60, 12, (70, 160))
    d = ImageDraw.Draw(img, 'RGBA')
    for k, (cx, col) in enumerate([(W * 0.44, (214, 170, 90)), (W * 0.56, (230, 196, 130))]):
        cy = H * 0.55
        d.ellipse([cx - 60, cy - 60, cx + 60, cy + 60], outline=col + (255,), width=12)
    glow(img, W * 0.44, H * 0.55 - 62, 10, (255, 255, 255), 255, 3)
    return img


def food(rnd):
    img = Image.new('RGB', (W, H), (120, 80, 50))
    d = ImageDraw.Draw(img, 'RGBA')
    for y in range(0, H, 40):  # mặt gỗ
        c = rnd.randint(-14, 14)
        d.rectangle([0, y, W, y + 38], fill=(132 + c, 88 + c, 56 + c))
        for _ in range(6):
            x = rnd.uniform(0, W)
            d.line([(x, y + rnd.uniform(4, 34)), (x + rnd.uniform(40, 160), y + rnd.uniform(4, 34))],
                   fill=(90, 56, 34, 70), width=2)
    cx, cy, r = W * 0.5, H * 0.5, 200
    glow(img, cx + 10, cy + 16, r + 10, (0, 0, 0), 120, 20)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(245, 245, 240))
    d.ellipse([cx - r * 0.82, cy - r * 0.82, cx + r * 0.82, cy + r * 0.82], fill=(196, 120, 60))
    for _ in range(26):  # rau, thịt
        x, y = cx + rnd.uniform(-120, 120), cy + rnd.uniform(-120, 120)
        if (x - cx) ** 2 + (y - cy) ** 2 > 130 ** 2:
            continue
        col = rnd.choice([(80, 170, 70), (120, 200, 90), (150, 70, 50), (240, 230, 200), (220, 60, 40)])
        rr = rnd.uniform(10, 26)
        d.ellipse([x - rr, y - rr * 0.6, x + rr, y + rr * 0.6], fill=col + (255,))
    d.line([(W * 0.82, H * 0.18), (W * 0.62, H * 0.82)], fill=(60, 36, 20), width=10)
    d.line([(W * 0.9, H * 0.2), (W * 0.7, H * 0.84)], fill=(60, 36, 20), width=10)
    return img


def aurora(rnd):
    img = vgrad([(0, (4, 10, 30)), (1, (16, 40, 60))])
    for k in range(4):
        layer = Image.new('RGBA', img.size, (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        col = rnd.choice([(80, 255, 170), (120, 220, 255), (170, 120, 255)])
        pts = []
        for i in range(0, W + 40, 40):
            pts.append((i, H * (0.25 + 0.08 * k) + math.sin(i / 90 + k) * 60))
        for x, y in pts:
            d.rectangle([x - 22, y, x + 22, y + rnd.uniform(160, 300)], fill=col + (90,))
        img.paste(layer.filter(ImageFilter.GaussianBlur(28)), (0, 0), layer.filter(ImageFilter.GaussianBlur(28)))
    starsd = ImageDraw.Draw(img)
    for _ in range(250):
        x, y = rnd.uniform(0, W), rnd.uniform(0, H * 0.7)
        starsd.point((x, y), fill=(230, 240, 255))
    mountains(img, rnd, [(H * 0.78, 40, (8, 16, 22), 0)])
    return img


def desert(rnd):
    img = vgrad([(0, (255, 170, 110)), (0.4, (255, 214, 160)), (1, (255, 230, 190))])
    glow(img, W * 0.3, H * 0.3, 60, (255, 250, 230), 255, 10)
    mountains(img, rnd, [(H * 0.55, 40, (230, 150, 90), 1), (H * 0.66, 50, (210, 120, 70), 1),
                         (H * 0.8, 40, (180, 96, 56), 0)])
    return img


def lake(rnd):
    top = mountain_dawn(rnd).crop((0, 0, W, H // 2 + 60)).resize((W, H // 2))
    img = Image.new('RGB', (W, H))
    img.paste(top, (0, 0))
    refl = top.transpose(Image.FLIP_TOP_BOTTOM).filter(ImageFilter.GaussianBlur(3))
    refl = Image.blend(refl, Image.new('RGB', refl.size, (40, 60, 110)), 0.3)
    img.paste(refl, (0, H // 2))
    d = ImageDraw.Draw(img, 'RGBA')
    for i in range(40):
        y = H // 2 + i * 12
        d.line([(rnd.uniform(0, W * 0.4), y), (rnd.uniform(W * 0.6, W), y)], fill=(255, 255, 255, 30), width=2)
    return img


def studio(rnd):
    img = vgrad([(0, (230, 226, 240)), (0.7, (206, 200, 226)), (1, (180, 172, 206))])
    glow(img, W * 0.5, H * 0.35, 260, (255, 255, 255), 160, 100)
    d = ImageDraw.Draw(img, 'RGBA')
    d.ellipse([W * 0.12, H * 0.74, W * 0.88, H * 0.84], fill=(150, 140, 180, 255))
    d.rectangle([W * 0.12, H * 0.62, W * 0.88, H * 0.79], fill=(240, 236, 248, 255))
    d.ellipse([W * 0.12, H * 0.57, W * 0.88, H * 0.67], fill=(255, 255, 255, 255))
    # hộp sản phẩm
    d.polygon([(W * 0.36, H * 0.42), (W * 0.64, H * 0.42), (W * 0.64, H * 0.62), (W * 0.36, H * 0.62)],
              fill=(255, 120, 100))
    d.polygon([(W * 0.36, H * 0.42), (W * 0.46, H * 0.37), (W * 0.74, H * 0.37), (W * 0.64, H * 0.42)],
              fill=(255, 160, 140))
    d.polygon([(W * 0.64, H * 0.42), (W * 0.74, H * 0.37), (W * 0.74, H * 0.57), (W * 0.64, H * 0.62)],
              fill=(220, 90, 80))
    return img


def pets(rnd):
    img = vgrad([(0, (255, 236, 200)), (1, (255, 206, 160))])
    d = ImageDraw.Draw(img, 'RGBA')
    for _ in range(14):  # dấu chân
        x, y = rnd.uniform(30, W - 30), rnd.uniform(30, H - 30)
        s = rnd.uniform(0.6, 1.2)
        col = (230, 150, 90, 120)
        d.ellipse([x - 18 * s, y - 14 * s, x + 18 * s, y + 16 * s], fill=col)
        for k in range(4):
            a = math.pi * (1.15 + k * 0.23)
            px, py = x + math.cos(a) * 26 * s, y + math.sin(a) * 26 * s
            d.ellipse([px - 8 * s, py - 9 * s, px + 8 * s, py + 9 * s], fill=col)
    # mèo
    cx, cy = W * 0.5, H * 0.62
    body = (70, 60, 70)
    d.ellipse([cx - 130, cy - 40, cx + 130, cy + 220], fill=body)
    d.ellipse([cx - 95, cy - 190, cx + 95, cy], fill=body)
    d.polygon([(cx - 90, cy - 140), (cx - 70, cy - 240), (cx - 20, cy - 175)], fill=body)
    d.polygon([(cx + 90, cy - 140), (cx + 70, cy - 240), (cx + 20, cy - 175)], fill=body)
    for sx in (-38, 38):
        d.ellipse([cx + sx - 16, cy - 120, cx + sx + 16, cy - 84], fill=(250, 220, 90))
        d.ellipse([cx + sx - 5, cy - 116, cx + sx + 5, cy - 88], fill=(20, 20, 20))
    d.polygon([(cx - 10, cy - 70), (cx + 10, cy - 70), (cx, cy - 58)], fill=(255, 150, 160))
    return img


SCENES = {
    'sunset-sea': sunset_sea,
    'mountain-dawn': mountain_dawn,
    'night-city': night_city,
    'beach-day': beach_day,
    'forest-mist': forest_mist,
    'starry': starry,
    'flowers': flowers,
    'party': party,
    'tet': tet,
    'wedding': wedding,
    'food': food,
    'aurora': aurora,
    'desert': desert,
    'lake': lake,
    'studio': studio,
    'pets': pets,
}


def main():
    os.makedirs(OUT, exist_ok=True)
    total = 0
    for i, (name, fn) in enumerate(SCENES.items()):
        rnd = random.Random(1000 + i)
        img = fn(rnd)
        img = vignette(img, 0.35)
        img = grain(img, rnd)
        path = os.path.join(OUT, name + '.webp')
        img.save(path, 'WEBP', quality=72, method=6)
        size = os.path.getsize(path)
        total += size
        print(f'{name}: {size // 1024} KB')
    print(f'tổng: {total // 1024} KB')


if __name__ == '__main__':
    main()
