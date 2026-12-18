"""Mesh 3D cho màn xem tóc 3D của Tóc Hợp: đọc OBJ của MakeHuman, cắt phần đầu, ghi định dạng H3D gọn cho app.

Định dạng H3D (little-endian, cả file nén gzip), đọc bởi Mesh3D.kt:
  'H3D1'
  u32 số đỉnh, u32 số chỉ số, u8 cờ (bit0 có UV, bit1 chỉ số 32 bit)
  f32×3 góc nhỏ nhất, f32×3 kích thước hộp bao (để giải lượng tử vị trí)
  u16×3 vị trí mỗi đỉnh (lượng tử trong hộp bao)
  i8×3  pháp tuyến mỗi đỉnh (×127)
  u16×2 UV mỗi đỉnh (nếu có, ×65535, v đã lật theo OpenGL)
  u8 số phần; mỗi phần: u8 loại (0 da, 1 mắt, 2 tóc, 3 lông mi), u32 chỉ số bắt đầu, u32 số chỉ số
  chỉ số tam giác (u16 hoặc u32)
Toạ độ: đơn vị MakeHuman (dm), y hướng lên, mặt nhìn về +z, gốc ở tâm đầu (giữa hai mắt, lùi nửa đầu).
"""
import gzip
import struct

import numpy as np

KIND_SKIN, KIND_EYE, KIND_HAIR, KIND_LASH = 0, 1, 2, 3


def read_obj(path):
    """Đọc OBJ thành (v, vt, nhóm → danh sách mặt). Mỗi mặt là danh sách (chỉ số v, chỉ số vt hoặc -1)."""
    v, vt, groups = [], [], {}
    cur = groups.setdefault("default", [])
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            if line.startswith("v "):
                v.append([float(x) for x in line.split()[1:4]])
            elif line.startswith("vt "):
                vt.append([float(x) for x in line.split()[1:3]])
            elif line.startswith("g "):
                cur = groups.setdefault(line.split(None, 1)[1].strip(), [])
            elif line.startswith("f "):
                face = []
                for tok in line.split()[1:]:
                    parts = tok.split("/")
                    vi = int(parts[0]) - 1
                    ti = int(parts[1]) - 1 if len(parts) > 1 and parts[1] else -1
                    face.append((vi, ti))
                cur.append(face)
    return np.array(v, np.float32), np.array(vt, np.float32) if vt else None, groups


def triangulate(faces):
    tris = []
    for face in faces:
        for i in range(1, len(face) - 1):
            tris.append((face[0], face[i], face[i + 1]))
    return tris


class Builder:
    """Gom nhiều phần (da, mắt, tóc) thành một mesh có đỉnh riêng theo cặp (v, vt)."""

    def __init__(self, v, vt):
        self.v, self.vt = v, vt
        self.key = {}
        self.pos, self.uv, self.idx, self.parts = [], [], [], []

    def _vert(self, vi, ti):
        k = (vi, ti)
        j = self.key.get(k)
        if j is None:
            j = len(self.pos)
            self.key[k] = j
            self.pos.append(self.v[vi])
            self.uv.append(self.vt[ti] if (self.vt is not None and ti >= 0) else (0.0, 0.0))
        return j

    def add(self, kind, faces):
        start = len(self.idx)
        for tri in triangulate(faces):
            self.idx.extend(self._vert(vi, ti) for vi, ti in tri)
        if len(self.idx) > start:
            self.parts.append((kind, start, len(self.idx) - start))

    def arrays(self):
        return np.array(self.pos, np.float32), np.array(self.uv, np.float32), np.array(self.idx, np.uint32)


def normals(pos, idx):
    n = np.zeros_like(pos)
    t = idx.reshape(-1, 3)
    fn = np.cross(pos[t[:, 1]] - pos[t[:, 0]], pos[t[:, 2]] - pos[t[:, 0]])
    for k in range(3):
        np.add.at(n, t[:, k], fn)
    ln = np.linalg.norm(n, axis=1, keepdims=True)
    ln[ln == 0] = 1
    return n / ln


def write_h3d(path, pos, nrm, uv, idx, parts):
    nv, ni = len(pos), len(idx)
    idx32 = nv > 65535
    flags = (1 if uv is not None else 0) | (2 if idx32 else 0)
    lo = pos.min(0)
    ext = np.maximum(pos.max(0) - lo, 1e-6)
    q = np.round((pos - lo) / ext * 65535).astype("<u2")
    nq = np.clip(np.round(nrm * 127), -127, 127).astype("i1")
    out = bytearray(b"H3D1")
    out += struct.pack("<IIB", nv, ni, flags)
    out += struct.pack("<6f", *lo.tolist(), *ext.tolist())
    out += q.tobytes() + nq.tobytes()
    if uv is not None:
        uq = np.round(np.clip(np.column_stack([uv[:, 0], 1.0 - uv[:, 1]]), 0, 1) * 65535).astype("<u2")
        out += uq.tobytes()
    out += struct.pack("<B", len(parts))
    for kind, start, count in parts:
        out += struct.pack("<BII", kind, start, count)
    out += idx.astype("<u4" if idx32 else "<u2").tobytes()
    data = gzip.compress(bytes(out), compresslevel=9, mtime=0)
    with open(path, "wb") as f:
        f.write(data)
    return len(data)


def read_h3d(path):
    raw = gzip.decompress(open(path, "rb").read())
    assert raw[:4] == b"H3D1"
    nv, ni, flags = struct.unpack_from("<IIB", raw, 4)
    o = 13
    lo = np.array(struct.unpack_from("<3f", raw, o), np.float32)
    ext = np.array(struct.unpack_from("<3f", raw, o + 12), np.float32)
    o += 24
    pos = np.frombuffer(raw, "<u2", nv * 3, o).reshape(-1, 3).astype(np.float32) / 65535 * ext + lo
    o += nv * 6
    nrm = np.frombuffer(raw, "i1", nv * 3, o).reshape(-1, 3).astype(np.float32) / 127
    o += nv * 3
    uv = None
    if flags & 1:
        uv = np.frombuffer(raw, "<u2", nv * 2, o).reshape(-1, 2).astype(np.float32) / 65535
        o += nv * 4
    (np_,) = struct.unpack_from("<B", raw, o)
    o += 1
    parts = []
    for _ in range(np_):
        parts.append(struct.unpack_from("<BII", raw, o))
        o += 9
    idx = np.frombuffer(raw, "<u4" if flags & 2 else "<u2", ni, o).astype(np.uint32)
    return pos, nrm, uv, idx, parts


def head_frame(v, groups):
    """Gốc toạ độ của đầu: giữa hai mắt theo x, ngang mắt theo y, lùi về giữa sọ theo z. Trả (gốc, cao đầu)."""
    eyes = []
    for g in ("helper-l-eye", "helper-r-eye"):
        ids = sorted({vi for face in groups[g] for vi, _ in face})
        eyes.append(v[ids].mean(0))
    mid = (eyes[0] + eyes[1]) / 2
    body = sorted({vi for face in groups["body"] for vi, _ in face})
    top = v[body, 1].max()
    head_h = (top - mid[1]) * 2.1
    origin = np.array([mid[0], mid[1], mid[2] - head_h * 0.38], np.float32)
    return origin, head_h, eyes


def card_groups(pos, idx):
    """Nhãn nhóm liền nhau cho từng tam giác (một lọn/thẻ tóc là một nhóm). Đỉnh trùng vị trí coi là nối nhau."""
    t = idx.reshape(-1, 3)
    _, weld = np.unique(np.round(pos * 1e4).astype(np.int64), axis=0, return_inverse=True)
    weld = weld.reshape(-1)
    parent = np.arange(weld.max() + 1)
    a = weld[t].reshape(-1, 3)
    edges = np.concatenate([a[:, [0, 1]], a[:, [1, 2]]])
    while True:
        # Gộp mỗi cạnh về nhãn nhỏ hơn, rồi nén đường đi tới gốc.
        pa, pb = parent[edges[:, 0]], parent[edges[:, 1]]
        lo = np.minimum(pa, pb)
        before = parent.copy()
        np.minimum.at(parent, pa, lo)
        np.minimum.at(parent, pb, lo)
        while True:
            nxt = parent[parent]
            if np.array_equal(nxt, parent):
                break
            parent = nxt
        if np.array_equal(parent, before):
            break
    return parent[a[:, 0]]


def thin_cards(pos, uv, idx, max_tris, seed=7):
    """Bớt đều số lọn tóc (giữ nguyên từng lọn, không méo UV) cho tới khi còn ≤ max_tris tam giác.
    Trả (pos, uv, idx) đã gọn chỉ còn đỉnh dùng tới. Nhóm lớn nhất (thường là da đầu) luôn giữ."""
    tri = card_groups(pos, idx)
    labels, inv, counts = np.unique(tri, return_inverse=True, return_counts=True)
    order = np.random.default_rng(seed).permutation(len(labels))
    big = int(np.argmax(counts))
    order = np.concatenate([[big], order[order != big]])
    keep_lab = np.zeros(len(labels), bool)
    total = 0
    for g in order:
        if total + counts[g] > max_tris and keep_lab.any():
            continue
        keep_lab[g] = True
        total += counts[g]
    t = idx.reshape(-1, 3)[keep_lab[inv]]
    used, new = np.unique(t, return_inverse=True)
    return pos[used], uv[used], new.reshape(-1).astype(np.uint32)
