"""Dựng bản tụng kinh hoàn chỉnh như trong chánh điện: giọng AI + mõ + chuông, đúng nhịp, đóng thành một tệp.

Vì sao: giọng AI tự ngân kéo dài và nhịp không đều, mõ gõ trên app chồng lên dễ lệch. Ở đây mỗi chữ được đặt
đúng vào một nhịp mõ (co giãn giữ cao độ), chữ cuối câu ngân vừa đủ số nhịp quy định, chuông thỉnh theo nghi thức
(khai chuông, dồn mõ, chuông cuối câu / cuối đoạn, chuông kết), thêm vang chánh điện. App chỉ phát tệp, không gõ thêm.

Nhịp, số nhịp ngân, chỗ thỉnh chuông của từng bài: chant-style.json (dữ liệu, sửa không cần đụng mã).
Âm mõ, chuông tự tổng hợp (không dùng bản ghi của ai). Chỉ cần numpy + ffmpeg (rubberband nếu có, không thì atempo).

  python3 chant_mix.py selftest
  python3 chant_mix.py demo <ra.wav>     # một đoạn giả để nghe thử cách dựng
"""
import json
import math
import os
import shutil
import subprocess
import sys

RATE = 24000
HERE = os.path.dirname(os.path.abspath(__file__))
STYLE_FILE = os.path.join(HERE, 'chant-style.json')


# ---------- kiểu tụng từng bài ----------

def load_styles(path=STYLE_FILE):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def style_for(styles, iid):
    s = dict(styles['default'])
    s.update({k: v for k, v in styles.get(iid, {}).items() if not k.startswith('_')})
    return s


# ---------- âm mõ, chuông (tổng hợp) ----------

def mo_hit(np, rng, vel=1.0, hz=470.0):
    """Mõ gỗ: khối gỗ rỗng cộng hưởng vài tần số, tắt rất nhanh, có tiếng gõ đầu dùi. Mỗi tiếng hơi khác nhau."""
    n = int(RATE * 0.32)
    t = np.arange(n) / RATE
    j = 1 + rng.uniform(-0.015, 0.015)
    # Tỉ lệ họa âm giữ như mõ nhỏ (470 Hz); mõ lớn chánh điện trầm hơn (bản mẫu Chú Đại Bi ≈ 290 Hz).
    k = hz / 470.0
    modes = [(470 * k * j, 0.060, 1.0), (1090 * k * j, 0.034, 0.42), (1900 * k * j, 0.018, 0.20), (3150 * k * j, 0.009, 0.08)]
    s = sum(a * np.exp(-t / d) * np.sin(2 * np.pi * f * t + rng.uniform(0, 0.3)) for f, d, a in modes)
    click = rng.normal(0, 1, n) * np.exp(-t / 0.0018)
    s = s + 0.35 * click
    s[:24] *= np.linspace(0, 1, 24)
    return (s / np.abs(s).max() * vel).astype(np.float32)


def bell_hit(np, rng, vel=1.0, dur=8.0, hz=233.0):
    """Chuông gia trì: họa âm không điều hòa của chuông đồng, mỗi họa âm là cặp tần số sát nhau nên ngân "đập" nhẹ,
    tắt chậm; tiếng dùi gõ ngắn ở đầu."""
    n = int(RATE * dur)
    t = np.arange(n) / RATE
    f0 = hz * (1 + rng.uniform(-0.004, 0.004))
    parts = [(1.0, 1.0, 6.5), (2.73, 0.55, 3.6), (5.18, 0.32, 2.0), (8.40, 0.17, 1.1), (12.1, 0.08, 0.55)]
    s = np.zeros(n)
    for r, a, d in parts:
        f = f0 * r
        beat = 0.35 + 0.25 * r  # Hz: hai mode sát nhau → ngân "đập"
        s += a * np.exp(-t / d) * (np.sin(2 * np.pi * f * t) + 0.6 * np.sin(2 * np.pi * (f + beat) * t + 0.7))
    s += 0.25 * rng.normal(0, 1, n) * np.exp(-t / 0.004)  # tiếng dùi
    s[:60] *= np.linspace(0, 1, 60)
    s[-RATE // 2:] *= np.linspace(1, 0, RATE // 2)
    return (s / np.abs(s).max() * vel).astype(np.float32)


def room_ir(np, rng, rt60=1.5):
    """Vang chánh điện: phản xạ sớm + đuôi nhiễu tắt dần (RT60 ≈ 1,5 giây), lọc bớt cao tần ở đuôi."""
    n = int(RATE * rt60)
    t = np.arange(n) / RATE
    tail = rng.normal(0, 1, n) * np.exp(-6.9 * t / rt60)
    k = np.ones(6) / 6
    tail = np.convolve(tail, k, mode='same')  # dịu cao tần
    ir = np.zeros(n)
    ir[0] = 1.0
    for ms, g in [(17, 0.45), (29, 0.33), (43, 0.26), (61, 0.2)]:
        ir[int(RATE * ms / 1000)] += g
    pre = int(RATE * 0.022)
    ir[pre:] += 0.09 * tail[: n - pre]
    return (ir / np.sqrt((ir ** 2).sum())).astype(np.float32)


def convolve(np, x, h, block=1 << 17):
    """Tích chập dài bằng FFT từng khối (overlap-add), tiết kiệm bộ nhớ cho bài dài 30 phút."""
    m = len(h)
    size = 1 << int(math.ceil(math.log2(block + m - 1)))
    H = np.fft.rfft(h, size)
    out = np.zeros(len(x) + m - 1, np.float32)
    for i in range(0, len(x), block):
        seg = x[i: i + block]
        y = np.fft.irfft(np.fft.rfft(seg, size) * H, size)[: len(seg) + m - 1]
        out[i: i + len(y)] += y.astype(np.float32)
    return out


# ---------- co giãn một chữ vào vừa nhịp ----------

_HAS_RB = None


def _stretch(np, x, speed):
    """Đổi độ dài giữ nguyên cao độ. speed > 1: nhanh hơn (ngắn lại)."""
    global _HAS_RB
    if abs(speed - 1) < 0.03 or len(x) < RATE // 20:
        return x
    if _HAS_RB is None:
        try:
            out = subprocess.run(['ffmpeg', '-hide_banner', '-filters'], capture_output=True, text=True).stdout
            _HAS_RB = ' rubberband ' in out
        except FileNotFoundError:
            _HAS_RB = False
    if _HAS_RB:
        # Không bật smoothing=on: với ffmpeg hiện tại nó làm biên độ ra gấp ~80 lần, cả giọng bị chuẩn hóa nhỏ tới mức
        # bản trộn chỉ còn chuông mõ (chủ app báo 01/12/2026).
        af = f'rubberband=tempo={speed:.4f}:transients=smooth:detector=soft:window=standard:formant=preserved'
    else:
        steps, r = [], speed
        while r > 2.0:
            steps.append('atempo=2.0')
            r /= 2.0
        while r < 0.5:
            steps.append('atempo=0.5')
            r /= 0.5
        steps.append(f'atempo={r:.4f}')
        af = ','.join(steps)
    p = subprocess.run(
        ['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-af', af,
         '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-'],
        input=x.astype('<f4').tobytes(), capture_output=True, check=True)
    y = np.frombuffer(p.stdout, dtype='<f4').astype(np.float32)
    if len(y) == 0 or not np.isfinite(y).all():
        return x
    # Chặn lỗi biên độ của bộ co giãn: chữ ra to hơn hẳn chữ vào thì đưa về đúng mức cũ.
    px, py = float(np.abs(x).max()), float(np.abs(y).max())
    if py > 1.5 * px + 1e-3:
        y *= px / py
    return y


def _shift(np, x, semitones):
    """Nâng hoặc hạ giọng `semitones` nửa cung, giữ âm sắc (formant) và độ dài. Bản mẫu Chú Đại Bi tụng quanh 180 Hz,
    giọng AI nam quanh 135 Hz nên nâng khoảng 5 nửa cung. Không có rubberband thì giữ nguyên."""
    out = subprocess.run(['ffmpeg', '-hide_banner', '-filters'], capture_output=True, text=True).stdout
    if ' rubberband ' not in out or not semitones:
        return x
    ratio = 2 ** (semitones / 12)
    p = subprocess.run(
        ['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-af',
         f'rubberband=pitch={ratio:.5f}:formant=preserved:pitchq=quality', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-'],
        input=x.astype('<f4').tobytes(), capture_output=True, check=True)
    y = np.frombuffer(p.stdout, dtype='<f4').astype(np.float32)
    if len(y) == 0 or not np.isfinite(y).all():
        return x
    px, py = float(np.abs(x).max()), float(np.abs(y).max())
    return y * (px / py) if py > 1.5 * px + 1e-3 else y


def _sing(np, x, glide_st=0.0, vib_st=0.0, vib_hz=5.2, seed=0):
    """Chữ ngân cuối câu như sư thầy tụng: giữ giọng một lúc rồi hạ dần `glide_st` nửa cung (âm < 0 là hạ),
    rung nhẹ `vib_st` nửa cung khi ngân. Đọc mẫu với tốc độ đổi dần (đổi cao độ và độ dài cùng lúc, như hát chậm
    lại); độ dài sau đó do bộ co giãn giữ cao độ đưa về đúng số nhịp, nên đường giai điệu vẫn còn."""
    if len(x) < RATE // 10 or (not glide_st and not vib_st):
        return x
    n = len(x)
    rng = np.random.default_rng(seed)
    ph = rng.uniform(0, 2 * np.pi)
    # Hạ giọng thì đọc chậm hơn nên chữ ra dài hơn; độ dài ra phụ thuộc đường giai điệu, tính lại vài lần cho khớp
    # để giọng hạ đủ `glide_st` đúng ở cuối chữ.
    est = n
    for _ in range(4):
        u = np.arange(est) / est
        # Giữ 40 % đầu, hạ dần theo nửa chu kỳ cos tới cuối; rung tăng dần từ 30 %.
        g = glide_st * (0.5 - 0.5 * np.cos(np.pi * np.clip((u - 0.4) / 0.6, 0, 1)))
        v = vib_st * np.clip((u - 0.3) / 0.3, 0, 1) * np.sin(2 * np.pi * vib_hz * np.arange(est) / RATE + ph)
        step = 2 ** ((g + v) / 12)
        pos = np.concatenate([[0.0], np.cumsum(step)[:-1]])
        got = int(np.searchsorted(pos, n - 1))
        if got < est:
            pos = pos[:got]
            if est - got < RATE // 200:
                break
            est = got
        else:  # chưa đọc hết chữ: kéo dài thêm
            est = int(est + (n - 1 - pos[-1]) / step[-1]) + 2
    pos = pos[pos < n - 1]
    i = pos.astype(np.int64)
    f = (pos - i).astype(np.float32)
    y = x[i] * (1 - f) + x[i + 1] * f
    return y.astype(np.float32)


def _fade(np, x, ms_in=6, ms_out=25):
    x = x.copy()
    a, b = min(len(x), RATE * ms_in // 1000), min(len(x), RATE * ms_out // 1000)
    if a:
        x[:a] *= np.linspace(0, 1, a)
    if b:
        x[-b:] *= np.linspace(1, 0, b)
    return x


def _trim(np, x, thr_db=-38):
    """Bỏ lặng hai đầu một chữ (giữ 15 ms)."""
    if len(x) == 0:
        return x
    hop = RATE // 200
    m = len(x) // hop
    if m < 2:
        return x
    e = 20 * np.log10(np.sqrt((x[: m * hop].reshape(m, hop) ** 2).mean(axis=1)) + 1e-9)
    on = np.flatnonzero(e > max(e.max() - 40, thr_db))
    if not len(on):
        return x[:0]
    a = max(0, on[0] * hop - RATE * 15 // 1000)
    b = min(len(x), (on[-1] + 1) * hop + RATE * 15 // 1000)
    return x[a:b]


def fit_syllable(np, x, slot, fill, max_speed, min_speed):
    """Đặt một chữ vào `slot` mẫu: dài quá thì nén (tối đa max_speed), ngắn quá thì giãn nhẹ (tới min_speed) cho liền
    hơi như người tụng; vẫn dài quá thì trả về số nhịp cần thêm."""
    x = _trim(np, x)
    if len(x) == 0:
        return x, 1
    want = slot * fill
    if len(x) > slot * 0.97:
        x = _stretch(np, x, min(len(x) / (slot * 0.95), max_speed))
    elif len(x) < want * 0.75:
        x = _stretch(np, x, max(len(x) / want, min_speed))
    x = _fade(np, x)
    return x, max(1, math.ceil(len(x) / slot - 0.02))


def _refine(np, seg, cuts):
    """Dời chỗ cắt giữa hai chữ về chỗ năng lượng thấp nhất gần đó (−80…+20 ms), tránh cắt giữa nguyên âm."""
    hop = RATE // 1000 * 5
    out = []
    for c in cuts:
        a, b = max(0, c - RATE * 80 // 1000), min(len(seg), c + RATE * 20 // 1000)
        if b - a < hop * 2:
            out.append(c)
            continue
        w = seg[a:b]
        m = len(w) // hop
        e = (w[: m * hop].reshape(m, hop) ** 2).mean(axis=1)
        out.append(a + int(np.argmin(e)) * hop)
    return out


def split_syllables(np, seg, n, onsets_ms):
    """Cắt một dòng thành n chữ theo mốc đầu chữ (ms). Thiếu mốc thì chia đều."""
    if n <= 1:
        return [seg]
    if len(onsets_ms) != n:
        onsets_ms = [round(len(seg) * 1000 / RATE * k / n) for k in range(n)]
    cuts = _refine(np, seg, [int(o * RATE / 1000) for o in onsets_ms[1:]])
    bounds = [0] + sorted(cuts) + [len(seg)]
    return [seg[bounds[i]: bounds[i + 1]] for i in range(n)]


# ---------- dựng cả bài ----------

def _place_syllables(np, rng, seg, n, onsets, t, B, style, events, beats, voice_parts):
    """Mỗi chữ một nhịp mõ: cắt dòng thành từng chữ, co giãn từng chữ vào vừa nhịp. Trả về vị trí sau dòng."""
    hold = style['hold']
    pieces = split_syllables(np, seg, n, onsets)
    for si, p in enumerate(pieces):
        final = si == len(pieces) - 1
        slots = hold if final else 1
        y, need = fit_syllable(np, p, slots * B, style['fill'], style['max_speed'], style['min_speed'])
        used = max(slots, need)
        # Mõ gõ ngay đầu chữ (người gõ hơi lệch tay vài mili giây), chữ đầu dòng nhấn hơn.
        jitter = int(rng.normal(0, RATE * 0.004))
        vel = (1.0 if si == 0 else 0.86) * rng.uniform(0.94, 1.0)
        events.append((t + jitter, 'mo', vel))
        beats.append(round(t * 1000 / RATE))
        voice_parts.append((t + int(RATE * 0.012), y))
        for k in range(1, used):  # nhịp ngân: mõ vẫn giữ nhịp, nhẹ hơn
            events.append((t + k * B + int(rng.normal(0, RATE * 0.004)), 'mo', 0.7 * rng.uniform(0.92, 1.0)))
        t += used * B
    return t


def render(np, lines, style, seed=7):
    """lines: [(cue_index, mẫu âm của dòng, số chữ, mốc đầu chữ ms)] theo thứ tự bài.
    Trả về (pcm float32, cues {cue_index: [bắt đầu ms, dài ms]}, beats [ms từng chữ], tổng ms)."""
    rng = np.random.default_rng(seed)
    B = int(RATE * 60 / style['bpm'])
    events = []  # (mẫu, 'mo'|'bell', vel)
    voice_parts = []  # (mẫu, mảng)
    cues, beats = {}, []

    # Khai chuông + dồn mõ
    t = int(RATE * 0.3)
    intro = style['intro']
    if intro in ('full', 'short'):
        for k in range(3 if intro == 'full' else 1):
            events.append((t, 'bell', 0.95 - 0.05 * k))
            t += int(RATE * 3.4)
        t -= int(RATE * 1.2)
    if style['roll']:
        gaps = [1.5, 1.25, 1.0, 0.8, 0.62, 0.48, 0.38, 0.3, 0.24, 0.2, 0.17, 0.15, 0.14]
        for k, g in enumerate(gaps):
            events.append((t, 'mo', 0.65 + 0.025 * k))
            t += int(B * g)
        events.append((t, 'mo', 1.0))
        t += 2 * B
    else:
        events.append((t, 'mo', 0.9))
        t += 2 * B

    hold = style['hold']
    for li, (ci, seg, n, onsets) in enumerate(lines):
        last_line = li == len(lines) - 1
        start = t
        if style.get('legato'):
            # Liền hơi (bản mẫu Chú Đại Bi): giữ nguyên cả câu như người tụng, chỉ co giãn đều cho vừa số nhịp,
            # mõ gõ đều theo nhịp. Không cắt từng chữ nên không bị giật, giọng giữ được lên xuống tự nhiên.
            # Có `glide_st`/`vibrato_st` (tụng ngân, 08/12/2026): tách chữ cuối câu ra ngân đủ `hold` nhịp, hạ giọng
            # và rung nhẹ như sư thầy; phần đầu câu vẫn liền hơi.
            sing = bool(style.get('glide_st') or style.get('vibrato_st'))
            body, tail = seg, None
            if sing:
                pieces = split_syllables(np, seg, n, onsets)
                body = np.concatenate(pieces[:-1]) if n > 1 else seg[:0]
                tail = _trim(np, pieces[-1])
            y = _trim(np, body)
            body_beats = max(0, n - 1) if sing else max(1, n + hold - 1)
            beats_n = body_beats
            if len(y) and body_beats:
                want = body_beats * B * style['fill']
                speed = min(max(len(y) / want, style['min_speed']), style['max_speed'])
                y = _stretch(np, y, speed)
                beats_n = max(beats_n, math.ceil(len(y) / B - 0.05))
            if sing:
                y = np.pad(y, (0, max(0, beats_n * B - len(y))))
                if len(tail):
                    z = _sing(np, tail, style.get('glide_st', 0.0), style.get('vibrato_st', 0.0), seed=li)
                    want = hold * B * style.get('hold_fill', 0.96)
                    speed = min(max(len(z) / want, style.get('hold_min_speed', 0.35)), style['max_speed'])
                    z = _fade(np, _stretch(np, z, speed), 10, 160)
                    y = np.concatenate([y, z])
                beats_n = max(beats_n + hold, math.ceil(len(y) / B - 0.05))
            if len(y):
                y = _fade(np, y, 10, 60)
            voice_parts.append((t + int(RATE * 0.012), y))
            for k in range(beats_n):
                vel = (1.0 if k == 0 else 0.86) * rng.uniform(0.94, 1.0)
                events.append((t + k * B + int(rng.normal(0, RATE * 0.004)), 'mo', vel))
                if k < n:
                    beats.append(round((t + k * B) * 1000 / RATE))
            t += beats_n * B
        else:
            t = _place_syllables(np, rng, seg, n, onsets, t, B, style, events, beats, voice_parts)
        bell_here = last_line or ((li + 1) % style['bell_every'] == 0)
        if bell_here:
            # Chuông thỉnh vào chữ cuối câu.
            events.append((t - B * hold + int(RATE * 0.02), 'bell', 0.8))
        cues[ci] = [round(start * 1000 / RATE), round((t - start) * 1000 / RATE)]
        rest = style['line_rest'] + (style['bell_rest'] if bell_here and not last_line else 0)
        for k in range(rest):
            if style['mo_on_rest']:
                events.append((t + int(rng.normal(0, RATE * 0.004)), 'mo', 0.62))
            t += B

    # Chuông kết
    outro = style['outro']
    if outro == 'full':
        for k in range(2):
            t += int(RATE * 3.2)
            events.append((t, 'bell', 0.85 - 0.08 * k))
    t += int(RATE * (6.0 if outro != 'none' else 2.5))

    total = t + RATE
    voice = np.zeros(total, np.float32)
    perc = np.zeros(total, np.float32)
    for pos, y in voice_parts:
        end = min(total, pos + len(y))
        voice[pos:end] += y[: end - pos]
    if style.get('pitch_st'):
        voice = _shift(np, voice, style['pitch_st'])[:total]
        voice = np.pad(voice, (0, total - len(voice)))
    peak = np.abs(voice).max()
    if peak > 0:
        voice *= 0.8 / peak
    bells = [bell_hit(np, rng, hz=style.get('bell_hz', 233.0)) for _ in range(3)]
    for pos, kind, vel in events:
        pos = max(0, pos)
        s = mo_hit(np, rng, vel * style['mo_level'], style.get('mo_hz', 470.0)) if kind == 'mo' else bells[int(rng.integers(3))] * vel * style['bell_level']
        end = min(total, pos + len(s))
        perc[pos:end] += s[: end - pos]

    dry = voice + perc
    ir = room_ir(np, rng, style['rt60'])
    wet = convolve(np, dry, ir)[:total]
    mix = (1 - style['wet']) * dry + style['wet'] * wet
    mix /= max(1e-6, np.abs(mix).max() / 0.95)
    return mix.astype(np.float32), cues, beats, round(total * 1000 / RATE)


# ---------- kiểm thử ----------

def _fake_line(np, rng, n, syl_ms, hold_ms=0):
    seg = []
    for k in range(n):
        ln = int(RATE * ((syl_ms + hold_ms) if k == n - 1 else syl_ms) / 1000)
        t = np.arange(ln) / RATE
        f = 130 + 8 * k
        seg.append((0.4 * np.sin(2 * np.pi * f * t) * np.minimum(1, t * 40) * np.exp(-t * 1.2)).astype(np.float32))
        seg.append(np.zeros(int(RATE * 0.06), np.float32))
    x = np.concatenate(seg) + rng.normal(0, 0.001, sum(len(s) for s in seg)).astype(np.float32)
    on, acc = [], 0
    for k in range(n):
        on.append(round(acc * 1000 / RATE))
        acc += len(seg[2 * k]) + len(seg[2 * k + 1])
    return x, on


def _pitch(np, x):
    """Cao độ (Hz) của một đoạn bằng tự tương quan, đủ cho kiểm thử với tông sin."""
    x = x - x.mean()
    c = np.fft.irfft(np.abs(np.fft.rfft(x, 2 * len(x))) ** 2)[: len(x)]
    lo, hi = RATE // 400, RATE // 60
    k = lo + int(np.argmax(c[lo:hi]))
    if 0 < k < len(c) - 1:  # nội suy parabol quanh đỉnh
        a, b, d = c[k - 1], c[k], c[k + 1]
        k = k + 0.5 * (a - d) / (a - 2 * b + d)
    return RATE / k


def selftest():
    import numpy as np

    rng = np.random.default_rng(3)
    styles = load_styles()
    assert 'default' in styles
    for iid in [k for k in styles if k.startswith('kinh-')]:
        s = style_for(styles, iid)
        for key in ('bpm', 'hold', 'bell_every', 'intro', 'outro', 'fill'):
            assert key in s, (iid, key)
        # Tụng nhanh (Chú Đại Bi theo bản mẫu) tới 182 nhịp; trên 200 thì chữ không kịp rõ.
        assert 40 <= s['bpm'] <= 200, iid
        assert 150 <= s.get('mo_hz', 470) <= 800 and 120 <= s.get('bell_hz', 233) <= 500, iid
    s = style_for(styles, 'kinh-tan-phat')
    B = 60000 / s['bpm']
    # Chữ đọc kéo rất dài (3 giây, như AI ngân quá đà) vẫn bị nén về đúng số nhịp.
    lines = []
    for ci in range(4):
        x, on = _fake_line(np, rng, 7, 900 if ci % 2 else 450, 3000)
        lines.append((ci, x, 7, on))
    mix, cues, beats, ms = render(np, lines, s)
    assert len(beats) == 28, len(beats)
    d = np.diff(beats)
    inner = [v for v in d if v < B * 1.5]
    assert all(abs(v - B) <= 2 for v in inner), sorted(set(int(v) for v in d))
    assert max(d) <= B * (s['hold'] + s['line_rest'] + s['bell_rest']) + 2, max(d)
    assert len(cues) == 4 and all(c[1] > 0 for c in cues.values())
    assert abs(len(mix) / RATE * 1000 - ms) < 2 and np.abs(mix).max() <= 0.96
    # Lỗi 01/12/2026: bộ co giãn làm vài chữ to gấp ~80 lần, giọng bị chuẩn hóa mất hẳn, bản trộn chỉ còn chuông mõ.
    # Giữ: co giãn không làm to chữ, và giọng trong bản trộn phải nghe rõ ngang mõ.
    y = _stretch(np, (0.5 * np.sin(2 * np.pi * 150 * np.arange(RATE) / RATE)).astype(np.float32), 1.5)
    assert np.abs(y).max() <= 0.76, np.abs(y).max()
    quiet = dict(s, mo_level=0.0, bell_level=0.0)
    voice_only, *_ = render(np, lines, quiet)
    n = min(len(mix), len(voice_only))
    g = float(np.dot(mix[:n], voice_only[:n]) / max(1e-9, np.dot(voice_only[:n], voice_only[:n])))
    v_rms = np.sqrt(((g * voice_only[:n]) ** 2).mean())
    p_rms = np.sqrt(((mix[:n] - g * voice_only[:n]) ** 2).mean())
    assert v_rms > 0.5 * p_rms, (float(v_rms), float(p_rms))
    # Kiểu liền hơi (legato) cũng phải giữ đủ giọng và đúng số nhịp mõ cho mỗi chữ.
    lg, _, lg_beats, _ = render(np, lines, dict(s, legato=True))
    assert len(lg_beats) == len(beats) and np.abs(lg).max() > 0.5, len(lg_beats)
    # Tụng ngân (08/12/2026, chủ app: "tụng ngân, hơi giống hát như sư thầy"): chữ cuối hạ giọng đúng glide_st.
    tone = (0.5 * np.sin(2 * np.pi * 160 * np.arange(RATE) / RATE)).astype(np.float32)
    sung = _sing(np, tone, glide_st=-2.0, vib_st=0.0)
    head, end = _pitch(np, sung[: RATE // 5]), _pitch(np, sung[-RATE // 5:])
    assert abs(head - 160) < 3 and abs(12 * math.log2(end / head) + 2.0) < 0.35, (head, end)
    assert len(sung) > len(tone)  # hạ giọng thì chữ dài ra (ngân)
    vib = _sing(np, tone, glide_st=0.0, vib_st=0.4)
    assert abs(_pitch(np, vib) - 160) < 3 and abs(len(vib) - len(tone)) < RATE // 50
    # Kiểu ngân: vẫn mỗi chữ một nhịp mõ, chữ cuối câu chiếm đủ `hold` nhịp và có giọng tới gần hết chỗ ngân.
    sg = dict(s, legato=True, hold=3, glide_st=-2.0, vibrato_st=0.3)
    sm, sc, sb, _ = render(np, lines, dict(sg, mo_level=0.0, bell_level=0.0, wet=0.0))
    assert len(sb) == len(beats), len(sb)
    Bs = int(RATE * 60 / sg['bpm'])
    for ci, (st_ms, dur_ms) in sc.items():
        assert dur_ms >= (7 - 1 + 3) * Bs * 1000 / RATE - 2, (ci, dur_ms)
        a = int((st_ms + dur_ms) * RATE / 1000) - Bs  # nhịp ngân cuối cùng
        e_tail = np.sqrt((sm[a: a + Bs // 2] ** 2).mean())
        assert e_tail > 0.02, (ci, float(e_tail))
    print(f'chant_mix selftest ok: {len(beats)} chữ, nhịp {B:.0f} ms, bài {ms / 1000:.1f} giây, '
          f'giọng/chuông mõ {20 * np.log10(v_rms / max(p_rms, 1e-9)):+.1f} dB')


def demo(out):
    import numpy as np

    rng = np.random.default_rng(5)
    s = style_for(load_styles(), 'kinh-tan-phat')
    lines = []
    for ci in range(4):
        x, on = _fake_line(np, rng, 7, 520, 1600)
        lines.append((ci, x, 7, on))
    mix, *_ = render(np, lines, s)
    pcm = (np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes()
    import wave

    with wave.open(out, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm)
    print(out)


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'selftest':
        selftest()
    elif cmd == 'demo' and len(sys.argv) == 3:
        demo(sys.argv[2])
    else:
        sys.exit(__doc__)
