"""
Sinh 40 bộ lọc màu kiểu phim (LUT 3D) cho app edit video, không dùng ảnh hay LUT của ai khác.

Định dạng theo hợp đồng bộ máy (src/engine/types.ts, Filter.lut): ảnh dải ngang PNG rộng N*N, cao N; ô màu (r, g, b)
nằm ở x = b*N + r, y = g. N = 32 (ảnh 1024×32, mỗi file khoảng 10 KB, cả bộ khoảng 384 KB): shader nội suy tuyến tính
theo r, g (mẫu GPU) và theo b (tự trộn hai ô) nên chuyển màu mịn, không thấy bậc.

Chạy (từ gốc repo, cần Python 3 + numpy + Pillow):
    python3 -I apps/edit-video/assets/luts/gen_luts.py
Kết quả: assets/luts/<mã>.png và src/resources/looks.gen.ts (danh sách mã, tên, nhóm, ba màu mẫu cho ô chọn).
Sửa công thức một bộ lọc thì chạy lại script; tên và mã giữ nguyên để dự án cũ vẫn khớp.
"""

import os
import sys

import numpy as np
from PIL import Image

N = 32
HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(os.path.dirname(HERE))
OUT_TS = os.path.join(APP, "src", "resources", "looks.gen.ts")

LUMA = np.array([0.2126, 0.7152, 0.0722])


def hexc(s):
    s = s.lstrip("#")
    return np.array([int(s[i : i + 2], 16) / 255.0 for i in (0, 2, 4)])


def luma(c):
    return (c * LUMA).sum(axis=-1, keepdims=True)


def clip(c):
    return np.clip(c, 0.0, 1.0)


# ------------------------------------------------------------------ các phép màu cơ bản


def contrast(c, k):
    """Đường cong chữ S quanh 0.5 (k > 0 tăng tương phản, < 0 giảm)."""
    x = clip(c)
    s = x * x * (3 - 2 * x)
    return clip(x + (s - x) * k * 2) if k >= 0 else clip(0.5 + (x - 0.5) * (1 + k))


def fade(c, black=0.0, white=1.0):
    """Nâng điểm đen, hạ điểm trắng (kiểu phim bạc màu, lì)."""
    return black + clip(c) * (white - black)


def gamma(c, g):
    return np.power(clip(c), g)


def saturation(c, s):
    lm = luma(c)
    return clip(lm + (c - lm) * s)


def temp(c, t):
    """Ấm (+) / lạnh (−)."""
    return clip(c + np.array([0.09, 0.01, -0.09]) * t)


def tint(c, t):
    """Hồng tím (+) / xanh lá (−)."""
    return clip(c + np.array([0.04, -0.07, 0.04]) * t)


def split(c, shadow, high, amount=1.0, balance=0.5):
    """Tách tông: tô màu vùng tối và vùng sáng."""
    lm = luma(c)
    ws = np.clip(1 - lm / max(balance, 1e-3), 0, 1) ** 1.5
    wh = np.clip((lm - balance) / max(1 - balance, 1e-3), 0, 1) ** 1.5
    sh = hexc(shadow) - 0.5
    hi = hexc(high) - 0.5
    return clip(c + (ws * sh + wh * hi) * amount)


def channel_curve(c, r=0.0, g=0.0, b=0.0):
    """Cong riêng từng kênh (kiểu tráng chéo): dương nâng trung tông, âm hạ."""
    out = c.copy()
    for i, k in enumerate((r, g, b)):
        x = out[..., i]
        out[..., i] = clip(x + k * x * (1 - x) * 2)
    return out


def mono(c, w=(0.3, 0.59, 0.11)):
    lm = (c * np.array(w)).sum(axis=-1, keepdims=True)
    return np.repeat(clip(lm), 3, axis=-1)


def tone(c, color, amount):
    """Phủ màu cho ảnh đen trắng theo độ sáng (nâu, xanh lam...)."""
    lm = luma(c)
    col = hexc(color)
    tinted = clip(lm + (col - 0.5) * (1 - np.abs(lm - 0.5) * 2))
    return clip(c + (tinted - c) * amount)


def bleach(c, a):
    """Bỏ qua tẩy bạc: trộn với lớp đen trắng tương phản cao."""
    lm = luma(c)
    over = np.where(lm < 0.5, 2 * c * lm, 1 - 2 * (1 - c) * (1 - lm))
    return clip(c + (saturation(over, 0.5) - c) * a)


def teal_orange(c, a):
    """Vùng tối ngả xanh mòng két, màu da và vùng sáng ngả cam."""
    lm = luma(c)
    teal = hexc("#1f6f78")
    orange = hexc("#f29a4a")
    w = np.clip((lm - 0.15) / 0.7, 0, 1)
    target = teal * (1 - w) + orange * w
    blend = clip(c * 0.6 + target * lm * 0.8 + (target - 0.5) * 0.15)
    return clip(c + (blend - c) * a)


def hue_rotate(c, deg):
    a = np.radians(deg)
    cs, sn = np.cos(a), np.sin(a)
    m = np.array(
        [
            [0.213 + cs * 0.787 - sn * 0.213, 0.715 - cs * 0.715 - sn * 0.715, 0.072 - cs * 0.072 + sn * 0.928],
            [0.213 - cs * 0.213 + sn * 0.143, 0.715 + cs * 0.285 + sn * 0.140, 0.072 - cs * 0.072 - sn * 0.283],
            [0.213 - cs * 0.213 - sn * 0.787, 0.715 - cs * 0.715 + sn * 0.715, 0.072 + cs * 0.928 + sn * 0.072],
        ]
    )
    return clip(c @ m.T)


def green_shift(c, a):
    """Vùng tối ngả xanh lá nhẹ, xanh dương bớt đậm (kiểu phim âm bản Nhật)."""
    return clip(c + np.array([-0.02, 0.03, 0.0]) * a * (1 - luma(c)) * 2)


def chain(*fs):
    def run(c):
        for f in fs:
            c = f(c)
        return c

    return run


L = lambda f, *a, **k: (lambda c: f(c, *a, **k))  # noqa: E731

# ------------------------------------------------------------------ 40 bộ lọc (mã ổn định, tên hiện cho người dùng)

LOOKS = [
    # Phim: mô phỏng chung cảm giác các loại phim âm bản, không theo hãng nào.
    ("film-200", "Phim 200", "film", chain(L(fade, 0.04, 0.97), L(contrast, 0.12), L(temp, 0.25), L(saturation, 1.05))),
    ("film-400", "Phim 400", "film", chain(L(fade, 0.06, 0.96), L(green_shift, 1.0), L(contrast, 0.1), L(saturation, 0.95))),
    ("film-portra", "Chân dung phim", "film", chain(L(fade, 0.05, 0.98), L(temp, 0.18), L(tint, 0.08), L(saturation, 0.88), L(contrast, 0.06))),
    ("film-gold", "Phim vàng", "film", chain(L(temp, 0.45), L(saturation, 1.12), L(contrast, 0.14), L(fade, 0.03, 1.0))),
    ("film-superia", "Phim xanh", "film", chain(L(green_shift, 1.6), L(temp, -0.08), L(contrast, 0.15), L(saturation, 1.08))),
    ("film-slide", "Phim dương bản", "film", chain(L(contrast, 0.35), L(saturation, 1.3), L(gamma, 1.05), L(temp, -0.05))),
    ("film-expired", "Phim hết hạn", "film", chain(L(fade, 0.1, 0.92), L(tint, 0.25), L(temp, 0.2), L(saturation, 0.8), L(channel_curve, 0.08, -0.04, 0.06))),
    # Cổ điển
    ("retro-70s", "Thập niên 70", "vintage", chain(L(temp, 0.5), L(fade, 0.08, 0.94), L(saturation, 0.85), L(split, "#6a4a2a", "#ffd9a0", 0.35))),
    ("retro-80s", "Thập niên 80", "vintage", chain(L(tint, 0.3), L(contrast, 0.12), L(saturation, 1.15), L(split, "#3a2a6a", "#ffb0d0", 0.3))),
    ("retro-polaroid", "Ảnh lấy liền", "vintage", chain(L(fade, 0.1, 0.95), L(temp, 0.15), L(channel_curve, 0.05, 0.0, -0.08), L(saturation, 0.9))),
    ("retro-sepia", "Nâu xưa", "vintage", chain(L(saturation, 0.25), L(tone, "#c08a50", 0.7), L(fade, 0.06, 0.95))),
    ("retro-faded", "Bạc màu", "vintage", chain(L(fade, 0.14, 0.9), L(saturation, 0.7), L(contrast, -0.1))),
    ("retro-cross", "Tráng chéo", "vintage", chain(L(channel_curve, 0.25, 0.15, -0.3), L(fade, 0.0, 1.0), L(contrast, 0.15), L(saturation, 1.15))),
    ("retro-lomo", "Lomo", "vintage", chain(L(contrast, 0.3), L(saturation, 1.35), L(channel_curve, 0.08, 0.12, -0.12))),
    # Điện ảnh
    ("cine-teal", "Xanh cam điện ảnh", "cinema", chain(L(teal_orange, 0.8), L(contrast, 0.15))),
    ("cine-blockbuster", "Bom tấn", "cinema", chain(L(teal_orange, 1.0), L(contrast, 0.3), L(saturation, 1.1))),
    ("cine-bleach", "Tẩy bạc", "cinema", chain(L(bleach, 0.75), L(contrast, 0.1))),
    ("cine-noir-color", "Trinh thám", "cinema", chain(L(saturation, 0.45), L(contrast, 0.3), L(split, "#16303a", "#e8d4a8", 0.35))),
    ("cine-matrix", "Thế giới ảo", "cinema", chain(L(green_shift, 2.5), L(channel_curve, -0.08, 0.12, -0.05), L(contrast, 0.2), L(saturation, 0.8))),
    ("cine-dune", "Sa mạc", "cinema", chain(L(temp, 0.55), L(saturation, 0.8), L(contrast, 0.2), L(split, "#4a3020", "#ffd090", 0.3))),
    ("cine-indie", "Phim độc lập", "cinema", chain(L(fade, 0.08, 0.95), L(saturation, 0.78), L(split, "#2a4a5a", "#f0d0b0", 0.3), L(contrast, 0.08))),
    # Ấm
    ("warm-sunset", "Hoàng hôn", "warm", chain(L(temp, 0.6), L(tint, 0.15), L(saturation, 1.15), L(contrast, 0.1))),
    ("warm-golden", "Giờ vàng", "warm", chain(L(temp, 0.45), L(gamma, 0.92), L(saturation, 1.08), L(split, "#5a3a1a", "#ffe0a0", 0.25))),
    ("warm-autumn", "Thu vàng", "warm", chain(L(hue_rotate, -8), L(temp, 0.35), L(saturation, 1.1), L(contrast, 0.12))),
    ("warm-honey", "Mật ong", "warm", chain(L(temp, 0.4), L(fade, 0.05, 0.98), L(saturation, 0.95), L(tint, 0.05))),
    ("warm-peach", "Đào hồng", "warm", chain(L(tint, 0.3), L(temp, 0.25), L(fade, 0.04, 1.0), L(saturation, 0.9), L(gamma, 0.95))),
    ("warm-cafe", "Cà phê", "warm", chain(L(temp, 0.35), L(saturation, 0.7), L(contrast, 0.18), L(split, "#3a2618", "#e8c8a0", 0.3))),
    # Lạnh
    ("cool-winter", "Mùa đông", "cool", chain(L(temp, -0.5), L(saturation, 0.8), L(gamma, 0.95), L(contrast, 0.05))),
    ("cool-ocean", "Đại dương", "cool", chain(L(temp, -0.35), L(tint, -0.1), L(saturation, 1.15), L(contrast, 0.12))),
    ("cool-night", "Đêm thành phố", "cool", chain(L(temp, -0.4), L(tint, 0.15), L(contrast, 0.25), L(gamma, 1.1), L(split, "#1a2050", "#a0e0ff", 0.3))),
    ("cool-mint", "Bạc hà", "cool", chain(L(tint, -0.25), L(temp, -0.15), L(fade, 0.05, 1.0), L(saturation, 0.9))),
    ("cool-steel", "Thép", "cool", chain(L(saturation, 0.5), L(temp, -0.3), L(contrast, 0.25))),
    ("cool-neon", "Neon đêm", "cool", chain(L(tint, 0.35), L(temp, -0.3), L(saturation, 1.35), L(contrast, 0.2))),
    # Đen trắng
    ("bw-classic", "Đen trắng cổ điển", "bw", chain(mono, L(contrast, 0.15))),
    ("bw-high", "Tương phản cao", "bw", chain(L(mono, (0.35, 0.55, 0.1)), L(contrast, 0.5))),
    ("bw-soft", "Đen trắng mềm", "bw", chain(mono, L(fade, 0.08, 0.95), L(contrast, -0.1))),
    ("bw-red", "Lọc đỏ", "bw", chain(L(mono, (0.7, 0.25, 0.05)), L(contrast, 0.25))),
    ("bw-selenium", "Ánh tím", "bw", chain(mono, L(contrast, 0.12), L(tone, "#8a6f8f", 0.6))),
    ("bw-cyan", "Lam bản", "bw", chain(mono, L(tone, "#4a7aa8", 0.75), L(fade, 0.04, 0.98))),
    ("bw-film", "Đen trắng phim", "bw", chain(L(mono, (0.25, 0.65, 0.1)), L(fade, 0.05, 0.96), L(contrast, 0.22))),
]

SAMPLES = {
    "skin": np.array([0.87, 0.65, 0.53]),
    "sky": np.array([0.42, 0.63, 0.9]),
    "leaf": np.array([0.33, 0.55, 0.26]),
}


def build(f):
    r = np.linspace(0, 1, N)
    # Lưới (g, b, r) để dễ ghép ảnh: hàng là g, cột là b*N + r.
    g, b, rr = np.meshgrid(r, r, r, indexing="ij")
    c = np.stack([rr, g, b], axis=-1)
    out = clip(f(c))
    img = (out * 255 + 0.5).astype(np.uint8)  # [g, b, r, 3]
    return img.reshape(N, N * N, 3)


def to_hex(c):
    c = clip(np.asarray(c).reshape(3))
    return "#%02X%02X%02X" % tuple(int(v * 255 + 0.5) for v in c)


def main():
    ids = [x[0] for x in LOOKS]
    assert len(LOOKS) == 40, len(LOOKS)
    assert len(set(ids)) == 40
    total = 0
    rows = []
    for lid, name, group, f in LOOKS:
        img = build(f)
        path = os.path.join(HERE, lid + ".png")
        Image.fromarray(img, "RGB").save(path, optimize=True, compress_level=9)
        total += os.path.getsize(path)
        sw = [to_hex(f(SAMPLES[k].reshape(1, 3))) for k in ("skin", "sky", "leaf")]
        rows.append((lid, name, group, sw))
    lines = [
        "// Tệp sinh tự động bởi assets/luts/gen_luts.py, đừng sửa tay.",
        "import type { LookGroup } from './looks';",
        "",
        "export type LookRow = readonly [id: string, name: string, group: LookGroup, swatch: readonly [string, string, string]];",
        "",
        "export const LOOK_ROWS: readonly LookRow[] = [",
    ]
    for lid, name, group, sw in rows:
        lines.append("  ['%s', '%s', '%s', ['%s', '%s', '%s']]," % (lid, name, group, sw[0], sw[1], sw[2]))
    lines.append("];")
    lines.append("")
    with open(OUT_TS, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))
    print("LUT", len(rows), "file, tổng", total // 1024, "KB")


if __name__ == "__main__":
    sys.exit(main())
