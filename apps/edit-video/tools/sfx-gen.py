#!/usr/bin/env python3
"""
Tổng hợp bộ hiệu ứng âm thanh (SFX, mục E3 của CAPCUT-PARITY.md) bằng thuật toán: sóng sin, quét tần số, tiếng ồn lọc,
bao biên. Không lấy âm thanh của ai nên không vướng bản quyền. 8 nhóm x 8 = 64 tiếng, mỗi tiếng 0,1–3 giây.

    python3 apps/edit-video/tools/sfx-gen.py

Ghi assets/sfx/<mã>.m4a (AAC 64 kb/s mono 44,1 kHz), src/resources/sfxCatalog.gen.ts (danh mục, hàm thuần) và
src/resources/sfxFiles.gen.ts (bảng require tĩnh cho Metro). Chạy lại ra đúng file cũ (hạt giống cố định). Cần ffmpeg
và numpy.
"""
import os
import subprocess
import tempfile
import wave

import numpy as np

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'assets', 'sfx')
CATALOG = os.path.join(HERE, '..', 'src', 'resources', 'sfxCatalog.gen.ts')
FILES = os.path.join(HERE, '..', 'src', 'resources', 'sfxFiles.gen.ts')


def t_of(sec):
    return np.arange(int(sec * SR)) / SR


def noise(n, seed):
    return np.random.default_rng(seed).standard_normal(n)


def lowpass(x, fc):
    """Lọc thông thấp một cực; fc là số hoặc mảng (Hz) theo từng mẫu."""
    fc = np.broadcast_to(np.asarray(fc, dtype=float), x.shape)
    a = np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x)
    prev = 0.0
    for i in range(len(x)):
        prev = (1 - a[i]) * x[i] + a[i] * prev
        y[i] = prev
    return y


def bandpass(x, lo, hi):
    return lowpass(x, hi) - lowpass(x, lo)


def adsr(n, a=0.005, r=0.1, curve=4.0):
    """Lên nhanh, giảm theo hàm mũ tới hết."""
    t = np.arange(n) / SR
    e = np.exp(-curve * t / max(n / SR, 1e-3))
    ai = t < a
    e[ai] *= t[ai] / a
    ri = t > n / SR - r
    e[ri] *= np.clip((n / SR - t[ri]) / r, 0, 1)
    return e


def sweep(f0, f1, sec, shape='exp'):
    t = t_of(sec)
    if shape == 'exp':
        f = f0 * (f1 / f0) ** (t / sec)
    else:
        f = f0 + (f1 - f0) * t / sec
    return np.sin(2 * np.pi * np.cumsum(f) / SR), f


def tone(freq, sec, harm=(1.0,), decay=4.0):
    t = t_of(sec)
    x = sum(a * np.sin(2 * np.pi * freq * (k + 1) * t) for k, a in enumerate(harm))
    return x * adsr(len(t), curve=decay)


def place(total_sec, parts):
    """Ghép các mảnh (thời điểm giây, tín hiệu) vào một rãnh."""
    out = np.zeros(int(total_sec * SR))
    for at, x in parts:
        i = int(at * SR)
        j = min(len(out), i + len(x))
        out[i:j] += x[: j - i]
    return out


# ------------------------------------------------------------------ Từng nhóm


def whoosh(sec, lo, hi, seed, rev=False):
    n = int(sec * SR)
    t = np.arange(n) / SR
    bell = np.sin(np.pi * t / sec) ** 2
    fc = lo + (hi - lo) * (t / sec if not rev else 1 - t / sec)
    x = bandpass(noise(n, seed), fc * 0.5, fc) * bell
    return x


def boing(f0, sec, wob):
    t = t_of(sec)
    f = f0 * (1 + 0.5 * np.exp(-6 * t) * np.sin(2 * np.pi * wob * t))
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * adsr(len(t), curve=5)


def pop(f0, f1, sec):
    x, _ = sweep(f0, f1, sec)
    return x * adsr(len(x), a=0.001, curve=8)


def click(seed, sec=0.03, fc=4000):
    n = int(sec * SR)
    return bandpass(noise(n, seed), fc / 3, fc) * adsr(n, a=0.0005, curve=12)


def impact(seed, sec, body):
    n = int(sec * SR)
    thump, _ = sweep(body * 2.5, body, sec)
    crack = lowpass(noise(n, seed), 2500) * np.exp(-30 * np.arange(n) / SR)
    return (thump * 0.9 + crack * 0.6) * adsr(n, a=0.001, curve=6)


def sparkle(seed, sec, base, count):
    rng = np.random.default_rng(seed)
    parts = []
    for k in range(count):
        at = rng.uniform(0, sec * 0.7)
        f = base * 2 ** (rng.integers(0, 24) / 12)
        parts.append((at, tone(f, 0.35, harm=(1.0, 0.3), decay=7) * rng.uniform(0.3, 0.8)))
    return place(sec, parts)


def arpeggio(freqs, step, note_sec, harm=(1.0, 0.4, 0.2), decay=5):
    return place(step * len(freqs) + note_sec, [(i * step, tone(f, note_sec, harm, decay)) for i, f in enumerate(freqs)])


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def build():
    S = []

    def add(gid, name, x):
        S.append((gid, name, x))

    # Chuyển cảnh
    add('transition', 'Vút nhanh', whoosh(0.45, 400, 6000, 1))
    add('transition', 'Vút chậm', whoosh(1.1, 300, 4000, 2))
    add('transition', 'Vút ngược', whoosh(0.7, 300, 5000, 3, rev=True))
    add('transition', 'Lướt gió', whoosh(1.4, 200, 2500, 4))
    add('transition', 'Quét lên', sweep(200, 2000, 0.9)[0] * np.sin(np.pi * t_of(0.9) / 0.9) ** 2 * 0.6
        + whoosh(0.9, 500, 5000, 5) * 0.5)
    add('transition', 'Quét xuống', sweep(1800, 150, 0.9)[0] * np.sin(np.pi * t_of(0.9) / 0.9) ** 2 * 0.6
        + whoosh(0.9, 500, 4000, 6, rev=True) * 0.5)
    add('transition', 'Dâng dần', whoosh(2.2, 150, 7000, 7) * np.linspace(0.2, 1, int(2.2 * SR)) ** 2
        + sweep(100, 900, 2.2)[0] * np.linspace(0, 0.5, int(2.2 * SR)))
    add('transition', 'Hút vào', whoosh(0.8, 6000, 300, 8))

    # Vui nhộn
    add('funny', 'Lò xo', boing(220, 0.8, 18))
    add('funny', 'Lò xo cao', boing(440, 0.6, 24))
    add('funny', 'Bóng nổ', pop(900, 200, 0.12))
    add('funny', 'Bụp', pop(500, 90, 0.18))
    add('funny', 'Chút chít', sweep(1400, 2600, 0.12)[0] * adsr(int(0.12 * SR), curve=3) * 0.8)
    add('funny', 'Trượt dây đàn', sweep(1200, 200, 0.7, 'lin')[0] * adsr(int(0.7 * SR), curve=2))
    add('funny', 'Kèn hụt', arpeggio([hz(62), hz(61), hz(60), hz(59)], 0.32, 0.6, (1.0, 0.6, 0.4, 0.3), 2))
    add('funny', 'Nhảy lên', sweep(300, 1200, 0.25)[0] * adsr(int(0.25 * SR), curve=3))

    # Giao diện
    add('ui', 'Bấm nhẹ', place(0.15, [(0, click(11))]))
    add('ui', 'Bấm hai lần', place(0.2, [(0, click(12)), (0.09, click(13))]))
    add('ui', 'Ting', tone(hz(88), 0.6, (1.0, 0.25), 6))
    add('ui', 'Ting ting', place(0.8, [(0, tone(hz(84), 0.5, (1.0, 0.2), 6)), (0.14, tone(hz(91), 0.6, (1.0, 0.2), 6))]))
    add('ui', 'Thông báo', arpeggio([hz(72), hz(76), hz(79)], 0.09, 0.45))
    add('ui', 'Báo lỗi', place(0.5, [(0, tone(220, 0.18, (1.0, 0.5, 0.3), 2)), (0.2, tone(196, 0.25, (1.0, 0.5, 0.3), 2))]))
    add('ui', 'Gõ phím', place(1.2, [(i * 0.11 + (i % 3) * 0.02, click(20 + i, 0.025, 3000 + 300 * (i % 4))) for i in range(10)]))
    add('ui', 'Chụp ảnh', place(0.3, [(0, click(31, 0.04, 6000) * 1.2), (0.12, click(32, 0.06, 3000))]))

    # Va chạm
    add('impact', 'Đấm', impact(41, 0.35, 70))
    add('impact', 'Đập mạnh', impact(42, 0.7, 45))
    add('impact', 'Trống lớn', tone(55, 1.2, (1.0, 0.3), 4) + lowpass(noise(int(1.2 * SR), 43), 400) * adsr(int(1.2 * SR), curve=20) * 0.5)
    add('impact', 'Rơi bịch', impact(44, 0.4, 90) * 0.8)
    add('impact', 'Va kim loại', place(1.5, [(0, tone(523, 1.5, (1.0, 0.7, 0.5, 0.45, 0.3), 3) * 0.6), (0, click(45, 0.05, 8000))]))
    add('impact', 'Kính vỡ', place(1.2, [(0, click(46, 0.08, 9000) * 1.5)] +
                                    [(0.03 + k * 0.05, tone(2000 + 400 * k, 0.4, (1.0, 0.5), 9) * 0.3) for k in range(8)]))
    add('impact', 'Nổ xa', lowpass(noise(int(2.0 * SR), 47), np.linspace(1500, 120, int(2.0 * SR))) * adsr(int(2.0 * SR), a=0.003, curve=4) * 2)
    add('impact', 'Điện giật', bandpass(noise(int(0.6 * SR), 48), 800, 5000) * (np.sin(2 * np.pi * 60 * t_of(0.6)) > 0) * adsr(int(0.6 * SR), curve=3))

    # Phép thuật
    add('magic', 'Lấp lánh', sparkle(51, 1.4, 1500, 14))
    add('magic', 'Bụi tiên', sparkle(52, 2.0, 2000, 22) * 0.8)
    add('magic', 'Hiện ra', arpeggio([hz(n) for n in (72, 76, 79, 84, 88)], 0.06, 0.6, (1.0, 0.3), 5))
    add('magic', 'Biến mất', arpeggio([hz(n) for n in (88, 84, 79, 76, 72)], 0.06, 0.6, (1.0, 0.3), 5))
    add('magic', 'Phép màu', sparkle(53, 1.6, 900, 12) + sweep(400, 2400, 1.6)[0] * np.sin(np.pi * t_of(1.6) / 1.6) * 0.25)
    add('magic', 'Thăng cấp', arpeggio([hz(n) for n in (60, 64, 67, 72, 76, 79, 84)], 0.07, 0.4, (1.0, 0.5, 0.25), 4))
    add('magic', 'Tia sáng', sweep(3000, 800, 0.5)[0] * adsr(int(0.5 * SR), curve=4) * 0.6 + sparkle(54, 0.5, 2500, 5) * 0.5)
    add('magic', 'Chuông gió', sparkle(55, 2.5, 1200, 16) * 0.9)

    # Cảm xúc
    add('emotion', 'Tada', place(1.2, [(0, tone(hz(72), 1.0, (1.0, 0.5, 0.3), 3)), (0.0, tone(hz(76), 1.0, (1.0, 0.4), 3)),
                                      (0.0, tone(hz(79), 1.0, (1.0, 0.4), 3))]) * 0.6)
    add('emotion', 'Hồi hộp', place(2.0, [(i * 0.06, impact(60 + i, 0.08, 180) * 0.5) for i in range(30)]))
    add('emotion', 'Thắng cuộc', arpeggio([hz(n) for n in (67, 72, 76, 79, 84)], 0.12, 0.7, (1.0, 0.5, 0.3), 3))
    add('emotion', 'Buồn', arpeggio([hz(n) for n in (69, 65, 62, 57)], 0.35, 0.8, (1.0, 0.3), 2) * 0.8)
    add('emotion', 'Bất ngờ', sweep(300, 1500, 0.3)[0] * adsr(int(0.3 * SR), curve=2) * 0.7 + impact(66, 0.3, 120) * 0.5)
    add('emotion', 'Nhịp tim', place(2.0, [(at, tone(50, 0.18, (1.0, 0.4), 8)) for at in (0, 0.22, 1.0, 1.22)]) * 1.4)
    add('emotion', 'Đúng rồi', place(0.6, [(0, tone(hz(76), 0.3, (1.0, 0.3), 5)), (0.12, tone(hz(84), 0.45, (1.0, 0.3), 5))]))
    add('emotion', 'Sai rồi', place(0.7, [(0, tone(150, 0.3, (1.0, 0.8, 0.6), 2)), (0.32, tone(120, 0.35, (1.0, 0.8, 0.6), 2))]) * 0.6)

    # Đồ vật
    add('object', 'Đồng hồ tích tắc', place(2.0, [(i * 0.5, click(70 + i, 0.02, 5000 if i % 2 else 3500)) for i in range(4)]))
    add('object', 'Chuông cửa', place(1.6, [(0, tone(hz(76), 0.8, (1.0, 0.4, 0.2), 3)), (0.45, tone(hz(72), 1.1, (1.0, 0.4, 0.2), 3))]))
    add('object', 'Chuông chùa', tone(196, 3.0, (1.0, 0.0, 0.6, 0.0, 0.4, 0.25), 1.6) * 0.8)
    add('object', 'Tiếng bước chân', place(2.0, [(i * 0.45, impact(80 + i, 0.12, 110) * 0.5) for i in range(4)]))
    add('object', 'Mở nắp lon', place(0.6, [(0, click(85, 0.03, 5000) * 1.4),
                                          (0.02, bandpass(noise(int(0.5 * SR), 86), 2000, 8000) * adsr(int(0.5 * SR), curve=5) * 0.5)]))
    add('object', 'Tiền rơi', sparkle(87, 1.0, 2600, 9))
    add('object', 'Lật trang', bandpass(noise(int(0.4 * SR), 88), 600, 6000) * np.sin(np.pi * t_of(0.4) / 0.4) ** 3 * 0.8)
    add('object', 'Còi xe', tone(400, 0.6, (1.0, 0.0, 0.33, 0.0, 0.2), 0.5) + tone(500, 0.6, (1.0, 0.0, 0.33, 0.0, 0.2), 0.5))

    # Thiên nhiên
    add('nature', 'Gió thổi', lowpass(noise(int(3.0 * SR), 91), 500 + 300 * np.sin(2 * np.pi * 0.4 * t_of(3.0))) *
        np.sin(np.pi * t_of(3.0) / 3.0) * 2.5)
    add('nature', 'Mưa rơi', bandpass(noise(int(3.0 * SR), 92), 1200, 9000) * np.sin(np.pi * t_of(3.0) / 3.0) ** 0.5 * 0.5
        + sparkle(93, 3.0, 3000, 30) * 0.15)
    add('nature', 'Sấm', lowpass(noise(int(3.0 * SR), 94), np.linspace(900, 90, int(3.0 * SR))) * adsr(int(3.0 * SR), a=0.05, curve=2.5) * 3)
    add('nature', 'Sóng biển', lowpass(noise(int(3.0 * SR), 95), 1500) * (0.3 + 0.7 * np.sin(np.pi * t_of(3.0) / 3.0) ** 2) * 1.2)
    add('nature', 'Chim hót', place(2.0, [(at, sweep(3000 + 400 * k, 4200 + 300 * k, 0.12)[0] * adsr(int(0.12 * SR), curve=2) * 0.6)
                                         for k, at in enumerate((0, 0.18, 0.32, 0.9, 1.05, 1.2))]))
    add('nature', 'Dế kêu', place(2.0, [(i * 0.25, np.sin(2 * np.pi * 4500 * t_of(0.12)) * (np.sin(2 * np.pi * 60 * t_of(0.12)) > 0) * 0.4)
                                       for i in range(8)]))
    add('nature', 'Lửa tí tách', place(2.5, [(at, click(100 + k, 0.02, 3500) * 0.8) for k, at in
                                            enumerate(np.random.default_rng(99).uniform(0, 2.4, 25))])
        + lowpass(noise(int(2.5 * SR), 101), 300) * 0.4)
    add('nature', 'Suối chảy', bandpass(noise(int(3.0 * SR), 102), 700, 4000) * (0.7 + 0.3 * np.sin(2 * np.pi * 3 * t_of(3.0))) * 0.6)
    return S


GROUPS = [
    ('transition', 'Chuyển cảnh'),
    ('funny', 'Vui nhộn'),
    ('ui', 'Giao diện'),
    ('impact', 'Va chạm'),
    ('magic', 'Phép thuật'),
    ('emotion', 'Cảm xúc'),
    ('object', 'Đồ vật'),
    ('nature', 'Thiên nhiên'),
]


def render(x, path):
    # Bỏ một chiều, mờ 5 ms hai đầu, chuẩn hoá đỉnh -3 dBFS (hiệu ứng ngắn nên đo theo đỉnh, không theo RMS).
    x = x - np.mean(x)
    f = min(len(x) // 4, int(0.005 * SR))
    if f > 0:
        x[:f] *= np.linspace(0, 1, f)
        x[-f:] *= np.linspace(1, 0, f)
    # Sóng vuông và tiếng gõ dội đỉnh thêm khi nén AAC: để đỉnh ở -5 dBFS và chặn mềm.
    x = np.tanh(x * (0.75 / max(float(np.max(np.abs(x))), 1e-6)) * 1.2) * 0.6
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'x.wav')
        with wave.open(wav, 'wb') as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-c:a', 'aac', '-b:a', '64k', '-ac', '1',
                        '-movflags', '+faststart', path], check=True)
    return int(len(x) * 1000 / SR)


def main():
    os.makedirs(OUT, exist_ok=True)
    sounds = build()
    counter = {}
    items = []
    total = 0
    for gid, name, x in sounds:
        counter[gid] = counter.get(gid, 0) + 1
        sid = f'sfx-{gid}-{counter[gid]}'
        path = os.path.join(OUT, sid + '.m4a')
        ms = render(np.asarray(x, dtype=float), path)
        size = os.path.getsize(path)
        total += size
        items.append((sid, name, gid, ms))
    names = [i[1] for i in items]
    assert len(set(names)) == len(names), 'tên trùng'
    lines = [
        '// Sinh bởi tools/sfx-gen.py, đừng sửa tay. Chạy lại script để đổi.',
        "import type { SfxGroup, SfxSound } from './sfxList';",
        '',
        'export const SFX_GROUPS: SfxGroup[] = [',
    ]
    for gid, label in GROUPS:
        lines.append(f"  {{ id: '{gid}', label: '{label}' }},")
    lines += ['];', '', 'export const SFX_SOUNDS: SfxSound[] = [']
    for sid, name, gid, ms in items:
        lines.append(f"  {{ id: '{sid}', name: '{name}', group: '{gid}', durationMs: {ms} }},")
    lines += ['];', '']
    with open(CATALOG, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))
    lines = [
        '// Sinh bởi tools/sfx-gen.py, đừng sửa tay. Bảng require tĩnh (Metro cần đường dẫn viết thẳng).',
        'export const SFX_FILES: Record<string, number> = {',
    ]
    for sid, *_ in items:
        lines.append(f"  '{sid}': require('../../assets/sfx/{sid}.m4a'),")
    lines += ['};', '']
    with open(FILES, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))
    print(f'{len(items)} tiếng, tổng {total / 1024:.0f} KB')


if __name__ == '__main__':
    main()
