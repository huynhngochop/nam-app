"""Tự dựng kiểu tóc 3D (lọn tóc dạng thẻ) trên đầu mẫu của app, cho các kiểu nam ngắn mà nguồn miễn phí còn thiếu.

    python gen_hair.py <khoá kiểu> <thư mục ra>       ghi hair.h3d + hair.webp (cùng khung với head.h3d)
    python gen_hair.py --list                         liệt kê các kiểu

Cách dựng, cho mỗi kiểu (STYLES):
  1. Chân tóc rải đều theo diện tích trên vùng da đầu, giới hạn bởi đường chân tóc (trán, thái dương, mai, gáy).
  2. Mỗi sợi mọc từ chân tóc theo hướng chải của vùng đó (ra sau, sang bên từ đường ngôi, vuốt lên, rủ xuống), nâng
     khỏi da đầu một góc (độ phồng), uốn dần theo hướng chải và trọng lực, và luôn nằm ngoài da đầu (va chạm).
  3. Mỗi sợi thành một dải phẳng (thẻ tóc) nằm áp theo da đầu, gán một cột của ảnh texture vẽ nhiều sợi mảnh.
  4. Thêm một lớp phủ da đầu (mũ) ngay dưới các lọn để không lộ da khi nhìn từ trên; vùng cạo dùng mũ lấm tấm.
Ảnh texture cũng do tệp này vẽ (số ngẫu nhiên có hạt cố định nên dựng lại ra y hệt). Mọi thứ là tác phẩm riêng của
dự án, phát hành CC0 như phần còn lại của bộ mẫu.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image

import mesh3d

HERE = os.path.dirname(os.path.abspath(__file__))
HEAD = os.path.join(HERE, "..", "..", "modules", "hair-vision", "android", "src", "main", "assets", "head.h3d")

# Ảnh texture: 8 cột sợi tóc ở 3/4 trên; dải dưới cùng là phủ da đầu (nửa trên đặc, nửa dưới lấm tấm).
TEX_W, TEX_H = 256, 256
COLS = 8
STRAND_V = 0.75  # phần chiều cao dành cho cột sợi


# ---------------------------------------------------------------- đầu mẫu


class Head:
    def __init__(self):
        hp, hn, _, hi, parts = mesh3d.read_h3d(HEAD)
        skin = [p for p in parts if p[0] == mesh3d.KIND_SKIN][0]
        self.pos, self.nrm = hp, hn
        self.tris = hi[skin[1] : skin[1] + skin[2]].reshape(-1, 3)
        a, b, c = (hp[self.tris[:, k]] for k in range(3))
        self.area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
        rng = np.random.default_rng(7)
        # Mẫu dày đặc trên bề mặt để tìm điểm gần nhất (thay cho cây KD).
        self.S, self.SN = self.sample(rng, 60000, np.ones(len(self.tris), bool))

    def sample(self, rng, n, sel, weight=None):
        w = self.area * sel
        if weight is not None:
            w = w * weight
        p = w / w.sum()
        t = rng.choice(len(self.tris), n, p=p)
        r1, r2 = rng.random(n), rng.random(n)
        s = np.sqrt(r1)
        l0, l1, l2 = 1 - s, s * (1 - r2), s * r2
        tri = self.tris[t]
        pts = (l0[:, None] * self.pos[tri[:, 0]] + l1[:, None] * self.pos[tri[:, 1]] + l2[:, None] * self.pos[tri[:, 2]])
        nr = (l0[:, None] * self.nrm[tri[:, 0]] + l1[:, None] * self.nrm[tri[:, 1]] + l2[:, None] * self.nrm[tri[:, 2]])
        nr /= np.linalg.norm(nr, axis=1, keepdims=True)
        return pts.astype(np.float32), nr.astype(np.float32)

    def nearest(self, q):
        """Điểm mẫu gần nhất cho từng điểm q: (chỉ số, khoảng cách có dấu theo pháp tuyến)."""
        q = np.asarray(q, np.float32)
        out = np.empty(len(q), np.int64)
        s2 = (self.S**2).sum(1)
        for i in range(0, len(q), 256):
            c = q[i : i + 256]
            d2 = s2[None, :] - 2 * c @ self.S.T + (c**2).sum(1)[:, None]
            out[i : i + 256] = d2.argmin(1)
        sd = ((q - self.S[out]) * self.SN[out]).sum(1)
        return out, sd


def azimuth(p):
    """Góc quanh trục đứng, độ: 0 phía trước mặt, ±180 sau gáy; dương bên trái người mẫu (x > 0)."""
    return np.degrees(np.arctan2(p[..., 0], p[..., 2]))


# Đường chân tóc: độ cao y theo góc |phi| (đơn vị dm, gốc ngang mắt). Tai nằm quanh 75–100°, y từ -0.45 tới 0.12.
HAIRLINE = [
    (0, 0.78), (22, 0.78), (34, 0.70), (44, 0.58), (52, 0.42), (58, 0.22), (62, -0.18), (68, -0.22), (71, 0.14),
    (80, 0.2), (96, 0.2), (108, 0.0), (118, -0.42), (140, -0.70), (180, -0.80),
]


def hairline_y(phi, recede=0.0):
    a = np.abs(phi)
    ks = np.array([k for k, _ in HAIRLINE], np.float32)
    ys = np.array([y for _, y in HAIRLINE], np.float32)
    y = np.interp(a, ks, ys)
    # Hói thái dương (kiểu nam): đẩy góc trán lên.
    y = y + recede * np.clip(1 - np.abs(a - 36) / 16, 0, 1)
    # Đường chân tóc thật không trơn: nhấp nhô nhẹ theo góc.
    ph = np.radians(phi)
    y = y + 0.018 * np.sin(ph * 23 + 1.3) + 0.012 * np.sin(ph * 41 + 0.4)
    return y


def inside(p, recede=0.0, margin=0.0):
    """Độ sâu vào trong vùng tóc (dm, dương là có tóc)."""
    return p[..., 1] - hairline_y(azimuth(p), recede) - margin


# ---------------------------------------------------------------- texture


def make_texture(seed=11):
    rng = np.random.default_rng(seed)
    ss = 2
    W, H = TEX_W * ss, TEX_H * ss
    lum = np.zeros((H, W), np.float32)
    alpha = np.zeros((H, W), np.float32)
    sh = int(H * STRAND_V)
    cw = W // COLS
    yy = np.arange(sh, dtype=np.float32)
    for c in range(COLS):
        x0 = c * cw
        n = 26 + 4 * (c % 3)
        for _ in range(n):
            # Sợi chạy dọc từ chân (trên) xuống ngọn (dưới), lượn nhẹ, ngọn so le.
            base = x0 + cw * (0.06 + 0.88 * rng.random())
            amp = rng.uniform(0.3, 1.5) * ss
            freq = rng.uniform(1.0, 3.0) * 2 * math.pi / sh
            ph = rng.uniform(0, 2 * math.pi)
            drift = rng.uniform(-3, 3) * ss
            end = sh * rng.uniform(0.72, 1.0)
            width = rng.uniform(0.6, 1.1) * ss
            l = rng.uniform(0.55, 1.0)
            xs = base + amp * np.sin(freq * yy + ph) + drift * yy / sh
            for y in range(0, int(end)):
                t = y / end
                wdt = width * (1 - 0.6 * t**3)
                a = 1.0 if t < 0.85 else max(0.0, 1 - (t - 0.85) / 0.15)
                xa, xb = int(math.floor(xs[y] - wdt)), int(math.ceil(xs[y] + wdt))
                for x in range(max(x0, xa), min(x0 + cw, xb + 1)):
                    cov = max(0.0, 1 - abs(x + 0.5 - xs[y]) / wdt)
                    if cov <= 0:
                        continue
                    na = a * cov
                    if na > alpha[y, x]:
                        lum[y, x] = l * (0.75 + 0.25 * (1 - t))
                        alpha[y, x] = na
    # Chân lọn đặc hơn (gần da đầu lúc nào cũng phủ kín).
    root = np.clip(1 - yy / (sh * 0.12), 0, 1)[:, None]
    alpha[:sh] = np.maximum(alpha[:sh], root * 0.95)
    lum[:sh] = np.where(lum[:sh] > 0, lum[:sh], 0.55)
    # Ô phủ đặc: nhiễu sọc ngắn, kín.
    cap = slice(sh, H)
    ch = H - sh
    noise = rng.random((ch, W)).astype(np.float32)
    k = np.ones(9, np.float32) / 9
    streak = np.apply_along_axis(lambda r: np.convolve(r, k, "same"), 0, noise)
    # Dải dưới: nửa trên phủ đặc, nửa dưới lấm tấm (tóc cạo). Hàng ảnh tính từ trên xuống.
    hh = ch // 2
    lum[sh : sh + hh] = 0.42 + 0.22 * streak[:hh]
    alpha[sh : sh + hh] = 1.0
    # Tóc cạo: hạt mịn dày (~3/4 phủ), sáng hơn tóc dài nên nhìn như chân tóc sát da.
    dots = rng.random((ch - hh, W)) < 0.74
    lum[sh + hh :] = 0.62 + 0.2 * noise[hh:]
    alpha[sh + hh :] = dots.astype(np.float32)
    img = np.dstack([lum, lum * 0.93, lum * 0.86, alpha])
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), "RGBA")
    return im.resize((TEX_W, TEX_H), Image.LANCZOS)


# ---------------------------------------------------------------- hướng chải


def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def tangent(d, n):
    return norm(d - (d * n).sum(-1, keepdims=True) * n)


def comb_field(style):
    """Trả hàm (điểm, pháp tuyến) → hướng chải 3D (chưa chiếu lên da đầu)."""
    kind = style["comb"]
    part = style.get("part", 0.28)  # x của đường ngôi (dm), dương = ngôi bên trái người mẫu

    def f(p, n):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        down = np.broadcast_to(np.array([0, -1, 0], np.float32), p.shape)
        back = np.broadcast_to(np.array([0, -0.15, -1], np.float32), p.shape)
        fwd = np.broadcast_to(np.array([0, -0.1, 1], np.float32), p.shape)
        top = np.clip((y - 0.35) / 0.4, 0, 1)[..., None]  # 1 trên đỉnh, 0 hai bên
        if kind == "back":
            d = back * top + down * (1 - top) + back * 0.6 * (1 - top)
        elif kind == "forward":
            # Đỉnh chải ra trước (mái), hai bên rủ xuống, sau gáy xuống.
            front = np.clip((z + 0.1) / 0.4, 0, 1)[..., None]
            d = (fwd * front + back * (1 - front)) * top + down * (1 - top)
        elif kind == "up":
            # Vuốt dựng phía trước rồi ra sau (quiff, pompadour): đỉnh trước dựng lên.
            front = np.clip((z - 0.2) / 0.6, 0, 1)[..., None]
            upb = np.broadcast_to(np.array([0, 1.0, -0.35], np.float32), p.shape)
            d = (upb * front + back * (1 - front)) * top + down * (1 - top) + back * 0.5 * (1 - top)
        elif kind == "side":
            # Ngôi lệch: hai phía đường ngôi chải xa nhau, phần lớn chải qua bên kia và hơi ra sau.
            s = np.sign(x - part)[..., None]
            side = np.concatenate([s, np.full_like(s, -0.25), np.full_like(s, -0.45)], -1)
            near = np.clip((y - 0.45) / 0.3, 0, 1)[..., None]
            d = side * near + (down + back * 0.5) * (1 - near)
        elif kind == "spike":
            # Dựng tua tủa từ đỉnh: theo pháp tuyến, nghiêng nhẹ ra trước.
            d = n + np.array([0, 0.2, 0.3], np.float32) - down * 0.0
            d = d * top + (down + back * 0.4) * (1 - top)
        elif kind == "mohawk":
            mid = np.clip(1 - np.abs(x) / 0.25, 0, 1)[..., None]
            d = (n * 1.0 + np.array([0, 0.3, 0.2], np.float32)) * mid + (back + down) * (1 - mid)
        elif kind == "fall":
            # Tóc dài rủ: từ xoáy đỉnh toả ra rồi rơi xuống, mái ra trước.
            crown = np.array([0, 1.15, -0.25], np.float32)
            out = norm(p - crown)
            front = np.clip((z - 0.55) / 0.4, 0, 1)[..., None] * top
            d = out * 0.6 + down * 0.4 + fwd * front * 0.8
        else:
            raise ValueError(kind)
        return d

    return f


# ---------------------------------------------------------------- dựng sợi


def grow(head, roots, rn, style, rng):
    """Mọc sợi: trả mảng (số sợi, K+1, 3) và pháp tuyến bề mặt dưới từng điểm."""
    comb = comb_field(style)
    K = style.get("segs", 5)
    region_len = style["length"]  # hàm (p) → độ dài dm
    L = region_len(roots) * rng.uniform(0.85, 1.15, len(roots))
    lift = np.radians(style.get("lift", 18)) * rng.uniform(0.6, 1.3, len(roots))
    lift_f = style.get("lift_fn")
    if lift_f is not None:
        lift = lift + np.radians(lift_f(roots))
    grav = style.get("gravity", 0.15)
    bend = style.get("bend", 0.45)
    curl = style.get("curl", 0.0)
    off0 = style.get("offset", 0.012)
    pts = np.zeros((len(roots), K + 1, 3), np.float32)
    nrm = np.zeros_like(pts)
    p = roots + rn * off0
    t = tangent(comb(roots, rn), rn)
    t = norm(t + rng.normal(0, style.get("jitter", 0.12), t.shape).astype(np.float32))
    d = norm(t * np.cos(lift)[:, None] + rn * np.sin(lift)[:, None])
    pts[:, 0], nrm[:, 0] = p, rn
    layer = rng.random(len(roots)).astype(np.float32)  # lớp trong / ngoài, để các lọn chồng lên nhau
    phase = rng.uniform(0, 2 * math.pi, len(roots)).astype(np.float32)
    for k in range(1, K + 1):
        seg = (L / K)[:, None]
        p = p + d * seg
        idx, sd = head.nearest(p)
        sn = head.SN[idx]
        # Luôn ở ngoài da đầu một lớp mỏng, lọn lớp ngoài cách xa hơn một chút.
        need = off0 + 0.006 * k * layer + style.get("volume", 0.0) * (k / K) * layer
        push = np.clip(need - sd, 0, None)
        p = p + sn * push[:, None]
        target = tangent(comb(p, sn), sn)
        target = norm(target + np.array([0, -grav * (k / K), 0], np.float32))
        if curl:
            side = norm(np.cross(target, sn))
            target = norm(target + side * (curl * np.sin(phase + k * 1.9))[:, None] + sn * (curl * 0.5 * np.cos(phase + k * 1.9))[:, None])
        d = norm(d * (1 - bend) + target * bend)
        # Bỏ phần hướng đâm vào đầu.
        into = np.minimum((d * sn).sum(1), 0)[:, None]
        d = norm(d - sn * into * (push > 0)[:, None])
        pts[:, k], nrm[:, k] = p, sn
    return pts, nrm


def cards(pts, nrm, width, rng):
    """Biến mỗi sợi thành dải phẳng: (vị trí, pháp tuyến, uv, chỉ số)."""
    S, K1, _ = pts.shape
    tan = np.zeros_like(pts)
    tan[:, 1:-1] = pts[:, 2:] - pts[:, :-2]
    tan[:, 0] = pts[:, 1] - pts[:, 0]
    tan[:, -1] = pts[:, -1] - pts[:, -2]
    tan = norm(tan)
    bi = norm(np.cross(tan, nrm))
    fn = norm(np.cross(bi, tan))
    fn = np.where(((fn * nrm).sum(-1, keepdims=True) < 0), -fn, fn)
    w = width[:, None] * (1 - 0.55 * np.linspace(0, 1, K1)[None, :] ** 2)
    left = pts - bi * (w[..., None] / 2)
    right = pts + bi * (w[..., None] / 2)
    pos = np.stack([left, right], 2).reshape(S, K1 * 2, 3)
    nr = np.repeat(fn, 2, axis=1).reshape(S, K1 * 2, 3)
    col = rng.integers(0, COLS, S)
    u0 = (col + 0.04) / COLS
    u1 = (col + 0.96) / COLS
    v = np.linspace(0, 1, K1) * STRAND_V
    uv = np.zeros((S, K1 * 2, 2), np.float32)
    uv[:, 0::2, 0] = u0[:, None]
    uv[:, 1::2, 0] = u1[:, None]
    uv[:, 0::2, 1] = 1 - v[None, :]
    uv[:, 1::2, 1] = 1 - v[None, :]
    base = (np.arange(S) * K1 * 2)[:, None]
    quads = []
    for k in range(K1 - 1):
        a, b, c, d = 2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 3
        quads += [a, c, b, b, c, d]
    idx = (base + np.array(quads)[None, :]).reshape(-1)
    return pos.reshape(-1, 3), nr.reshape(-1, 3), uv.reshape(-1, 2), idx.astype(np.uint32)


def subdivide(P, N, tris, times):
    """Chia mỗi tam giác thành 4 (lặp times lần), đỉnh mới nằm giữa cạnh, pháp tuyến nội suy."""
    P, N = list(P), list(N)
    for _ in range(times):
        mid = {}

        def m(i, j):
            k = (min(i, j), max(i, j))
            if k not in mid:
                mid[k] = len(P)
                P.append((P[i] + P[j]) / 2)
                n = N[i] + N[j]
                N.append(n / max(np.linalg.norm(n), 1e-9))
            return mid[k]

        out = []
        for a, b, c in tris:
            ab, bc, ca = m(a, b), m(b, c), m(c, a)
            out += [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]
        tris = out
    return np.array(P, np.float32), np.array(N, np.float32), np.array(tris, np.int64)


def cap(head, style):
    """Lớp phủ da đầu ngay dưới các lọn: tam giác da đầu chia nhỏ, đẩy ra một chút.

    Sâu trong vùng tóc dùng ô phủ đặc; dải sát đường chân tóc và vùng cạo dùng ô lấm tấm, để mép tóc mờ dần như thật.
    """
    rec = style.get("recede", 0.0)
    margin = style.get("cap_margin", 0.0)
    ctr = head.pos[head.tris].mean(1)
    near = inside(ctr, rec, margin) > -0.25
    used = np.unique(head.tris[near])
    remap = -np.ones(len(head.pos), np.int64)
    remap[used] = np.arange(len(used))
    P, N, tris = subdivide(head.pos[used], head.nrm[used], remap[head.tris[near]], style.get("subdiv", 1))
    c = P[tris].mean(1)
    depth = inside(c, rec, margin)
    keep = depth > 0
    tris, depth, c = tris[keep], depth[keep], c[keep]
    used = np.unique(tris)
    remap = -np.ones(len(P), np.int64)
    remap[used] = np.arange(len(used))
    P, N, tris = P[used], N[used], remap[tris]
    # Vùng lấm tấm theo từng đỉnh: sát đường chân tóc hoặc vùng cạo.
    vd = inside(P, rec, margin)
    stub = vd < style.get("fuzz", 0.06)
    shaved = style.get("shaved")
    if shaved is not None:
        stub |= shaved(P)
    off = style.get("cap_offset", 0.008)
    pos = P + N * (off * np.where(stub, 0.6, 1.0))[:, None]
    # Ô phủ nằm ở dải dưới cùng của texture: nửa trên dải là phủ đặc, nửa dưới lấm tấm. Ánh xạ theo vị trí với
    # tần số cao, vì ô phủ chỉ là nhiễu nhỏ nên đường nối không lộ.
    band = 1 - STRAND_V
    u = 0.5 + 0.45 * np.sin(pos[:, 0] * 9.1 + pos[:, 2] * 5.3)
    f = 0.5 + 0.4 * np.sin(pos[:, 1] * 8.7 + pos[:, 2] * 6.1 + pos[:, 0] * 2.3)
    # (uv lưu dạng v lật: hàng ảnh = 1 - v)
    row = np.where(stub, band * 0.5 * f, band * (0.5 + 0.5 * f))
    uv = np.column_stack([u, row]).astype(np.float32)
    return pos.astype(np.float32), N.astype(np.float32), uv, tris.reshape(-1).astype(np.uint32)


def build_style(style, seed=3):
    head = Head()
    rng = np.random.default_rng(seed)
    rec = style.get("recede", 0.0)
    tri_ctr = head.pos[head.tris].mean(1)
    sel = inside(tri_ctr, rec, -0.02) > 0
    density = style.get("density")
    weight = None if density is None else density(tri_ctr)
    roots, rn = head.sample(rng, style["strands"], sel, weight)
    # Bỏ chân nằm ngoài đường chân tóc (tam giác cắt ngang đường).
    ok = inside(roots, rec, -0.01) > 0
    roots, rn = roots[ok], rn[ok]
    pts, nrm = grow(head, roots, rn, style, rng)
    width = style.get("width", 0.07) * rng.uniform(0.75, 1.25, len(roots)).astype(np.float32)
    p1, n1, u1, i1 = cards(pts, nrm, width, rng)
    parts = []
    if style.get("cap", True):
        p0, n0, u0, i0 = cap(head, style)
    else:
        p0, n0, u0, i0 = (np.zeros((0, 3), np.float32), np.zeros((0, 3), np.float32), np.zeros((0, 2), np.float32),
                          np.zeros(0, np.uint32))
    pos = np.concatenate([p0, p1])
    nr = np.concatenate([n0, n1])
    uv = np.concatenate([u0, u1])
    idx = np.concatenate([i0, i1 + len(p0)])
    parts.append((mesh3d.KIND_HAIR, 0, len(idx)))
    return pos, nr, uv, idx, parts, len(roots)


# ---------------------------------------------------------------- các kiểu


def region(top, side, back, front=None, fade=None):
    """Độ dài theo vùng: đỉnh, hai bên, sau gáy, (mái trước). fade: dưới mức y này hai bên ngắn dần (dm)."""
    fr = top if front is None else front

    def f(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        t = np.clip((y - 0.38) / 0.3, 0, 1)
        f_ = np.clip((z - 0.35) / 0.5, 0, 1) * t
        bk = np.clip((-z - 0.1) / 0.4, 0, 1) * (1 - t)
        L = top * t + side * (1 - t)
        L = L * (1 - bk) + back * bk
        L = L * (1 - f_) + fr * f_
        if fade is not None:
            L = L * np.clip((y - fade) / 0.35 + 0.15, 0.15, 1)
        return L

    return f


def shaved_below(y0):
    return lambda c: (c[:, 1] < y0) & (np.abs(azimuth(c)) > 45)


STYLES = {
    "gen_buzz": dict(name="Buzz cut", comb="back", strands=1500, length=region(0.05, 0.04, 0.04), lift=4, segs=1,
                     width=0.09, gravity=0.0, bend=0.3, recede=0.03, cap_margin=0.0, offset=0.006),
    "gen_crew": dict(name="Crew cut", comb="forward", strands=1500, length=region(0.16, 0.06, 0.06, front=0.12),
                     lift=14, segs=3, width=0.1, gravity=0.02, bend=0.35, recede=0.05, cap_margin=0.02, volume=0.02),
    "gen_ivy": dict(name="Ivy League", comb="side", part=0.34, strands=1400,
                    length=region(0.38, 0.08, 0.08, front=0.42), lift=16, segs=4, width=0.1, gravity=0.05,
                    bend=0.4, recede=0.05, cap_margin=0.03, volume=0.04),
    "gen_sidepart": dict(name="Side part", comb="side", part=0.3, strands=1400, length=region(0.55, 0.16, 0.14),
                         lift=18, segs=5, width=0.11, gravity=0.08, bend=0.45, cap_margin=0.04, volume=0.06),
    "gen_undercut": dict(name="Undercut", comb="back", strands=1300, length=region(0.75, 0.03, 0.03), lift=24,
                         segs=6, width=0.11, gravity=0.05, bend=0.5, cap_margin=0.0, volume=0.08,
                         density=lambda c: np.where(c[:, 1] > 0.5, 1.6, 0.6), shaved=shaved_below(0.5)),
    "gen_slick": dict(name="Slick back", comb="back", strands=1400, length=region(0.7, 0.2, 0.25), lift=10, segs=6,
                      width=0.11, gravity=0.06, bend=0.55, cap_margin=0.04, volume=0.03),
    "gen_quiff": dict(name="Quiff", comb="up", strands=1400, length=region(0.65, 0.06, 0.06, front=0.85, fade=0.35),
                      lift=34, segs=6, width=0.11, gravity=0.0, bend=0.4, cap_margin=0.01, volume=0.12,
                      shaved=shaved_below(0.4)),
    "gen_pomp": dict(name="Pompadour", comb="up", strands=1400, length=region(0.85, 0.12, 0.12, front=1.0),
                     lift=40, segs=6, width=0.11, gravity=0.0, bend=0.35, cap_margin=0.02, volume=0.18),
    "gen_fringe": dict(name="Two block mái", comb="forward", strands=1500,
                       length=region(0.62, 0.04, 0.05, front=0.7), lift=14, segs=5, width=0.11, gravity=0.18,
                       bend=0.45, cap_margin=0.0, volume=0.06, shaved=shaved_below(0.42),
                       density=lambda c: np.where(c[:, 1] > 0.45, 1.5, 0.5)),
    "gen_french": dict(name="French crop", comb="forward", strands=1500,
                       length=region(0.28, 0.06, 0.06, front=0.3, fade=0.3), lift=12, segs=3, width=0.1,
                       gravity=0.12, bend=0.4, cap_margin=0.01, volume=0.03),
    "gen_textured": dict(name="Textured crop", comb="spike", strands=1500,
                         length=region(0.32, 0.06, 0.06, front=0.34, fade=0.3), lift=40, segs=3, width=0.1,
                         gravity=0.05, bend=0.3, jitter=0.45, cap_margin=0.01, volume=0.05),
    "gen_spiky": dict(name="Tóc dựng", comb="spike", strands=1300, length=region(0.42, 0.07, 0.07), lift=55, segs=4,
                      width=0.09, gravity=0.0, bend=0.25, jitter=0.35, cap_margin=0.01, volume=0.06),
    "gen_mohawk": dict(name="Faux hawk", comb="mohawk", strands=1400, length=region(0.55, 0.05, 0.05), lift=30,
                       segs=5, width=0.1, gravity=0.0, bend=0.35, cap_margin=0.0, volume=0.06,
                       shaved=lambda c: np.abs(c[:, 0]) > 0.3,
                       density=lambda c: np.where(np.abs(c[:, 0]) < 0.3, 1.8, 0.5)),
    "gen_curly": dict(name="Xoăn ngắn", comb="forward", strands=1400, length=region(0.38, 0.12, 0.12), lift=30,
                      segs=6, width=0.1, gravity=0.05, bend=0.5, curl=0.9, cap_margin=0.02, volume=0.1),
    "gen_middle": dict(name="Rẽ ngôi giữa", comb="side", part=0.0, strands=1500,
                       length=region(0.75, 0.3, 0.3, front=0.8), lift=12, segs=6, width=0.11, gravity=0.3,
                       bend=0.45, cap_margin=0.04, volume=0.06),
    "gen_shoulder": dict(name="Dài ngang vai", comb="fall", strands=1150, length=region(1.6, 1.5, 1.6, front=0.9),
                         lift=10, segs=8, width=0.12, gravity=0.6, bend=0.5, cap_margin=0.04, volume=0.08),
}


def build(key, out):
    style = STYLES[key]
    pos, nr, uv, idx, parts, n = build_style(style)
    os.makedirs(out, exist_ok=True)
    size = mesh3d.write_h3d(os.path.join(out, "hair.h3d"), pos, nr, uv, idx, parts)
    tex_path = os.path.join(out, "hair.webp")
    make_texture().save(tex_path, "WEBP", quality=80, method=6)
    return {"key": key, "strands": n, "verts": len(pos), "tris": len(idx) // 3, "meshKB": round(size / 1024, 1),
            "texKB": round(os.path.getsize(tex_path) / 1024, 1)}


if __name__ == "__main__":
    a = sys.argv[1:]
    if a and a[0] == "--list":
        print("\n".join(f"{k}\t{v['name']}" for k, v in STYLES.items()))
    else:
        print(json.dumps(build(a[0], a[1])))
