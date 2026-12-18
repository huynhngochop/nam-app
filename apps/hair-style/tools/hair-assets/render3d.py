"""Bộ dựng hình phần mềm (numpy) để xem trước mesh H3D và dựng ảnh mặt trước của tóc 3D làm mẫu thử lên ảnh.

Cách chiếu sáng giống shader của Viewer3D.kt (da: khuếch tán + viền sáng; tóc: texture × khuếch tán + bóng dọc sợi),
để ảnh xem trước gần với những gì app hiện ra.
"""
import math

import numpy as np

LIGHT = np.array([0.35, 0.55, 0.75], np.float32)
LIGHT /= np.linalg.norm(LIGHT)
SKIN = np.array([0.86, 0.68, 0.58], np.float32)


def rot_y(deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], np.float32)


class Canvas:
    def __init__(self, w, h, scale, center, bg=None):
        self.w, self.h, self.scale, self.center = w, h, scale, np.asarray(center, np.float32)
        self.rgb = np.zeros((h, w, 3), np.float32) if bg is None else np.tile(np.asarray(bg, np.float32), (h, w, 1))
        self.alpha = np.zeros((h, w), np.float32)
        self.depth = np.full((h, w), -1e9, np.float32)
        self.mask = np.zeros((h, w), np.uint8)  # 1 da/mắt, 2 tóc

    def project(self, p):
        x = (p[:, 0] - self.center[0]) * self.scale + self.w / 2
        y = -(p[:, 1] - self.center[1]) * self.scale + self.h / 2
        return np.column_stack([x, y, p[:, 2]])

    def draw(self, pos, nrm, uv, idx, kind, tex=None, tint=None, cutoff=0.5):
        """Vẽ tam giác bằng z-buffer. tex: ảnh RGBA float [0,1] (tóc). kind: 1 da/mắt, 2 tóc."""
        s = self.project(pos)
        tris = idx.reshape(-1, 3)
        th, tw = (tex.shape[0], tex.shape[1]) if tex is not None else (0, 0)
        for t in tris:
            p = s[t]
            x0, x1 = int(max(0, math.floor(p[:, 0].min()))), int(min(self.w - 1, math.ceil(p[:, 0].max())))
            y0, y1 = int(max(0, math.floor(p[:, 1].min()))), int(min(self.h - 1, math.ceil(p[:, 1].max())))
            if x0 > x1 or y0 > y1:
                continue
            (ax, ay, _), (bx, by, _), (cx, cy, _) = p
            den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(den) < 1e-9:
                continue
            ys, xs = np.mgrid[y0 : y1 + 1, x0 : x1 + 1].astype(np.float32) + 0.5
            l0 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den
            l1 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den
            l2 = 1 - l0 - l1
            inside = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
            if not inside.any():
                continue
            z = l0 * p[0, 2] + l1 * p[1, 2] + l2 * p[2, 2]
            sub = self.depth[y0 : y1 + 1, x0 : x1 + 1]
            ok = inside & (z > sub)
            if not ok.any():
                continue
            n = l0[..., None] * nrm[t[0]] + l1[..., None] * nrm[t[1]] + l2[..., None] * nrm[t[2]]
            n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
            if kind == 2:
                n = np.where((n[..., 2:3] < 0), -n, n)  # lọn tóc hai mặt
            diff = np.clip((n * LIGHT).sum(-1), 0, 1)
            if tex is not None:
                u = l0 * uv[t[0], 0] + l1 * uv[t[1], 0] + l2 * uv[t[2], 0]
                v = l0 * uv[t[0], 1] + l1 * uv[t[1], 1] + l2 * uv[t[2], 1]
                tx = np.clip((u * (tw - 1)).astype(int), 0, tw - 1)
                ty = np.clip((v * (th - 1)).astype(int), 0, th - 1)
                texel = tex[ty, tx]
                a = texel[..., 3]
                ok &= a >= cutoff
                if not ok.any():
                    continue
                base = texel[..., :3]
                if tint is not None:
                    lum = base.mean(-1, keepdims=True)
                    base = np.asarray(tint, np.float32) * (0.35 + 1.3 * lum)
                col = base * (0.45 + 0.75 * diff[..., None])
                col += 0.12 * (diff[..., None] ** 8)
            else:
                rim = (1 - np.clip(n[..., 2], 0, 1)) ** 3
                if kind == 1:
                    base = SKIN
                else:
                    # Mắt: tròng đen, mống nâu, lòng trắng theo hướng pháp tuyến (giống shader của Viewer3D.kt).
                    f = n[..., 2:3]
                    base = np.where(f > 0.985, 0.05, np.where(f > 0.93, np.array([0.22, 0.14, 0.09], np.float32),
                                                             np.array([0.93, 0.92, 0.9], np.float32)))
                col = base * (0.42 + 0.68 * diff[..., None]) + 0.08 * rim[..., None]
            rgb = self.rgb[y0 : y1 + 1, x0 : x1 + 1]
            rgb[ok] = np.clip(col[ok], 0, 1)
            sub[ok] = z[ok]
            self.alpha[y0 : y1 + 1, x0 : x1 + 1][ok] = 1
            self.mask[y0 : y1 + 1, x0 : x1 + 1][ok] = kind


def to_image(canvas, ss=1):
    from PIL import Image

    rgb = (np.clip(canvas.rgb, 0, 1) * 255).astype(np.uint8)
    a = (canvas.alpha * 255).astype(np.uint8)
    size = (canvas.w // ss, canvas.h // ss)
    if ss == 1:
        return Image.fromarray(np.dstack([rgb, a]), "RGBA")
    # Thu nhỏ màu và độ trong riêng: PIL thu nhỏ RGBA theo màu nhân alpha, làm nền tối đi ở mép.
    out = Image.fromarray(rgb, "RGB").resize(size, Image.LANCZOS)
    out.putalpha(Image.fromarray(a, "L").resize(size, Image.LANCZOS))
    return out
