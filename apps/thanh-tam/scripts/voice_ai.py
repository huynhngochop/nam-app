"""Giọng đọc AI (Gemini) cho văn khấn và kinh: chia đoạn cho máy chủ đọc, rồi đóng bản đã đọc vào app.

Máy chủ: hàm voice-tts trên Supabase (server/supabase/functions/voice-tts) đọc từng đoạn theo lượt miễn phí,
lưu WAV công khai và <app>/jobs.json liệt kê đoạn đã xong.

  python3 voice_ai.py jobs voice-text.json ai-jobs.json
      Chia mỗi bài thành đoạn ≤ 700 ký tự theo ranh giới câu, mỗi câu một dòng, dòng trống giữa hai đoạn văn.
      Câu cần người khấn tự đọc (tên, địa chỉ) không gửi đi: lúc đóng gói sẽ chèn khoảng lặng.
      Văn khấn làm trước, kinh ngắn trước kinh dài. CI đăng tệp này ở Releases để máy chủ nạp.

  python3 voice_ai.py bundle voice-text.json <url_kho> <thư_mục_assets> <voiceBundle.ts> <thư_mục_tải>
      Tải các bài đã đọc đủ đoạn và khớp mã băm, căn mốc từng câu theo chỗ ngừng, chèn khoảng lặng ở chỗ
      tự đọc, chuẩn hóa âm lượng, nén AAC. Văn khấn rồi kinh ngắn vào bản cài cho tới BUNDLE_MB
      (sinh src/data/voiceBundle.ts: require từng tệp + mốc câu); bài còn lại vào <thư_mục_tải> kèm
      manifest.json để đăng ở Releases thanh-tam-voice, app tải khi người dùng chọn.
      Bài máy chủ chưa đọc xong thì bỏ qua: app vẫn tải giọng mẫu cũ cho bài đó.
"""
import hashlib
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import wave

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
STYLES = None  # nạp khi đóng gói (chant-style.json)

LIMIT = 700  # ký tự mỗi đoạn: máy chủ phải đọc xong trong một lần gọi (≈150 giây)
RATE = 24000
FIELD_MS = 2400  # chỗ người khấn tự đọc tên, địa chỉ
PART_GAP_MS = 700  # nối hai đoạn của cùng một bài
LEAD_MS = 250  # khoảng lặng đầu bài
BUNDLE_MB = 11.0  # giọng AI trong bản cài (ngân sách APK 45 MB); bài vượt phần này thì để tải về
KBPS = 24  # AAC-LC một kênh 24 kHz: đủ rõ cho giọng nói
KBPS_KINH = 40  # kinh đã trộn chuông mõ: cần thêm bit để tiếng chuông ngân không rè
CREDIT = ('Giọng đọc mẫu tạo bằng AI (Google Gemini): văn khấn giọng nam trầm, kinh tụng như sư thầy; '
          'chuông mõ tự tổng hợp, dựng đúng nhịp từng chữ.')
# Kinh: thêm chút vang như trong chánh điện (hai tiếng dội ngắn, nhỏ), không làm nhòe chữ.
KINH_ECHO = 'aecho=0.85:0.6:55|110:0.18|0.10'


def text_of(cue):
    return cue['text'].strip().lstrip(',;: ').strip() if 'text' in cue else ''


def make_jobs(items):
    khan = [i for i in items if i['kind'] == 'khan']
    kinh = sorted((i for i in items if i['kind'] == 'kinh'), key=lambda i: sum(len(text_of(c)) for c in i['cues']))
    jobs = []
    for rank, it in enumerate(khan + kinh):
        parts, cur, size = [], [], 0
        for idx, c in enumerate(it['cues']):
            t = text_of(c)
            if not t:
                continue
            if cur and size + len(t) > LIMIT:
                parts.append(cur)
                cur, size = [], 0
            cur.append((idx, t, c['p']))
            size += len(t) + 1
        if cur:
            parts.append(cur)
        for n, part in enumerate(parts):
            lines, prev = [], None
            for _, t, p in part:
                if prev is not None and p != prev:
                    lines.append('')
                lines.append(t)
                prev = p
            jobs.append({
                'id': f"{it['id']}.p{n + 1}", 'item': it['id'], 'part': n + 1, 'parts': len(parts),
                'kind': it['kind'], 'hash': it['hash'], 'script': '\n'.join(lines),
                'cues': [x[0] for x in part],
                'priority': (0 if it['kind'] == 'khan' else 1000) + rank * 10 + n,
            })
    return jobs


# ---------- căn mốc câu ----------

def frames_db(x, np):
    """Năng lượng từng khung 10 ms (dB)."""
    hop = RATE // 100
    n = len(x) // hop
    f = x[: n * hop].reshape(n, hop)
    rms = np.sqrt((f * f).mean(axis=1) + 1e-9)
    return 20 * np.log10(rms + 1e-9)


def find_gaps(db, np):
    """Các quãng lặng ≥ 150 ms nằm giữa tiếng đọc: (khung đầu, khung cuối). Kèm khung đầu, cuối của tiếng."""
    thr = max(np.percentile(db, 95) - 32, np.percentile(db, 10) + 6)
    loud = db > thr
    idx = np.flatnonzero(loud)
    if len(idx) == 0:
        return [], 0, len(db)
    first, last = int(idx[0]), int(idx[-1])
    gaps, run = [], None
    for i in range(first, last + 1):
        if not loud[i]:
            run = i if run is None else run
        elif run is not None:
            if i - run >= 15:
                gaps.append((run, i))
            run = None
    return gaps, first, last + 1


def syllables(s):
    return max(1, len(s.split()))


def align(lines, paras, db, np):
    """Chọn L-1 chỗ cắt cho L dòng. Chỗ ngừng dài, gần vị trí ước theo số âm tiết thì được ưu tiên.
    Thiếu chỗ ngừng thì cắt ở vị trí ước. Trả về khung bắt đầu từng dòng và khung kết thúc dòng cuối."""
    gaps, first, end = find_gaps(db, np)
    L = len(lines)
    if L == 1:
        return [first], end
    w = [syllables(t) + 1 for t in lines]
    tot = sum(w)
    span = end - first
    expect = [first + span * sum(w[:k]) / tot for k in range(1, L)]
    unit = span / L  # độ dài trung bình một dòng (khung)
    cands = [((a + b) / 2, b - a) for a, b in gaps]
    K = L - 1
    NEG = -1e18
    # best[k][c]: điểm tốt nhất khi chỗ cắt thứ k dùng ứng viên c (c = len(cands) là cắt ảo ở vị trí ước)
    best = [[NEG] * (len(cands) + 1) for _ in range(K)]
    back = [[-1] * (len(cands) + 1) for _ in range(K)]

    def pos(k, c):
        return expect[k] if c == len(cands) else cands[c][0]

    def score(k, c):
        if c == len(cands):
            return -4.0
        center, length = cands[c]
        d = abs(center - expect[k]) / unit
        bonus = 0.6 if paras[k + 1] != paras[k] else 0.0
        return (1 + bonus) * math.log1p(length / 15) - 1.2 * d * d

    for c in range(len(cands) + 1):
        best[0][c] = score(0, c)
    for k in range(1, K):
        for c in range(len(cands) + 1):
            p = pos(k, c)
            s = score(k, c)
            for b in range(len(cands) + 1):
                if best[k - 1][b] > NEG and pos(k - 1, b) + 20 <= p and best[k - 1][b] + s > best[k][c]:
                    best[k][c] = best[k - 1][b] + s
                    back[k][c] = b
    c = max(range(len(cands) + 1), key=lambda i: best[K - 1][i])
    cuts = []
    for k in range(K - 1, -1, -1):
        cuts.append(pos(k, c))
        c = back[k][c]
    cuts.reverse()
    return [first] + [int(x) for x in cuts], end


# ---------- mốc từng chữ (để app gõ mõ đúng chữ) ----------

def syllable_onsets(seg, n, np):
    """Mốc bắt đầu (ms, tính từ đầu đoạn) của n âm tiết trong một dòng kinh tụng đều.
    Tìm chỗ năng lượng tăng mạnh (đầu mỗi chữ), giữ n chỗ mạnh nhất cách nhau đủ xa; tìm không đủ thì chia đều."""
    hop = RATE // 100  # 10 ms
    m = len(seg) // hop
    if n <= 0 or m < 3:
        return []
    f = seg[: m * hop].reshape(m, hop)
    env = np.sqrt((f * f).mean(axis=1) + 1e-9)
    env = np.convolve(env, np.ones(3) / 3, mode='same')  # làm mượt 30 ms
    db = 20 * np.log10(env + 1e-9)
    loud = np.flatnonzero(db > db.max() - 30)
    if len(loud) == 0:
        return []
    a, b = int(loud[0]), int(loud[-1]) + 1
    even = [round((a + (b - a) * k / n) * 10) for k in range(n)]
    if n == 1:
        return [a * 10]
    rise = np.diff(db, prepend=db[0])
    rise[db < db.max() - 24] = 0  # bỏ tiếng thở, nền
    gap = max(6, int((b - a) / n * 0.55))  # hai chữ cách nhau ít nhất ~nửa nhịp
    order = np.argsort(-rise)
    picked = []
    for i in order:
        if rise[i] <= 0.8 or len(picked) >= n:
            break
        if i < a or i >= b:
            continue
        if all(abs(int(i) - j) >= gap for j in picked):
            picked.append(int(i))
    if len(picked) < n:
        # Không đủ chỗ rõ ràng (chữ dính nhau): chia đều theo độ dài dòng, giữ mõ đều tay.
        return even
    picked.sort()
    out = [p * 10 for p in picked]
    out[0] = min(out[0], a * 10)
    return out


def selftest():
    """Thử bộ dò mốc chữ với âm giả: n tiếng ngắn cách đều, có nhiễu nhẹ."""
    import numpy as np

    rng = np.random.default_rng(1)
    for n, beat_ms in [(4, 600), (7, 520), (12, 450)]:
        seg = rng.normal(0, 0.002, RATE * (n * beat_ms + 400) // 1000).astype(np.float32)
        want = []
        for k in range(n):
            st = RATE * (200 + k * beat_ms) // 1000
            ln = RATE * int(beat_ms * 0.7) // 1000
            t = np.arange(ln) / RATE
            seg[st: st + ln] += (0.3 * np.sin(2 * np.pi * 140 * t) * np.exp(-t * 4)).astype(np.float32)
            want.append(200 + k * beat_ms)
        got = syllable_onsets(seg, n, np)
        err = max(abs(g - w) for g, w in zip(got, want))
        assert len(got) == n and err <= 40, (n, got, want)
    print('selftest ok')


def read_wav(path, np):
    with wave.open(path, 'rb') as r:
        assert r.getframerate() == RATE and r.getsampwidth() == 2 and r.getnchannels() == 1
        return np.frombuffer(r.readframes(r.getnframes()), dtype='<i2').astype(np.float32) / 32768


def fetch(url, dst=None):
    req = urllib.request.Request(url, headers={'User-Agent': 'nam-app-ci'})
    with urllib.request.urlopen(req, timeout=120) as r:
        data = r.read()
    if dst:
        with open(dst, 'wb') as f:
            f.write(data)
    return data


def bundle(items, base, assets, ts_out, dl_dir):
    import numpy as np
    import chant_mix

    global STYLES
    STYLES = chant_mix.load_styles()

    base = base.rstrip('/')
    man = json.loads(fetch(f'{base}/thanh-tam/jobs.json'))
    by_item = {}
    for j in man['jobs']:
        by_item.setdefault(j['item'], []).append(j)
    # cache: chỉ WAV tải từ kho (CI giữ lại giữa các lượt chạy). Tệp dựng ra (.pcm, .m4a) để thư mục tạm riêng,
    # không làm phình cache.
    cache = os.environ.get('VOICE_CACHE', '.voice-cache')
    os.makedirs(cache, exist_ok=True)
    work = tempfile.mkdtemp(prefix='voice-work-')
    os.makedirs(assets, exist_ok=True)
    built = {}
    for it in items:
        parts = sorted(by_item.get(it['id'], []), key=lambda j: j['part'])
        if not parts or len(parts) != parts[0]['parts'] or any(j['hash'] != it['hash'] for j in parts):
            continue
        segs = {}  # chỉ số câu → mẫu âm
        for j in parts:
            # Đoạn dài nằm ở nhiều tệp (kho giới hạn ~5 MB mỗi tệp), tên cách nhau dấu phẩy: nối lại theo thứ tự.
            chunks = []
            for name in j['file'].split(','):
                local = os.path.join(cache, os.path.basename(name))
                if not os.path.exists(local):
                    fetch(f'{base}/{name}', local)
                chunks.append(read_wav(local, np))
            x = np.concatenate(chunks)
            db = frames_db(x, np)
            lines = [text_of(it['cues'][i]) for i in j['cues']]
            paras = [it['cues'][i]['p'] for i in j['cues']]
            starts, end = align(lines, paras, db, np)
            hop = RATE // 100
            pad = 5  # 50 ms
            bounds = [max(0, (starts[0] - pad))] + starts[1:] + [min(len(db), end + pad)]
            for k, ci in enumerate(j['cues']):
                segs[ci] = x[bounds[k] * hop: bounds[k + 1] * hop]
        if it['kind'] == 'kinh':
            # Kinh: dựng bản tụng hoàn chỉnh (mỗi chữ một nhịp mõ, chuông theo nghi thức, vang chánh điện).
            import chant_mix

            style = chant_mix.style_for(STYLES, it['id'])
            lines = []
            for ci, c in enumerate(it['cues']):
                if ci in segs:
                    n = syllables(text_of(c))
                    lines.append((ci, segs[ci], n, syllable_onsets(segs[ci], n, np)))
            mix, cmap, beats, total_ms = chant_mix.render(np, lines, style)
            cues = [cmap.get(ci, [0, 0]) for ci in range(len(it['cues']))]
            pcm = (np.clip(mix, -1, 1) * 32767).astype('<i2').tobytes()
            built[it['id']] = {'pcm': pcm, 'cues': cues, 'ms': total_ms, 'hash': it['hash'], 'kind': 'kinh',
                               'beats': beats, 'mixed': True}
            print(f"  {it['id']}: {len(beats)} chữ, {style['bpm']} nhịp/phút, {total_ms / 60000:.1f} phút")
            continue
        out, cues, t = [np.zeros(RATE * LEAD_MS // 1000, np.float32)], [], LEAD_MS
        beats = []  # kinh: mốc từng chữ (ms từ đầu bài) để app gõ mõ đúng nhịp giọng tụng
        prev_part = None
        part_of = {ci: j['part'] for j in parts for ci in j['cues']}
        for ci, c in enumerate(it['cues']):
            if ci in segs:
                if prev_part is not None and part_of[ci] != prev_part:
                    out.append(np.zeros(RATE * PART_GAP_MS // 1000, np.float32))
                    t += PART_GAP_MS
                prev_part = part_of[ci]
                s = segs[ci]
                ms = round(len(s) * 1000 / RATE)
                out.append(s)
                if it['kind'] == 'kinh':
                    beats += [t + o for o in syllable_onsets(s, syllables(text_of(c)), np)]
            else:
                ms = FIELD_MS if 'field' in c else 0
                out.append(np.zeros(RATE * ms // 1000, np.float32))
            cues.append([t, ms])
            t += ms
        out.append(np.zeros(RATE * 600 // 1000, np.float32))
        pcm = (np.clip(np.concatenate(out), -1, 1) * 32767).astype('<i2').tobytes()
        built[it['id']] = {'pcm': pcm, 'cues': cues, 'ms': t + 600, 'hash': it['hash'], 'kind': it['kind'],
                           'beats': beats}

    prio = {j['item']: j['priority'] for j in man['jobs']}
    order = sorted(built, key=lambda i: prio.get(i, 1e9))
    os.makedirs(dl_dir, exist_ok=True)
    entries, downloads, used = {}, {}, 0
    for iid in order:
        b = built[iid]
        raw = os.path.join(work, f'{iid}.pcm')
        with open(raw, 'wb') as f:
            f.write(b['pcm'])
        name = f"{iid}-{hashlib.sha1(b['pcm']).hexdigest()[:6]}.m4a"
        tmp = os.path.join(work, name)
        subprocess.run(
            ['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(RATE), '-ac', '1', '-i', raw,
             '-af', (KINH_ECHO + ',' if b['kind'] == 'kinh' and not b.get('mixed') else '') + 'loudnorm=I=-18:TP=-2:LRA=11',
             '-ar', str(RATE), '-c:a', 'aac', '-b:a', f"{KBPS_KINH if b.get('mixed') else KBPS}k",
             '-movflags', '+faststart', tmp],
            check=True,
        )
        size = os.path.getsize(tmp)
        entry = {'file': name, 'bytes': size, 'ms': b['ms'], 'hash': b['hash'], 'cues': b['cues']}
        if b['beats']:
            entry['beats'] = b['beats']
        if b.get('mixed'):
            entry['mixed'] = True  # đã có chuông mõ trong tệp: app không gõ thêm
        # Bài đã vượt phần bản cài thì các bài sau cũng để tải, giữ thứ tự ưu tiên dễ đoán.
        if not downloads and used + size <= BUNDLE_MB * 1048576:
            shutil.move(tmp, os.path.join(assets, name))
            entries[iid] = entry
            used += size
        else:
            shutil.move(tmp, os.path.join(dl_dir, name))
            downloads[iid] = entry
    for f in os.listdir(assets):
        if f.endswith('.m4a') and f not in {e['file'] for e in entries.values()}:
            os.remove(os.path.join(assets, f))
    # Bài máy chủ chưa đọc xong: giữ bản tải cũ (tệp vẫn nằm ở Releases) để app vẫn tải được.
    old = os.environ.get('VOICE_OLD_MANIFEST')
    keep = {}
    if old and os.path.exists(old):
        prev = json.load(open(old, encoding='utf-8')).get('items', {})
        keep = {i: e for i, e in prev.items() if i not in built}
    with open(os.path.join(dl_dir, 'manifest.json'), 'w', encoding='utf-8') as f:
        json.dump({'v': 2, 'voice': 'gemini', 'credit': CREDIT, 'items': {**keep, **downloads}}, f,
                  ensure_ascii=False)
    rel = os.path.relpath(assets, os.path.dirname(ts_out)).replace(os.sep, '/')
    rel = rel if rel.startswith('.') else f'./{rel}'
    rows = []
    for iid in sorted(entries):
        e = entries[iid]
        rows.append(
            f"  '{iid}': {{ asset: require('{rel}/{e['file']}'), bytes: {e['bytes']}, ms: {e['ms']}, "
            f"hash: '{e['hash']}', cues: {json.dumps(e['cues'], separators=(',', ':'))}"
            + (f", beats: {json.dumps(e['beats'], separators=(',', ':'))}" if e.get('beats') else '')
            + (', mixed: true' if e.get('mixed') else '') + " },"
        )
    credit = CREDIT if entries else ''
    ts = (
        "// Sinh tự động trên CI (apps/thanh-tam/scripts/voice_ai.py bundle), không sửa tay.\n"
        "// Giọng đọc AI đóng sẵn trong bản cài; bản trong git để trống, app tải giọng mẫu qua mạng.\n"
        "import type { BundledVoices } from '../lib/voiceBundle';\n\n"
        f"export const VOICE_BUNDLE_CREDIT = {json.dumps(credit, ensure_ascii=False)};\n"
        "export const BUNDLED_VOICES: BundledVoices = {\n" + '\n'.join(rows) + "\n};\n"
    )
    with open(ts_out, 'w', encoding='utf-8') as f:
        f.write(ts)
    mb = used / 1048576
    dmb = sum(e['bytes'] for e in downloads.values()) / 1048576
    mins = sum(b['ms'] for b in built.values()) / 60000
    print(f'{len(built)}/{len(items)} bài xong ({mins:.0f} phút). Trong app: {len(entries)} bài, {mb:.1f} MB. '
          f'Để tải: {len(downloads)} bài, {dmb:.1f} MB')
    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary:
        with open(summary, 'a', encoding='utf-8') as f:
            f.write(f"Giọng AI: trong app {len(entries)} bài ({mb:.1f} MB), để tải {len(downloads)} bài "
                    f"({dmb:.1f} MB); máy chủ xong {man['done']}/{man['total']} đoạn\n")


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'jobs' and len(sys.argv) == 4:
        items = json.load(open(sys.argv[2], encoding='utf-8'))
        jobs = make_jobs(items)
        with open(sys.argv[3], 'w', encoding='utf-8') as f:
            json.dump(jobs, f, ensure_ascii=False)
        print(f'{len(jobs)} đoạn, {sum(len(j["script"]) for j in jobs)} ký tự')
    elif cmd == 'selftest':
        selftest()
        import chant_mix

        chant_mix.selftest()
    elif cmd == 'bundle' and len(sys.argv) == 7:
        items = json.load(open(sys.argv[2], encoding='utf-8'))
        bundle(items, sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6])
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
