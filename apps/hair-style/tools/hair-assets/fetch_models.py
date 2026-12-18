"""Tải hai mô hình MediaPipe công cụ cần (chỉ máy dev, không vào app) vào .models/.

    python fetch_models.py
"""
import os
import urllib.request

from hairlib import MODELS

URLS = {
    "face_landmarker.task": "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task",
    "hair_segmenter.tflite": "https://storage.googleapis.com/mediapipe-models/image_segmenter/hair_segmenter/float32/latest/hair_segmenter.tflite",
}

os.makedirs(MODELS, exist_ok=True)
for name, url in URLS.items():
    with urllib.request.urlopen(url, timeout=120) as r:
        data = r.read()
    with open(os.path.join(MODELS, name), "wb") as f:
        f.write(data)
    print(name, len(data) // 1024, "KB")
