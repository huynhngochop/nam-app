#!/usr/bin/env python3
"""
Soạn bộ nhạc nền đóng sẵn cho Dựng Video bằng thuật toán (tổng hợp âm thanh từ sóng sin, răng cưa, tiếng ồn), không
lấy nhạc của ai nên không vướng bản quyền, đăng TikTok/Facebook không bị tắt tiếng. Mỗi bài 32 nhịp, lặp liền mạch.

    python3 apps/edit-video/tools/music-gen.py

Ghi ra apps/edit-video/assets/music/<mã>.m4a (AAC 80 kb/s, stereo 44,1 kHz) và in độ dài để chép vào
src/templates/music.ts. Cần ffmpeg.
"""
import math
import os
import subprocess
import tempfile
import wave

import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'music')
rng = np.random.default_rng(7)

NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8,
        'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def chord(root, kind, octave=4):
    r = 12 * (octave + 1) + NOTE[root]
    iv = {'maj': [0, 4, 7], 'min': [0, 3, 7], 'maj7': [0, 4, 7, 11], 'min7': [0, 3, 7, 10], 'dom7': [0, 4, 7, 10],
          'sus2': [0, 2, 7], 'add9': [0, 4, 7, 14]}[kind]
    return [r + i for i in iv]


def env(n, a=0.01, d=0.2, s=0.6, r=0.2):
    t = np.arange(n) / SR
    total = n / SR
    e = np.ones(n) * s
    ai = t < a
    e[ai] = t[ai] / max(a, 1e-4)
    di = (t >= a) & (t < a + d)
    e[di] = 1 - (1 - s) * (t[di] - a) / max(d, 1e-4)
    ri = t > total - r
    e[ri] *= np.clip((total - t[ri]) / max(r, 1e-4), 0, 1)
    return e


def osc(kind, f, n, phase=0.0):
    t = np.arange(n) / SR
    x = 2 * math.pi * f * t + phase
    if kind == 'sine':
        return np.sin(x)
    if kind == 'tri':
        return 2 / math.pi * np.arcsin(np.sin(x))
    if kind == 'saw':
        return 2 * ((f * t + phase / (2 * math.pi)) % 1) - 1
    if kind == 'square':
        return np.sign(np.sin(x))
    raise ValueError(kind)


def lowpass(x, cutoff):
    a = math.exp(-2 * math.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a) * x[i] + a * acc
        y[i] = acc
    return y


def onepole_lp(x, cutoff):
    # Nhanh hơn vòng for: lọc bằng FFT (đủ dùng cho nhạc nền).
    n = len(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    h = 1 / np.sqrt(1 + (f / cutoff) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * h, n)


def highpass(x, cutoff):
    n = len(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    h = 1 / np.sqrt(1 + (cutoff / np.maximum(f, 1)) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * h, n)


# ------------------------------------------------------------------------------------------- nhạc cụ


def pad(freqs, n, bright=1800, detune=0.004):
    y = np.zeros(n)
    for f in freqs:
        for d in (-detune, 0, detune):
            y += osc('saw', f * (1 + d), n, rng.uniform(0, 6.28))
    y = onepole_lp(y / (len(freqs) * 3), bright)
    return y * env(n, 0.25, 0.3, 0.8, 0.35)


def keys(freqs, n, decay=1.6, tone=0.35):
    """Đàn phím kiểu điện (Rhodes): sin + hài bậc 2, tắt dần."""
    t = np.arange(n) / SR
    y = np.zeros(n)
    for f in freqs:
        y += np.sin(2 * math.pi * f * t) + tone * np.sin(2 * math.pi * 2 * f * t) * np.exp(-t * 6)
    return y / len(freqs) * np.exp(-t / decay) * env(n, 0.005, 0.05, 1, 0.05)


def pluck(f, n, decay=0.35, bright=0.5):
    """Dây gảy Karplus-Strong."""
    period = max(2, int(SR / f))
    buf = rng.uniform(-1, 1, period)
    out = np.empty(n)
    idx = 0
    damp = 0.5 * (0.996 if decay > 0.3 else 0.99)
    for i in range(n):
        out[i] = buf[idx]
        nxt = (idx + 1) % period
        buf[idx] = damp * (buf[idx] + buf[nxt]) * (1 + bright * 0.004)
        idx = nxt
    return out * env(n, 0.002, 0.05, 1, 0.03)


def bass(f, n, kind='sine', cutoff=600):
    y = osc(kind, f, n) + 0.3 * osc('sine', f * 2, n)
    if kind != 'sine':
        y = onepole_lp(y, cutoff)
    return y * env(n, 0.005, 0.1, 0.8, 0.05)


def kick(n):
    t = np.arange(n) / SR
    f = 50 + 120 * np.exp(-t * 30)
    ph = 2 * math.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 9)


def snare(n):
    t = np.arange(n) / SR
    noise = highpass(rng.uniform(-1, 1, n), 1500)
    return (0.8 * noise * np.exp(-t * 18) + 0.4 * np.sin(2 * math.pi * 190 * t) * np.exp(-t * 25))


def clap(n):
    t = np.arange(n) / SR
    noise = highpass(rng.uniform(-1, 1, n), 1200)
    e = np.exp(-t * 30) + 0.6 * np.exp(-np.maximum(t - 0.012, 0) * 40) * (t > 0.012)
    return noise * e


def hat(n, open_=False):
    t = np.arange(n) / SR
    noise = highpass(rng.uniform(-1, 1, n), 7000)
    return noise * np.exp(-t * (12 if open_ else 60))


def tom(n, f=110):
    t = np.arange(n) / SR
    ff = f + 60 * np.exp(-t * 20)
    return np.sin(2 * math.pi * np.cumsum(ff) / SR) * np.exp(-t * 6)


# ------------------------------------------------------------------------------------------- bài


class Song:
    def __init__(self, bpm, bars=16, beats=4):
        self.bpm = bpm
        self.beat = 60 / bpm
        self.beats = beats
        self.bars = bars
        self.n = int(round(self.beat * beats * bars * SR))
        self.l = np.zeros(self.n)
        self.r = np.zeros(self.n)

    def at(self, beat):
        return int(round(beat * self.beat * SR))

    def add(self, sig, beat, gain=1.0, pan=0.0):
        """Đặt âm vào vị trí nhịp. Tràn qua cuối thì vòng về đầu để bài lặp liền."""
        i = self.at(beat) % self.n
        gl = gain * math.cos((pan + 1) * math.pi / 4)
        gr = gain * math.sin((pan + 1) * math.pi / 4)
        end = i + len(sig)
        if end <= self.n:
            self.l[i:end] += sig * gl
            self.r[i:end] += sig * gr
        else:
            k = self.n - i
            self.l[i:] += sig[:k] * gl
            self.r[i:] += sig[:k] * gr
            self.l[: end - self.n] += sig[k:] * gl
            self.r[: end - self.n] += sig[k:] * gr

    def dur(self, beats):
        return int(beats * self.beat * SR)

    def render(self, path, reverb=0.18):
        l, r = self.l, self.r
        if reverb > 0:  # vang nhẹ: vài tiếng dội trễ
            for d, g in ((0.031, 0.5), (0.047, 0.4), (0.071, 0.3), (0.113, 0.2), (0.167, 0.12)):
                k = int(d * SR)
                l = l + reverb * g * np.roll(self.r, k)
                r = r + reverb * g * np.roll(self.l, k + 37)
        m = max(np.max(np.abs(l)), np.max(np.abs(r)), 1e-6)
        l, r = np.tanh(1.2 * l / m) * 0.85, np.tanh(1.2 * r / m) * 0.85
        pcm = (np.stack([l, r], axis=1) * 32767).astype('<i2')
        with tempfile.TemporaryDirectory() as tmp:
            wav = os.path.join(tmp, 'x.wav')
            with wave.open(wav, 'wb') as w:
                w.setnchannels(2)
                w.setsampwidth(2)
                w.setframerate(SR)
                w.writeframes(pcm.tobytes())
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-c:a', 'aac', '-b:a', '80k',
                            '-movflags', '+faststart', path], check=True)
        return int(self.n * 1000 / SR)


def progression(song, chords, fn, per_bar=1, **kw):
    for bar in range(song.bars):
        c = chords[bar % len(chords)]
        song.add(fn(c, song.dur(song.beats / per_bar)), bar * song.beats, **kw)


def drums_four(song, k=0.9, s=0.6, h=0.25, clap_=False, half=False):
    for b in range(song.bars * song.beats):
        song.add(kick(song.dur(1)), b, k)
        if b % 2 == 1 and not half or (half and b % 4 == 2):
            song.add((clap if clap_ else snare)(song.dur(1)), b, s)
        song.add(hat(song.dur(0.5)), b + 0.5, h, 0.3)


def track_vui_tuoi():
    s = Song(118)
    ch = [chord('C', 'maj'), chord('G', 'maj'), chord('A', 'min'), chord('F', 'maj')]
    for bar in range(s.bars):
        c = ch[bar % 4]
        for i, b in enumerate([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]):
            f = hz(c[i % 3] + (12 if i % 4 == 3 else 0))
            s.add(pluck(f, s.dur(0.6)), bar * 4 + b, 0.35, -0.3 + 0.2 * (i % 3))
        s.add(bass(hz(c[0] - 24), s.dur(1.8)), bar * 4, 0.6)
        s.add(bass(hz(c[0] - 24), s.dur(1.8)), bar * 4 + 2, 0.5)
    for b in range(s.bars * 4):
        if b % 2 == 0:
            s.add(kick(s.dur(1)), b, 0.7)
        else:
            s.add(clap(s.dur(1)), b, 0.45)
        s.add(hat(s.dur(0.4)), b + 0.5, 0.18, 0.4)
    return s


def track_lang_man():
    s = Song(76, bars=10)
    ch = [chord('D', 'maj7'), chord('B', 'min7', 3), chord('G', 'maj7', 3), chord('A', 'dom7', 3)]
    for bar in range(s.bars):
        c = ch[bar % 4]
        s.add(keys([hz(x) for x in c], s.dur(4), decay=2.2), bar * 4, 0.5)
        mel = c[1] + 12
        for i, b in enumerate([0.5, 1.5, 2.5, 3]):
            s.add(keys([hz(mel + [0, 2, 0, -1][i])], s.dur(1.2), decay=0.8), bar * 4 + b, 0.22, 0.2)
        s.add(bass(hz(c[0] - 12), s.dur(3.8)), bar * 4, 0.4)
    for b in range(s.bars * 4):
        s.add(hat(s.dur(0.3)), b + 0.5, 0.06, 0.5)
    return s


def track_nang_dong():
    s = Song(128)
    ch = [chord('A', 'min', 3), chord('F', 'maj', 3), chord('C', 'maj', 3), chord('G', 'maj', 3)]
    for bar in range(s.bars):
        c = ch[bar % 4]
        for b in range(8):
            s.add(bass(hz(c[0] - 12), s.dur(0.45), 'saw', 900), bar * 4 + b * 0.5 + 0.0, 0.5)
        s.add(pad([hz(x) for x in c], s.dur(4), bright=2600), bar * 4, 0.22)
        for i in range(4):
            s.add(pluck(hz(c[(i + bar) % 3] + 12), s.dur(0.3), bright=1), bar * 4 + i + 0.75, 0.2, 0.4)
    drums_four(s, 1.0, 0.6, 0.3, clap_=True)
    return s


def track_binh_yen():
    s = Song(70, bars=10)
    ch = [chord('E', 'add9', 3), chord('C#', 'min7', 3), chord('A', 'maj7', 3), chord('B', 'sus2', 3)]
    for bar in range(s.bars):
        c = ch[bar % 4]
        s.add(pad([hz(x) for x in c], s.dur(4.4), bright=1100), bar * 4, 0.5)
        for i, b in enumerate([0, 1.5, 2.5]):
            s.add(keys([hz(c[(i + 1) % len(c)] + 12)], s.dur(2), decay=1.2, tone=0.15), bar * 4 + b, 0.18, -0.3)
    return s


def track_dien_anh():
    s = Song(90, bars=12)
    ch = [chord('D', 'min', 3), chord('Bb', 'maj', 2), chord('F', 'maj', 3), chord('C', 'maj', 3)]
    for bar in range(s.bars):
        c = ch[bar % 4]
        s.add(pad([hz(x) for x in c] + [hz(c[0] - 12)], s.dur(4.2), bright=900, detune=0.006), bar * 4, 0.55)
        s.add(bass(hz(c[0] - 24), s.dur(4)), bar * 4, 0.5)
        if bar >= 4:
            for b in (0, 1.5, 3):
                s.add(tom(s.dur(1.5), 90), bar * 4 + b, 0.6)
            s.add(snare(s.dur(1)), bar * 4 + 2, 0.25)
    return s


def track_hoai_niem():
    s = Song(84, bars=12)
    ch = [chord('F', 'maj7', 3), chord('E', 'min7', 3), chord('D', 'min7', 3), chord('C', 'maj7', 3)]
    for bar in range(s.bars):
        c = ch[bar % 4]
        s.add(keys([hz(x) for x in c], s.dur(2), decay=1.4), bar * 4, 0.4)
        s.add(keys([hz(x) for x in c], s.dur(2), decay=1.2), bar * 4 + 2.5, 0.3)
        s.add(bass(hz(c[0] - 12), s.dur(1.6)), bar * 4, 0.45)
        s.add(bass(hz(c[2] - 12), s.dur(1.4)), bar * 4 + 2.5, 0.35)
    for b in range(s.bars * 4):
        if b % 4 in (0, 2):
            s.add(kick(s.dur(1)), b + (0.25 if b % 4 == 2 else 0), 0.6)
        if b % 2 == 1:
            s.add(snare(s.dur(1)), b, 0.35)
        s.add(hat(s.dur(0.3)), b + 0.5, 0.12, 0.3)
    crackle = np.zeros(s.n)
    pos = rng.integers(0, s.n, 900)
    crackle[pos] = rng.uniform(-1, 1, 900)
    s.l += onepole_lp(crackle, 3000) * 0.15
    s.r += onepole_lp(np.roll(crackle, 1999), 3000) * 0.15
    return s


def track_hai_huoc():
    s = Song(110)
    ch = [chord('G', 'maj'), chord('E', 'min'), chord('C', 'maj'), chord('D', 'maj')]
    tune = [0, 4, 7, 12, 7, 4, 2, 4]
    for bar in range(s.bars):
        c = ch[bar % 4]
        for i, b in enumerate(np.arange(0, 4, 0.5)):
            s.add(pluck(hz(c[0] + tune[i]), s.dur(0.25), decay=0.2), bar * 4 + b, 0.3, 0.2)
        for b in (0, 1, 2, 3):
            s.add(bass(hz(c[0] - 24 + (7 if b % 2 else 0)), s.dur(0.4), 'tri'), bar * 4 + b, 0.55)
    for b in range(s.bars * 4):
        if b % 2 == 1:
            s.add(clap(s.dur(0.5)), b, 0.3)
    return s


def track_sang_trong():
    s = Song(100)
    ch = [chord('A', 'min7', 3), chord('D', 'min7', 3), chord('G', 'dom7', 3), chord('C', 'maj7', 3)]
    for bar in range(s.bars):
        c = ch[bar % 4]
        for b in (0, 1.5, 3):
            s.add(keys([hz(x) for x in c], s.dur(1), decay=0.6), bar * 4 + b, 0.3)
        s.add(bass(hz(c[0] - 12), s.dur(0.9), 'saw', 500), bar * 4, 0.5)
        s.add(bass(hz(c[0] - 12), s.dur(0.9), 'saw', 500), bar * 4 + 2.5, 0.4)
    drums_four(s, 0.75, 0.35, 0.22, clap_=True)
    return s


TRACKS = [
    ('vui-tuoi', 'Nắng sớm', track_vui_tuoi, 'vui-tuoi ruc-ro'),
    ('lang-man', 'Hẹn hò', track_lang_man, 'lang-man am-ap'),
    ('nang-dong', 'Bứt phá', track_nang_dong, 'nang-dong manh-me'),
    ('binh-yen', 'Mây trôi', track_binh_yen, 'binh-yen toi-gian'),
    ('dien-anh', 'Hùng ca', track_dien_anh, 'dien-anh'),
    ('hoai-niem', 'Ngày xưa', track_hoai_niem, 'hoai-niem'),
    ('hai-huoc', 'Tinh nghịch', track_hai_huoc, 'hai-huoc'),
    ('sang-trong', 'Phố đêm', track_sang_trong, 'sang-trong'),
]


def main():
    os.makedirs(OUT, exist_ok=True)
    total = 0
    for tid, name, fn, moods in TRACKS:
        song = fn()
        path = os.path.join(OUT, f'{tid}.m4a')
        ms = song.render(path)
        size = os.path.getsize(path)
        total += size
        print(f"  {{ id: '{tid}', name: '{name}', moods: '{moods}', bpm: {song.bpm}, durationMs: {ms} }}, // {size // 1024} KB")
    print(f'tổng: {total // 1024} KB')


if __name__ == '__main__':
    main()
