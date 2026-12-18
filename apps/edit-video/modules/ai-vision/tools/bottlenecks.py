"""
Tính véc-tơ phong cách (100 số) cho từng mẫu bằng mô hình dự đoán Magenta, ghi styles.json cho native, ảnh nhỏ
xem trước (WebP) cho giao diện, và ảnh thử để xem bằng mắt.

Dùng: python -I bottlenecks.py <predict.tflite> <transfer_dyn.tflite> <thư mục ảnh tranh> <thư mục ảnh tự vẽ>
       <ảnh thử> <thư mục ra>
"""
import json
import sys
import numpy as np
import tensorflow as tf
from PIL import Image

predict_path, transfer_path, paint_dir, synth_dir, test_img, out = sys.argv[1:7]

STYLES = [
    ("starry-night", paint_dir + "/starry_night.jpg"),
    ("great-wave", paint_dir + "/wave.jpg"),
    ("scream", paint_dir + "/the_scream.jpg"),
    ("kandinsky", paint_dir + "/kandinsky7.jpg"),
    ("turner", paint_dir + "/shipwreck.jpg"),
    ("udnie", paint_dir + "/udnie.jpg"),
    ("matisse", paint_dir + "/woman-with-hat-matisse.jpg"),
    ("stained-glass", synth_dir + "/stained_glass.png"),
    ("pop-art", synth_dir + "/pop_art.png"),
    ("lacquer", synth_dir + "/lacquer.png"),
    ("ink", synth_dir + "/ink.png"),
]


def center_square(img, size):
    w, h = img.size
    s = min(w, h)
    img = img.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s))
    return img.resize((size, size), Image.BICUBIC)


pred = tf.lite.Interpreter(model_path=predict_path)
pred.allocate_tensors()
pin = pred.get_input_details()[0]["index"]
pout = pred.get_output_details()[0]["index"]

vecs = {}
for sid, path in STYLES:
    img = center_square(Image.open(path).convert("RGB"), 256)
    x = (np.asarray(img, np.float32) / 255.0)[None]
    pred.set_tensor(pin, x)
    pred.invoke()
    v = pred.get_tensor(pout).reshape(-1)
    vecs[sid] = [round(float(a), 5) for a in v]
    center_square(Image.open(path).convert("RGB"), 128).save(out + "/thumbs/" + sid + ".webp", quality=72, method=6)

json.dump({"v": 1, "size": 100, "styles": vecs}, open(out + "/styles.json", "w"), separators=(",", ":"))

tr = tf.lite.Interpreter(model_path=transfer_path)
ins = tr.get_input_details()
ci = [t for t in ins if t["shape_signature"][3] == 3][0]["index"]
bi = [t for t in ins if t["shape_signature"][3] == 100][0]["index"]
photo = Image.open(test_img).convert("RGB")
w, h = photo.size
k = 768 / max(w, h)
W, H = int(w * k) // 4 * 4, int(h * k) // 4 * 4
photo = photo.resize((W, H), Image.BICUBIC)
tr.resize_tensor_input(ci, [1, H, W, 3])
tr.allocate_tensors()
tiles = []
for sid, _ in STYLES:
    tr.set_tensor(ci, (np.asarray(photo, np.float32) / 255.0)[None])
    tr.set_tensor(bi, np.array(vecs[sid], np.float32).reshape(1, 1, 1, 100))
    tr.invoke()
    o = tr.get_tensor(tr.get_output_details()[0]["index"])[0]
    tiles.append(Image.fromarray((np.clip(o, 0, 1) * 255).astype(np.uint8)).resize((W // 2, H // 2)))
sheet = Image.new("RGB", (W // 2 * 6, H // 2 * 2))
for i, t in enumerate(tiles):
    sheet.paste(t, ((i % 6) * (W // 2), (i // 6) * (H // 2)))
sheet.save(out + "/sheet.jpg", quality=85)
print("ok", W, H)
