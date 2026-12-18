"""Công cụ dựng mẫu tóc thật cho Tóc Hợp (chạy trên máy dev, không vào app).

Hàm hình học ở đây phải khớp với src/lib/warp.ts: cùng cách lấy 16 điểm viền mặt theo góc và cùng vòng điểm
ngoài, để mẫu tóc cắt ra từ ảnh chân dung khớp được lên mặt người dùng.
"""
import json
import math
import os

import cv2
import numpy as np
import mediapipe as mp
from mediapipe.tasks import python as mp_python
from mediapipe.tasks.python import vision as mp_vision

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.path.join(HERE, ".models")

# Viền mặt của MediaPipe Face Mesh (36 điểm, đi vòng từ đỉnh trán), tương đương FaceContour.FACE của ML Kit.
FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
             152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
LEFT_EYE = [33, 133, 159, 145]
RIGHT_EYE = [362, 263, 386, 374]

N_OVAL = 16
RINGS = (1.7, 2.6)


def _model(name):
    p = os.path.join(MODELS, name)
    if not os.path.exists(p):
        raise SystemExit(f"Thiếu {p}. Chạy: python fetch_models.py")
    return p


class Vision:
    def __init__(self):
        self.landmarker = mp_vision.FaceLandmarker.create_from_options(
            mp_vision.FaceLandmarkerOptions(
                base_options=mp_python.BaseOptions(model_asset_path=_model("face_landmarker.task")),
                num_faces=2,
            )
        )
        self.segmenter = mp_vision.ImageSegmenter.create_from_options(
            mp_vision.ImageSegmenterOptions(
                base_options=mp_python.BaseOptions(model_asset_path=_model("hair_segmenter.tflite")),
                output_confidence_masks=True,
            )
        )

    def face(self, rgb):
        """Viền mặt (36 điểm) và tâm hai mắt, tọa độ điểm ảnh; None nếu không thấy mặt."""
        h, w = rgb.shape[:2]
        res = self.landmarker.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
        if not res.face_landmarks:
            return None
        # Mặt lớn nhất.
        best = max(res.face_landmarks, key=lambda lm: (max(p.x for p in lm) - min(p.x for p in lm)))
        pts = np.array([[p.x * w, p.y * h] for p in best])
        return {
            "oval": pts[FACE_OVAL],
            "eyes": np.array([pts[LEFT_EYE].mean(0), pts[RIGHT_EYE].mean(0)]),
        }

    def hair(self, rgb):
        """Độ chắc chắn là tóc 0..1, cùng cỡ ảnh. Ảnh RGBA 4 kênh như module native."""
        rgba = np.dstack([rgb, np.full(rgb.shape[:2], 255, np.uint8)])
        res = self.segmenter.segment(mp.Image(image_format=mp.ImageFormat.SRGBA, data=np.ascontiguousarray(rgba)))
        masks = res.confidence_masks
        m = np.squeeze(masks[-1].numpy_view()).astype(np.float32)
        if m.shape[:2] != rgb.shape[:2]:
            m = cv2.resize(m, (rgb.shape[1], rgb.shape[0]), interpolation=cv2.INTER_LINEAR)
        return np.clip(m, 0, 1)


# ---------- hình học (giống src/lib/warp.ts) ----------

def _upright(oval, eyes):
    c = oval.mean(0)
    l, r = (eyes[0], eyes[1]) if eyes[0][0] <= eyes[1][0] else (eyes[1], eyes[0])
    ang = -math.atan2(r[1] - l[1], r[0] - l[0])
    return c, ang


def _rot(p, c, ang):
    s, k = math.sin(ang), math.cos(ang)
    d = p - c
    return np.stack([c[0] + d[..., 0] * k - d[..., 1] * s, c[1] + d[..., 0] * s + d[..., 1] * k], -1)


def _ray_hit(poly, c, theta):
    """Điểm xa nhất mà tia từ c theo góc theta cắt đa giác."""
    dx, dy = math.cos(theta), math.sin(theta)
    best = None
    n = len(poly)
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]
        ex, ey = b[0] - a[0], b[1] - a[1]
        den = dx * ey - dy * ex
        if abs(den) < 1e-9:
            continue
        t = ((a[0] - c[0]) * ey - (a[1] - c[1]) * ex) / den
        u = ((a[0] - c[0]) * dy - (a[1] - c[1]) * dx) / den
        if t > 0 and -1e-9 <= u <= 1 + 1e-9 and (best is None or t > best):
            best = t
    if best is None:
        return None
    return np.array([c[0] + dx * best, c[1] + dy * best])


def control_points(oval, eyes):
    """16 điểm viền mặt lấy đều theo góc (bắt đầu từ đỉnh trán) + 2 mắt + 2 vòng điểm ngoài."""
    oval = np.asarray(oval, float)
    eyes = np.asarray(eyes, float)
    c, ang = _upright(oval, eyes)
    up = _rot(oval, c, ang)
    ring = []
    for i in range(N_OVAL):
        th = -math.pi / 2 + 2 * math.pi * i / N_OVAL
        p = _ray_hit(up, c, th)
        if p is None:
            return None
        ring.append(p)
    ring = np.array(ring)
    pts = [ring]
    for f in RINGS:
        pts.append(c + (ring - c) * f)
    pts = np.concatenate(pts)
    pts = _rot(pts, c, -ang)
    return np.concatenate([pts, eyes])


def tps_fit(src, dst, reg=1e-3):
    src = np.asarray(src, float)
    dst = np.asarray(dst, float)
    n = len(src)
    scale = np.linalg.norm(src.max(0) - src.min(0)) or 1.0
    s = src / scale
    d2 = ((s[:, None, :] - s[None, :, :]) ** 2).sum(-1)
    K = np.where(d2 > 0, d2 * np.log(d2 + 1e-12), 0.0) + np.eye(n) * reg
    P = np.hstack([np.ones((n, 1)), s])
    A = np.zeros((n + 3, n + 3))
    A[:n, :n] = K
    A[:n, n:] = P
    A[n:, :n] = P.T
    b = np.zeros((n + 3, 2))
    b[:n] = dst
    coef = np.linalg.solve(A, b)
    return {"ctrl": s, "scale": scale, "w": coef[:n], "a": coef[n:]}


def tps_eval(t, pts):
    p = np.asarray(pts, float) / t["scale"]
    d2 = ((p[:, None, :] - t["ctrl"][None, :, :]) ** 2).sum(-1)
    U = np.where(d2 > 0, d2 * np.log(d2 + 1e-12), 0.0)
    return U @ t["w"] + t["a"][0] + p @ t["a"][1:]


def luminance(rgb):
    return (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]) / 255.0


def save_json(path, obj):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
