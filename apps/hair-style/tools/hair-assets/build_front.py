"""Dựng ảnh mặt trước của tóc 3D làm mẫu thử lên ảnh chân dung (2D), cùng một khung hình cho mọi kiểu.

Đầu mẫu trung tính được dựng một lần ở cùng khung hình, rồi MediaPipe tìm viền mặt và hai mắt trên ảnh đó: các điểm
này (front_meta.json) dùng chung cho mọi kiểu vì camera không đổi. Mỗi kiểu chỉ khác ảnh tóc và độ sáng tóc.

    python build_front.py head                      ghi front_meta.json và template_head.jpg (cần mediapipe)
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


TEMPLATE = os.path.join(HERE, "..", "..", "modules", "hair-vision", "android", "src", "main", "assets",
                        "template_head.jpg")
# Viền mặt MediaPipe Face Mesh (36 điểm, từ đỉnh trán theo chiều kim đồng hồ), cùng quy ước FaceContour.FACE của ML Kit.
FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
             152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
EYE_A = [33, 133, 159, 145]
EYE_B = [362, 263, 386, 374]


def detect_face(rgb):
    """Viền mặt và hai mắt (trái rồi phải theo ảnh) bằng MediaPipe, như máy dò mặt làm trên ảnh người dùng."""
    import mediapipe as mp
    from mediapipe.tasks import python as mp_python
    from mediapipe.tasks.python import vision as mp_vision

    model = os.path.join(HERE, ".models", "face_landmarker.task")
    lm = mp_vision.FaceLandmarker.create_from_options(
        mp_vision.FaceLandmarkerOptions(base_options=mp_python.BaseOptions(model_asset_path=model), num_faces=1))
    res = lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb)))
    lm.close()
    if not res.face_landmarks:
        raise SystemExit("MediaPipe không thấy mặt trên đầu mẫu")
    h, w = rgb.shape[:2]
    pts = np.array([[p.x * w, p.y * h] for p in res.face_landmarks[0]])
    eyes = sorted([pts[EYE_A].mean(0), pts[EYE_B].mean(0)], key=lambda e: e[0])
    return pts[FACE_OVAL], eyes


def head_meta():
    """Viền mặt (36 điểm), hai mắt và màu da của đầu mẫu, đo bằng máy dò mặt trên chính ảnh đầu mẫu.

    Viền mặt của máy dò (ML Kit trên máy, MediaPipe ở đây) có đỉnh ở giữa trán, không phải chân tóc: điểm mẫu phải theo
    cùng quy ước đó, nếu không tóc bị kéo xuống trán. Ảnh đầu mẫu cũng được đưa vào app (template_head.jpg) để app đo
    lại bằng chính ML Kit trên máy, khỏi lệch giữa hai máy dò.
    """
    c = canvas(bg=BG)
    draw_head(c, torso=True)
    img = render3d.to_image(c, SS).convert("RGB")
    img.save(TEMPLATE, "JPEG", quality=85, optimize=True)
    rgb = np.asarray(img)
    oval, eyes = detect_face(rgb)
    px = rgb.astype(np.float32)
    # Màu da: vùng má dưới mắt.
    eye_d = float(eyes[1][0] - eyes[0][0])
    cy = int(eyes[0][1] + 0.55 * eye_d)
    patch = np.concatenate(
        [px[cy - 4 : cy + 4, int(e[0]) - 4 : int(e[0]) + 4].reshape(-1, 3) for e in eyes]
    )
    meta = {
        "w": W,
        "h": H,
        "oval": [[round(float(x), 1), round(float(y), 1)] for x, y in oval],
        "eyes": [[round(float(x), 1), round(float(y), 1)] for x, y in eyes],
        "skin": [int(round(float(k))) for k in patch.mean(0)],
    }
    json.dump(meta, open(META, "w"))
    os.makedirs(os.path.join(HERE, ".models"), exist_ok=True)
    from PIL import ImageDraw

    d = ImageDraw.Draw(img)
    d.line([tuple(p) for p in meta["oval"]] + [tuple(meta["oval"][0])], fill=(255, 0, 0), width=2)
    for e in meta["eyes"]:
        d.ellipse([e[0] - 4, e[1] - 4, e[0] + 4, e[1] + 4], outline=(0, 0, 255), width=2)
    img.save(os.path.join(HERE, ".models", "front_head.png"))
    print("front_meta.json:", len(meta["oval"]), "điểm viền mặt, mắt", meta["eyes"], "da", meta["skin"],
          "| template_head.jpg", round(os.path.getsize(TEMPLATE) / 1024, 1), "KB")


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
