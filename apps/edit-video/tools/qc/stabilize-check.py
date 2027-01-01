#!/usr/bin/env python3
"""Đo chống rung (C10, e2e 22): video xuất phải rung ít hơn hẳn video nguồn.

Dùng: stabilize-check.py <video xuất> <video nguồn>

Video nguồn của e2e là một ảnh tĩnh nhiều chi tiết bị cắt lệch đi một chút ở mỗi khung (máy quay rung, cảnh đứng
yên), nên mọi chuyển động trong nguồn đều là rung. Cả hai video được thu về 640x360 rồi đo bằng `vidstabdetect` của
ffmpeg: mỗi khung có nhiều véc-tơ chuyển động cục bộ (LM), lấy trung vị làm độ dịch của cả khung so với khung trước.
Độ rung = căn trung bình bình phương độ dịch (px/khung). Đạt khi độ rung của video xuất nhỏ hơn 50% của nguồn.
"""
import os
import re
import statistics
import subprocess
import sys
import tempfile

LM = re.compile(r"\(LM (-?\d+) (-?\d+) ")


def shake(path: str) -> tuple[float, int]:
    """Độ rung (px/khung ở 640x360) và số khung đo được."""
    with tempfile.TemporaryDirectory() as d:
        trf = os.path.join(d, "t.trf")
        subprocess.run(
            [
                "ffmpeg", "-loglevel", "error", "-y", "-i", path,
                "-vf", f"scale=640:360,vidstabdetect=shakiness=10:accuracy=15:result={trf}",
                "-f", "null", "-",
            ],
            check=True,
        )
        moves = []
        with open(trf, encoding="utf-8", errors="replace") as f:
            for line in f:
                if not line.startswith("Frame"):
                    continue
                pts = LM.findall(line)
                if len(pts) < 3:
                    continue
                dx = statistics.median(int(a) for a, _ in pts)
                dy = statistics.median(int(b) for _, b in pts)
                moves.append(dx * dx + dy * dy)
    if not moves:
        return 0.0, 0
    return (sum(moves) / len(moves)) ** 0.5, len(moves)


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    out, src = sys.argv[1], sys.argv[2]
    if not os.path.isfile(out):
        print("FAIL: không có video xuất")
        return 1
    s_src, n_src = shake(src)
    s_out, n_out = shake(out)
    print(f"độ rung (px/khung, 640x360): nguồn {s_src:.2f} ({n_src} khung), xuất {s_out:.2f} ({n_out} khung)")
    if n_src < 10 or n_out < 10 or s_src < 1.0:
        print("FAIL: không đo được (quá ít khung hoặc nguồn không rung)")
        return 1
    if s_out < 0.5 * s_src:
        print(f"PASS: chống rung giảm {100 * (1 - s_out / s_src):.0f}% độ rung")
        return 0
    print("FAIL: video xuất vẫn rung gần như nguồn")
    return 1


if __name__ == "__main__":
    sys.exit(main())
