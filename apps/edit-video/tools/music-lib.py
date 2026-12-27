#!/usr/bin/env python3
"""
Soạn thư viện nhạc nền lớn cho Dựng Video (thêm ~92 bài vào 8 bài của music-gen.py, tổng 100), bằng thuật toán giống
music-gen.py: không lấy nhạc của ai nên không vướng bản quyền, đăng mạng xã hội không bị tắt tiếng. Mỗi bài là một
vòng lặp liền mạch ~25-30 giây; 12 phong cách x giọng x bước hoà âm x nhịp, hạt giống cố định nên chạy lại ra đúng
cùng bài.

    python3 apps/edit-video/tools/music-lib.py

Ghi assets/music/<mã>.m4a (AAC 64 kb/s stereo 44,1 kHz), src/resources/musicCatalog.gen.ts (danh mục, hàm thuần) và
src/resources/musicFiles.gen.ts (bảng require tĩnh cho Metro).
    --normalize-originals: đưa 8 bài của music-gen.py về cùng độ to.
Cần ffmpeg và numpy.
"""
import importlib.util
import os
import subprocess
import sys
import tempfile
import wave
from multiprocessing import Pool

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('musicgen', os.path.join(HERE, 'music-gen.py'))
mg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mg)

SR = mg.SR
OUT = os.path.join(HERE, '..', 'assets', 'music')
CATALOG = os.path.join(HERE, '..', 'src', 'resources', 'musicCatalog.gen.ts')
FILES = os.path.join(HERE, '..', 'src', 'resources', 'musicFiles.gen.ts')

KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
MAJOR = [0, 2, 4, 5, 7, 9, 11]
MINOR = [0, 2, 3, 5, 7, 8, 10]
IV = {'maj': [0, 4, 7], 'min': [0, 3, 7], 'maj7': [0, 4, 7, 11], 'min7': [0, 3, 7, 10], 'dom7': [0, 4, 7, 10],
      'sus2': [0, 2, 7], 'add9': [0, 4, 7, 14]}

# Bước hoà âm: (bậc 0-6, chất âm). Hai bộ: vui/sáng (trưởng) và buồn/kịch tính (thứ).
PROG_MAJOR = [
    [(0, 'maj'), (4, 'maj'), (5, 'min'), (3, 'maj')],
    [(0, 'maj'), (5, 'min'), (3, 'maj'), (4, 'maj')],
    [(5, 'min'), (3, 'maj'), (0, 'maj'), (4, 'maj')],
    [(0, 'maj'), (3, 'maj'), (5, 'min'), (4, 'maj')],
    [(1, 'min'), (4, 'maj'), (0, 'maj'), (0, 'maj')],
]
PROG_MAJOR7 = [
    [(0, 'maj7'), (5, 'min7'), (1, 'min7'), (4, 'dom7')],
    [(0, 'maj7'), (2, 'min7'), (3, 'maj7'), (4, 'dom7')],
    [(1, 'min7'), (4, 'dom7'), (0, 'maj7'), (5, 'min7')],
]
PROG_MINOR = [
    [(0, 'min'), (5, 'maj'), (2, 'maj'), (6, 'maj')],
    [(0, 'min'), (3, 'min'), (4, 'min'), (0, 'min')],
    [(0, 'min'), (6, 'maj'), (5, 'maj'), (6, 'maj')],
    [(0, 'min'), (3, 'min'), (6, 'maj'), (2, 'maj')],
]
PROG_MINOR7 = [
    [(0, 'min7'), (3, 'min7'), (6, 'dom7'), (2, 'maj7')],
    [(0, 'min7'), (5, 'maj7'), (2, 'maj7'), (6, 'dom7')],
]


def chords_for(key, minor, prog, octave):
    scale = MINOR if minor else MAJOR
    base = 12 * (octave + 1) + mg.NOTE[KEYS[key]]
    out = []
    for deg, kind in prog:
        root = base + scale[deg]
        out.append((root, [root + i for i in IV[kind]]))
    return out


def hzs(notes):
    return [mg.hz(x) for x in notes]


# ------------------------------------------------------------------------------------------- phong cách
# Mỗi hàm nhận (Song, chords[(root, notes)], rng) và đặt nhạc cụ vào bài. Chord ở quãng 8 thứ 3; bass hạ 1-2 quãng.


def st_lofi(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        s.add(mg.keys(hzs(c), s.dur(2), decay=1.4), bar * 4, 0.42)
        s.add(mg.keys(hzs(c), s.dur(2), decay=1.1), bar * 4 + 2.5, 0.3)
        s.add(mg.bass(mg.hz(root - 24), s.dur(1.6)), bar * 4, 0.45)
        s.add(mg.bass(mg.hz(root - 17), s.dur(1.2)), bar * 4 + 2.5, 0.35)
        if bar % 2 == 1:
            s.add(mg.keys([mg.hz(c[1] + 12)], s.dur(1.2), decay=0.8), bar * 4 + 3, 0.2, 0.25)
    for b in range(s.bars * 4):
        if b % 4 in (0, 2):
            s.add(mg.kick(s.dur(1)), b + (0.5 if b % 4 == 2 and r.random() < 0.5 else 0), 0.55)
        if b % 2 == 1:
            s.add(mg.snare(s.dur(1)), b, 0.3)
        s.add(mg.hat(s.dur(0.3)), b + 0.5, 0.1, 0.3)
    crackle = np.zeros(s.n)
    crackle[mg.rng.integers(0, s.n, 700)] = mg.rng.uniform(-1, 1, 700)
    s.l += mg.onepole_lp(crackle, 3000) * 0.12
    s.r += mg.onepole_lp(np.roll(crackle, 1999), 3000) * 0.12


def st_pop(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        for i, b in enumerate([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]):
            s.add(mg.pluck(mg.hz(c[i % 3] + (12 if i % 4 == 3 else 0)), s.dur(0.5)), bar * 4 + b, 0.3, -0.3 + 0.2 * (i % 3))
        s.add(mg.bass(mg.hz(root - 24), s.dur(1.8)), bar * 4, 0.55)
        s.add(mg.bass(mg.hz(root - 24), s.dur(1.8)), bar * 4 + 2, 0.45)
    mg.drums_four(s, 0.75, 0.45, 0.2, clap_=True)


def st_edm(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        for b in range(8):
            s.add(mg.bass(mg.hz(root - 24), s.dur(0.4), 'saw', 800), bar * 4 + b * 0.5 + 0.25, 0.45)
        s.add(mg.pad(hzs(c), s.dur(4), bright=2400), bar * 4, 0.22)
        if bar % 4 >= 2:
            for i in range(8):
                s.add(mg.pluck(mg.hz(c[i % 3] + 12), s.dur(0.25), bright=1), bar * 4 + i * 0.5, 0.18, 0.3)
    mg.drums_four(s, 1.0, 0.5, 0.3, clap_=True)


def st_cinematic(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        s.add(mg.pad(hzs(c) + [mg.hz(root - 12)], s.dur(4.2), bright=900, detune=0.006), bar * 4, 0.55)
        s.add(mg.bass(mg.hz(root - 24), s.dur(4)), bar * 4, 0.5)
        if bar >= s.bars // 3:
            for b in (0, 1.5, 3):
                s.add(mg.tom(s.dur(1.5), 85), bar * 4 + b, 0.55)
        if bar >= s.bars // 2:
            s.add(mg.snare(s.dur(1)), bar * 4 + 2, 0.25)


def st_ambient(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        s.add(mg.pad(hzs(c), s.dur(4.4), bright=1000), bar * 4, 0.5)
        for i, b in enumerate([0, 1.5, 2.5]):
            s.add(mg.keys([mg.hz(c[(i + 1) % len(c)] + 12)], s.dur(2), decay=1.4, tone=0.12), bar * 4 + b, 0.15, -0.3 + 0.3 * i)


def st_acoustic(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        for i, b in enumerate([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]):
            n = c[[0, 2, 1, 2, 0, 2, 1, 2][i] % len(c)] + (12 if i in (3, 7) else 0)
            s.add(mg.pluck(mg.hz(n), s.dur(0.6), decay=0.5), bar * 4 + b, 0.33, -0.3 + 0.15 * (i % 5))
        s.add(mg.bass(mg.hz(root - 24), s.dur(1.8), 'tri'), bar * 4, 0.45)
    for b in range(s.bars * 4):
        if b % 4 == 0:
            s.add(mg.kick(s.dur(1)), b, 0.4)
        if b % 2 == 1:
            s.add(mg.hat(s.dur(0.3)), b, 0.15, 0.4)


def st_funk(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        for b in (0, 0.75, 1.5, 2.5, 3.25):
            s.add(mg.bass(mg.hz(root - 24 + (7 if b in (1.5, 3.25) else 0)), s.dur(0.35), 'tri'), bar * 4 + b, 0.55)
        for b in (0.5, 1, 2, 3, 3.5):
            s.add(mg.keys(hzs(c), s.dur(0.4), decay=0.25), bar * 4 + b, 0.2, 0.2)
    for b in range(s.bars * 4):
        if b % 4 in (0, 2):
            s.add(mg.kick(s.dur(1)), b, 0.7)
        if b % 2 == 1:
            s.add(mg.clap(s.dur(0.5)), b, 0.4)
        s.add(mg.hat(s.dur(0.25)), b + 0.5, 0.15, 0.3)
        s.add(mg.hat(s.dur(0.25)), b + 0.25, 0.08, 0.3)


def st_hiphop(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        s.add(mg.keys(hzs(c), s.dur(3), decay=1.0), bar * 4, 0.34)
        s.add(mg.bass(mg.hz(root - 24), s.dur(1.5), 'sine'), bar * 4, 0.6)
        s.add(mg.bass(mg.hz(root - 24), s.dur(0.9), 'sine'), bar * 4 + 2.75, 0.5)
    for bar in range(s.bars):
        for b in (0, 0.75, 2.5):
            s.add(mg.kick(s.dur(1)), bar * 4 + b, 0.85)
        for b in (1, 3):
            s.add(mg.snare(s.dur(1)), bar * 4 + b, 0.55)
        for i in range(8):
            s.add(mg.hat(s.dur(0.25)), bar * 4 + i * 0.5 + 0.25, 0.1 + 0.06 * (i % 2), 0.3)


def st_jazz(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        for b in (0, 1.5, 3):
            s.add(mg.keys(hzs(c), s.dur(1), decay=0.6), bar * 4 + b, 0.28)
        walk = [root - 24, root - 24 + c[1] - c[0], root - 24 + c[2] - c[0], root - 24 + 12]
        for i, n in enumerate(walk):
            s.add(mg.bass(mg.hz(n), s.dur(0.9), 'tri'), bar * 4 + i, 0.45)
    for b in range(s.bars * 4):
        s.add(mg.hat(s.dur(0.6), open_=False), b, 0.13, 0.3)
        if b % 2 == 1:
            s.add(mg.hat(s.dur(0.4)), b + 0.66, 0.1, -0.2)


def st_synthwave(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        for i in range(16):
            s.add(mg.bass(mg.hz(root - 24), s.dur(0.22), 'saw', 700), bar * 4 + i * 0.25, 0.3)
        s.add(mg.pad(hzs(c), s.dur(4), bright=2800), bar * 4, 0.28)
        for i in range(8):
            s.add(mg.pluck(mg.hz(c[[0, 1, 2, 1][i % 4]] + 12), s.dur(0.3), bright=1), bar * 4 + i * 0.5, 0.2, 0.3 if i % 2 else -0.3)
    mg.drums_four(s, 0.85, 0.55, 0.22, clap_=False, half=True)


def st_tropical(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        for b in (0.5, 1.5, 2.5, 3.5):
            s.add(mg.keys(hzs(c), s.dur(0.5), decay=0.3), bar * 4 + b, 0.25, 0.15)
        for i in range(4):
            s.add(mg.pluck(mg.hz(c[(i + bar) % 3] + 12), s.dur(0.4), decay=0.3), bar * 4 + i + 0.25, 0.22, -0.3)
        s.add(mg.bass(mg.hz(root - 24), s.dur(1.2), 'tri'), bar * 4, 0.5)
        s.add(mg.bass(mg.hz(root - 24 + 7), s.dur(1.2), 'tri'), bar * 4 + 2, 0.4)
    for b in range(s.bars * 4):
        if b % 4 in (0, 3):
            s.add(mg.kick(s.dur(1)), b + (0.5 if b % 4 == 3 else 0), 0.55)
        if b % 2 == 1:
            s.add(mg.clap(s.dur(0.5)), b, 0.3)
        s.add(mg.hat(s.dur(0.3)), b + 0.5, 0.14, 0.3)


def st_epic(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        s.add(mg.pad(hzs(c) + [mg.hz(root - 12)], s.dur(4.2), bright=1400, detune=0.007), bar * 4, 0.5)
        for b in range(8):
            s.add(mg.bass(mg.hz(root - 24), s.dur(0.45), 'saw', 500), bar * 4 + b * 0.5, 0.35)
        for b in (0, 1, 2, 3):
            s.add(mg.tom(s.dur(1), 70 + 8 * (b % 2)), bar * 4 + b, 0.5)
        if bar % 4 == 3:
            s.add(mg.snare(s.dur(0.5)), bar * 4 + 3.5, 0.45)


def st_chill(s, ch, r):
    for bar in range(s.bars):
        root, c = ch[bar % 4]
        s.add(mg.pad(hzs(c), s.dur(4.2), bright=1300), bar * 4, 0.34)
        for i, b in enumerate([0.5, 1.5, 2.5, 3.25]):
            s.add(mg.keys([mg.hz(c[i % len(c)] + 12)], s.dur(1.0), decay=0.7, tone=0.2), bar * 4 + b, 0.2, -0.2 + 0.15 * i)
        s.add(mg.bass(mg.hz(root - 24), s.dur(3.8)), bar * 4, 0.4)
    for b in range(s.bars * 4):
        if b % 4 == 0:
            s.add(mg.kick(s.dur(1)), b, 0.5)
        if b % 4 == 2:
            s.add(mg.clap(s.dur(0.5)), b, 0.25)
        s.add(mg.hat(s.dur(0.3)), b + 0.5, 0.08, 0.3)


# (hàm, tên phong cách, bộ tiến trình, giọng thứ?, dải nhịp, quãng chord, tâm trạng, hậu tố tên)
STYLES = [
    (st_lofi, 'lofi', 'major7', False, (68, 86), 3, ['hoai-niem', 'thu-gian', 'tap-trung']),
    (st_lofi, 'lofi', 'minor7', True, (66, 84), 3, ['hoai-niem', 'buon', 'tap-trung']),
    (st_pop, 'pop', 'major', False, (100, 124), 4, ['vui-tuoi', 'ruc-ro', 'tuoi-tre']),
    (st_edm, 'edm', 'minor', True, (122, 134), 3, ['nang-dong', 'manh-me', 'hao-hung']),
    (st_edm, 'edm', 'major', False, (120, 132), 3, ['nang-dong', 'ruc-ro', 'hao-hung']),
    (st_cinematic, 'cinematic', 'minor', True, (76, 100), 3, ['dien-anh', 'huyen-bi', 'hung-trang']),
    (st_cinematic, 'cinematic', 'major', False, (80, 100), 3, ['dien-anh', 'hung-trang', 'cam-dong']),
    (st_ambient, 'ambient', 'major7', False, (58, 74), 3, ['binh-yen', 'thu-gian', 'thien']),
    (st_ambient, 'ambient', 'minor7', True, (58, 72), 3, ['binh-yen', 'huyen-bi', 'thien']),
    (st_acoustic, 'acoustic', 'major', False, (88, 110), 3, ['am-ap', 'lang-man', 'vui-tuoi']),
    (st_acoustic, 'acoustic', 'minor', True, (80, 100), 3, ['lang-man', 'buon', 'cam-dong']),
    (st_funk, 'funk', 'major', False, (100, 116), 4, ['hai-huoc', 'vui-tuoi', 'nang-dong']),
    (st_hiphop, 'hiphop', 'minor7', True, (78, 94), 3, ['manh-me', 'sang-trong', 'tap-trung']),
    (st_jazz, 'jazz', 'major7', False, (90, 120), 3, ['sang-trong', 'thu-gian', 'lang-man']),
    (st_synthwave, 'synthwave', 'minor', True, (98, 116), 3, ['hao-hung', 'sang-trong', 'huyen-bi']),
    (st_tropical, 'tropical', 'major', False, (98, 110), 4, ['vui-tuoi', 'thu-gian', 'ruc-ro']),
    (st_epic, 'epic', 'minor', True, (100, 140), 3, ['hung-trang', 'dien-anh', 'manh-me']),
    (st_chill, 'chill', 'major7', False, (70, 92), 3, ['thu-gian', 'binh-yen', 'tap-trung']),
]
PROGS = {'major': PROG_MAJOR, 'major7': PROG_MAJOR7, 'minor': PROG_MINOR, 'minor7': PROG_MINOR7}

# Tên: "<đầu> <cuối>", ghép theo chỉ số để không trùng.
HEAD = ['Gió', 'Mưa', 'Nắng', 'Sương', 'Mây', 'Sao', 'Trăng', 'Phố', 'Biển', 'Núi', 'Đêm', 'Sớm', 'Chiều', 'Xuân',
        'Hạ', 'Thu', 'Đông', 'Hoa', 'Lá', 'Sông']
TAIL = ['Mai', 'Nhẹ', 'Xa', 'Về', 'Bay', 'Hát', 'Say', 'Mơ', 'Vàng', 'Xanh', 'Ngàn', 'Cũ', 'Mới', 'Ấm', 'Trôi',
        'Reo', 'Lặng', 'Rực', 'Dịu', 'Sáng']
GENRE_LABEL = {'lofi': 'lofi', 'pop': 'pop', 'edm': 'điện tử', 'cinematic': 'điện ảnh', 'ambient': 'êm dịu',
               'acoustic': 'mộc', 'funk': 'funk', 'hiphop': 'hiphop', 'jazz': 'jazz', 'synthwave': 'retro',
               'tropical': 'nhiệt đới', 'epic': 'hùng tráng', 'chill': 'thư giãn'}


def spec_for(i):
    """Thông số bài thứ i (i từ 0): xoay đều qua phong cách, giọng, tiến trình, nhịp."""
    fn, genre, prog_set, minor, (lo, hi), octave, moods = STYLES[i % len(STYLES)]
    k = i // len(STYLES)
    progs = PROGS[prog_set]
    key = (i * 5 + k * 7) % 12
    prog = progs[(i + k) % len(progs)]
    bpm = lo + ((i * 7 + k * 11) % (hi - lo + 1))
    name = f'{HEAD[i % len(HEAD)]} {TAIL[(i * 7 + i // len(HEAD)) % len(TAIL)]}'
    return dict(i=i, fn=fn, genre=genre, minor=minor, octave=octave, moods=moods, key=key, prog=prog, bpm=bpm,
                name=name, id=f'lib-{i + 1:03d}')


def render_song(s, path):
    l, r = s.l, s.r
    for d, g in ((0.031, 0.5), (0.047, 0.4), (0.071, 0.3), (0.113, 0.2), (0.167, 0.12)):
        k = int(d * SR)
        l = l + 0.15 * g * np.roll(s.r, k)
        r = r + 0.15 * g * np.roll(s.l, k + 37)
    # Cùng một độ to cho mọi bài (RMS ~ -17 dBFS), rồi chặn đỉnh mềm ở -2 dBFS (AAC còn vượt thêm chút ít).
    rms = max(float(np.sqrt(np.mean(np.concatenate([l, r]) ** 2))), 1e-6)
    g = 0.14 / rms
    l, r = np.tanh(l * g * 1.4) * 0.8, np.tanh(r * g * 1.4) * 0.8
    k = 0.8 / max(float(np.max(np.abs(l))), float(np.max(np.abs(r))), 1e-6)
    if k < 1:
        l, r = l * k, r * k
    pcm = (np.stack([l, r], axis=1) * 32767).astype('<i2')
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'x.wav')
        with wave.open(wav, 'wb') as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(pcm.tobytes())
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-c:a', 'aac', '-b:a', '64k',
                        '-movflags', '+faststart', path], check=True)
    return int(s.n * 1000 / SR)


def make(i):
    sp = spec_for(i)
    # Hạt giống theo bài: chạy lại ra đúng bài cũ, và không phụ thuộc thứ tự chạy song song.
    mg.rng = np.random.default_rng(1000 + i)
    import random
    r = random.Random(2000 + i)
    beats_target = 27 * sp['bpm'] / 60
    bars = min([8, 12, 16], key=lambda b: abs(b * 4 - beats_target))
    s = mg.Song(sp['bpm'], bars=bars)
    ch = chords_for(sp['key'], sp['minor'], sp['prog'], sp['octave'])
    sp['fn'](s, ch, r)
    path = os.path.join(OUT, sp['id'] + '.m4a')
    ms = render_song(s, path)
    return dict(id=sp['id'], name=sp['name'], moods=sp['moods'], genre=sp['genre'], bpm=sp['bpm'], durationMs=ms,
                size=os.path.getsize(path))


ORIGINALS = ['vui-tuoi', 'lang-man', 'nang-dong', 'binh-yen', 'dien-anh', 'hoai-niem', 'hai-huoc', 'sang-trong']


def normalize_originals():
    """Đưa 8 bài của music-gen.py về cùng độ to với thư viện (chạy một lần; chạy lại music-gen.py thì chạy lại bước này)."""
    for tid in ORIGINALS:
        src = os.path.join(OUT, tid + '.m4a')
        tmp = src + '.tmp.m4a'
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', src, '-af', 'loudnorm=I=-17:TP=-2.5:LRA=9,alimiter=limit=0.8:level=disabled',
                        '-ar', str(SR), '-c:a', 'aac', '-b:a', '80k', '-movflags', '+faststart', tmp], check=True)
        os.replace(tmp, src)


def main():
    if '--normalize-originals' in sys.argv:
        normalize_originals()
        print('đã chuẩn hoá độ to 8 bài gốc')
        return
    count = int(sys.argv[1]) if len(sys.argv) > 1 else 92
    os.makedirs(OUT, exist_ok=True)
    with Pool(max(1, os.cpu_count() or 1)) as pool:
        tracks = pool.map(make, range(count))
    names = [t['name'] for t in tracks]
    assert len(set(names)) == len(names), 'tên bài trùng'
    total = sum(t['size'] for t in tracks)
    lines = [
        '// Sinh bởi tools/music-lib.py, đừng sửa tay. Chạy lại script để đổi.',
        "import type { LibraryTrack } from './musicList';",
        '',
        'export const LIBRARY_TRACKS: LibraryTrack[] = [',
    ]
    for t in tracks:
        moods = ', '.join(f"'{m}'" for m in t['moods'])
        lines.append(f"  {{ id: '{t['id']}', name: '{t['name']}', genre: '{t['genre']}', moods: [{moods}], "
                     f"bpm: {t['bpm']}, durationMs: {t['durationMs']} }},")
    lines += ['];', '']
    with open(CATALOG, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))
    files = ['// Sinh bởi tools/music-lib.py, đừng sửa tay. Bảng require tĩnh (Metro cần đường dẫn viết thẳng).',
             'export const LIBRARY_FILES: Record<string, number> = {']
    for t in tracks:
        files.append(f"  '{t['id']}': require('../../assets/music/{t['id']}.m4a'),")
    files += ['};', '']
    with open(FILES, 'w', encoding='utf-8') as f:
        f.write('\n'.join(files))
    print(f'{len(tracks)} bài, tổng {total // 1024} KB, trung bình {total // len(tracks) // 1024} KB/bài')


if __name__ == '__main__':
    main()
