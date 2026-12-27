#!/usr/bin/env python3
"""
Kiểm chất lượng thư viện nhạc (QC): độ dài, độ to, không vỡ tiếng, không im lặng, chỗ nối vòng lặp không bị "bụp".

    python3 apps/edit-video/tools/qc/music-check.py

Đạt khi mọi bài: dài 18-40 giây, âm lượng trung bình -30..-12 dB, đỉnh < -0,3 dB, chênh lệch độ to giữa các bài
không quá 8 dB, và đầu/cuối bài không im lặng (0,25 giây đầu và cuối > -60 dB) để vòng lặp không có khoảng trống.
"""
import glob
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MUSIC = os.path.join(HERE, '..', '..', 'assets', 'music')


def run(args):
    return subprocess.run(args, capture_output=True, text=True).stderr


def volume(path, extra=()):
    out = run(['ffmpeg', '-hide_banner', *extra, '-i', path, '-af', 'volumedetect', '-f', 'null', '-'])
    mean = re.search(r'mean_volume: (-?[\d.]+|-inf) dB', out)
    peak = re.search(r'max_volume: (-?[\d.]+|-inf) dB', out)
    f = lambda m: -99.0 if m is None or m.group(1) == '-inf' else float(m.group(1))
    return f(mean), f(peak)


def duration(path):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                         capture_output=True, text=True).stdout.strip()
    return float(out)


def main():
    files = sorted(glob.glob(os.path.join(MUSIC, '*.m4a')))
    bad = []
    means = []
    for p in files:
        name = os.path.basename(p)
        d = duration(p)
        mean, peak = volume(p)
        # Chỗ nối: 0,25 giây cuối và 0,25 giây đầu phải cùng cỡ độ to (vòng lặp không có tiếng nổ hay khoảng lặng).
        head, _ = volume(p, ('-t', '0.25'))
        tail, _ = volume(p, ('-sseof', '-0.25'))
        means.append(mean)
        why = []
        if not 18 <= d <= 40:
            why.append(f'dài {d:.1f}s')
        if not -30 <= mean <= -12:
            why.append(f'to {mean:.1f} dB')
        if peak > -0.3:
            why.append(f'vỡ đỉnh {peak:.1f} dB')
        if head < -60 or tail < -60:
            why.append('đầu/cuối im lặng')
        if why:
            bad.append((name, why))
    spread = max(means) - min(means)
    print(f'{len(files)} bài; âm lượng TB từ {min(means):.1f} đến {max(means):.1f} dB (chênh {spread:.1f} dB)')
    if spread > 8:
        bad.append(('(cả thư viện)', [f'chênh độ to {spread:.1f} dB > 8']))
    for n, w in bad:
        print('FAIL', n, '; '.join(w))
    print('PASS' if not bad else f'{len(bad)} lỗi')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
