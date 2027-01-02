#!/usr/bin/env python3
"""Đo điểm ảnh video xuất của e2e 24 (lớp video, độ rõ 50%, phông xanh).

Dùng: layer-check.py <video xuất>

Video chính đỏ; lớp chồng (nền xanh lá, ô xanh dương giữa) nằm giữa khung, rộng 50%, độ rõ 50%, phông xanh #00FF00.
Lấy khung ở giây 1,5, thu về 1280x720, đo trung bình các ô 24×24 px:
  giữa (640, 360)  — ô xanh dương rõ 50% trên đỏ: tím (R và B 80–180, G < 70);
  trong lớp (410, 360) — vùng xanh lá bị xoá: đỏ (R > 180, G < 70, B < 70);
  ngoài lớp (120, 120) — đỏ.
Không có độ rõ thì giữa ra xanh dương; không có phông xanh thì trong lớp ra vàng (đỏ + xanh lá).
"""
import os
import subprocess
import sys

W, H = 1280, 720


def frame(path: str) -> bytes:
    return subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-ss", "1.5", "-i", path, "-frames:v", "1",
         "-vf", f"scale={W}:{H}", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
        check=True, capture_output=True,
    ).stdout


def patch(px: bytes, cx: int, cy: int, r: int = 12) -> tuple[float, float, float]:
    s = [0, 0, 0]
    n = 0
    for y in range(cy - r, cy + r):
        for x in range(cx - r, cx + r):
            i = (y * W + x) * 3
            s[0] += px[i]
            s[1] += px[i + 1]
            s[2] += px[i + 2]
            n += 1
    return s[0] / n, s[1] / n, s[2] / n


def main() -> int:
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    if not os.path.isfile(sys.argv[1]):
        print("FAIL: không có video xuất")
        return 1
    px = frame(sys.argv[1])
    if len(px) != W * H * 3:
        print("FAIL: không đọc được khung")
        return 1
    checks = [
        ("giữa: ô xanh dương rõ 50% trên đỏ", (640, 360), lambda r, g, b: 80 <= r <= 180 and 80 <= b <= 180 and g < 70),
        ("trong lớp: nền xanh lá bị phông xanh xoá", (410, 360), lambda r, g, b: r > 180 and g < 70 and b < 70),
        ("ngoài lớp: video chính", (120, 120), lambda r, g, b: r > 180 and g < 70 and b < 70),
    ]
    ok = True
    for name, (x, y), test in checks:
        r, g, b = patch(px, x, y)
        good = test(r, g, b)
        ok = ok and good
        print(f"{'đạt' if good else 'HỎNG'}  {name}: RGB ({r:.0f}, {g:.0f}, {b:.0f}) tại ({x}, {y})")
    print("PASS: độ rõ và phông xanh của lớp video đúng" if ok else "FAIL: điểm ảnh không khớp")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
