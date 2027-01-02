#!/usr/bin/env python3
"""Cử chỉ hai ngón trên máy ảo cho e2e (Maestro không có chụm hai ngón): ghi thẳng sự kiện cảm ứng đa điểm
(giao thức B) vào màn cảm ứng ảo bằng `sendevent` trong adb shell.

Dùng:
  mt-gesture.py pinch <x> <y> <nửa khoảng cách đầu> <nửa khoảng cách cuối>   (toạ độ điểm ảnh màn hình)
  mt-gesture.py bounds <cây giao diện .json> <biểu thức chính quy>            → "x1 y1 x2 y2" của phần tử đầu khớp
  mt-gesture.py b3 <thư mục kết quả> <biểu thức nhãn đoạn>                  chụm thu timeline, đoạn phải hẹp lại
  mt-gesture.py c1 <thư mục kết quả> <biểu thức nhãn đoạn>                  chọn đoạn, chụm phóng khung xem trước
  mt-gesture.py square <video xuất>                                         ô trắng giữa khung phải to ≥ 1,3 lần

Hai ngón nằm ngang, cùng toạ độ y (không xoay), di chuyển đều trong ~0,6 giây.
"""
import json
import re
import subprocess
import sys
import time

EV_SYN, EV_KEY, EV_ABS = 0, 1, 3
SYN_REPORT = 0
BTN_TOUCH = 0x14A
ABS_MT_SLOT, ABS_MT_TOUCH_MAJOR, ABS_MT_POSITION_X, ABS_MT_POSITION_Y = 0x2F, 0x30, 0x35, 0x36
ABS_MT_TRACKING_ID, ABS_MT_PRESSURE = 0x39, 0x3A


def adb(*args: str, check: bool = True) -> str:
    return subprocess.run(["adb", *args], capture_output=True, text=True, check=check, timeout=60).stdout


def touch_device() -> tuple[str, dict[int, int], set[int]]:
    """Màn cảm ứng đa điểm của màn hình chính: đường dẫn, giá trị lớn nhất của từng trục ABS, các mã ABS có.
    Trình giả lập có thể có nhiều thiết bị virtio_input_multi_touch_N (mỗi màn một cái): ưu tiên _1."""
    out = adb("shell", "getevent", "-p")
    found: list[list] = []
    cur = None
    for line in out.splitlines():
        m = re.match(r"add device \d+: (\S+)", line)
        if m:
            cur = [m.group(1), "", {}, set()]
            found.append(cur)
            continue
        m = re.match(r'\s+name:\s+"(.*)"', line)
        if m and cur:
            cur[1] = m.group(1)
            continue
        m = re.match(r"\s+(?:ABS \(0003\): )?([0-9a-f]{4})\s+: value -?\d+, min (-?\d+), max (\d+)", line)
        if m and cur:
            code = int(m.group(1), 16)
            cur[2][code] = int(m.group(3))
            cur[3].add(code)
    touch = [f for f in found if ABS_MT_POSITION_X in f[2]]
    if not touch:
        raise SystemExit("FAIL: không thấy màn cảm ứng đa điểm (getevent -p)")
    touch.sort(key=lambda f: (not f[1].endswith("_1"), f[1]))
    dev, name, maxes, codes = touch[0]
    print(f"màn cảm ứng: {dev} {name!r}, X tối đa {maxes[ABS_MT_POSITION_X]}, Y tối đa {maxes[ABS_MT_POSITION_Y]}")
    return dev, maxes, codes


def screen_size() -> tuple[int, int]:
    out = adb("shell", "wm", "size")
    m = re.findall(r"(\d+)x(\d+)", out)
    w, h = m[-1]
    return int(w), int(h)


def pinch(x: float, y: float, d0: float, d1: float, steps: int = 12) -> None:
    dev, maxes, codes = touch_device()
    sw, sh = screen_size()
    kx = (maxes[ABS_MT_POSITION_X] + 1) / sw
    ky = (maxes[ABS_MT_POSITION_Y] + 1) / sh
    lines: list[str] = []

    def ev(t: int, c: int, v: int) -> None:
        lines.append(f"sendevent {dev} {t} {c} {v}")

    def syn() -> None:
        ev(EV_SYN, SYN_REPORT, 0)

    def finger(slot: int, fx: float, down: bool = False) -> None:
        ev(EV_ABS, ABS_MT_SLOT, slot)
        if down:
            ev(EV_ABS, ABS_MT_TRACKING_ID, 700 + slot)
            if ABS_MT_TOUCH_MAJOR in codes:
                ev(EV_ABS, ABS_MT_TOUCH_MAJOR, 5)
            if ABS_MT_PRESSURE in codes:
                ev(EV_ABS, ABS_MT_PRESSURE, min(50, maxes.get(ABS_MT_PRESSURE, 50)))
        ev(EV_ABS, ABS_MT_POSITION_X, round(fx * kx))
        ev(EV_ABS, ABS_MT_POSITION_Y, round(y * ky))

    # Ngón đầu chạm, rồi ngón hai (như tay người), rồi cùng dời.
    finger(0, x - d0, down=True)
    ev(EV_KEY, BTN_TOUCH, 1)
    syn()
    finger(1, x + d0, down=True)
    syn()
    for i in range(1, steps + 1):
        d = d0 + (d1 - d0) * i / steps
        finger(0, x - d)
        finger(1, x + d)
        syn()
        lines.append("sleep 0.05")
    lines.append("sleep 0.2")
    ev(EV_ABS, ABS_MT_SLOT, 0)
    ev(EV_ABS, ABS_MT_TRACKING_ID, -1)
    ev(EV_ABS, ABS_MT_SLOT, 1)
    ev(EV_ABS, ABS_MT_TRACKING_ID, -1)
    ev(EV_KEY, BTN_TOUCH, 0)
    syn()
    # Một lệnh adb shell cho cả cử chỉ (mỗi lần gọi adb mất hàng chục ms, làm cử chỉ đứt quãng).
    cmd = " ; ".join(lines)
    r = subprocess.run(["adb", "shell", cmd], capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        # Lượt 288474e: sendevent trả lỗi khi chạy bằng người dùng shell. Ghi lỗi ra, thử lại bằng su (ảnh google_apis
        # của máy ảo có su), không dùng adb root vì nó khởi động lại adbd và làm Maestro mất kết nối.
        print(f"sendevent lỗi ({r.returncode}): {(r.stderr or r.stdout).strip()[:300]}")
        r = subprocess.run(["adb", "shell", f"su 0 sh -c '{cmd}'"], capture_output=True, text=True, timeout=60)
        if r.returncode != 0:
            raise RuntimeError(f"sendevent bằng su cũng lỗi ({r.returncode}): {(r.stderr or r.stdout).strip()[:300]}")
    print(f"chụm {dev} tại ({x:.0f}, {y:.0f}): nửa khoảng cách {d0:.0f} → {d1:.0f} px (màn {sw}x{sh})")


def hierarchy(path: str) -> None:
    with open(path, "w") as f:
        subprocess.run(["maestro", "hierarchy"], stdout=f, stderr=subprocess.DEVNULL, timeout=120, check=False)


def find(path: str, pattern: str) -> dict | None:
    try:
        tree = json.load(open(path))
    except (OSError, ValueError):
        return None
    rx = re.compile(pattern)
    stack = [tree]
    while stack:
        n = stack.pop(0)
        a = n.get("attributes", {})
        t = a.get("accessibilityText") or a.get("text") or ""
        if t and rx.fullmatch(t):
            return a
        stack.extend(n.get("children", []))
    return None


def box(a: dict) -> tuple[int, int, int, int]:
    x1, y1, x2, y2 = map(int, re.findall(r"-?\d+", a["bounds"]))
    return x1, y1, x2, y2


def need(out: str, name: str, pattern: str) -> tuple[dict, tuple[int, int, int, int]]:
    path = f"{out}/{name}.json"
    for _ in range(3):
        hierarchy(path)
        a = find(path, pattern)
        if a:
            return a, box(a)
        time.sleep(3)
    raise SystemExit(f"FAIL: không thấy phần tử '{pattern}' ({name}.json)")


def b3(out: str, pattern: str) -> int:
    _, (x1, y1, x2, y2) = need(out, "pinch-b3-before", pattern)
    w0 = x2 - x1
    # Chụm thu (hai ngón từ xa lại gần) ở giữa màn, ngang hàng đoạn video trên timeline.
    pinch(160 if x2 > 160 else (x1 + x2) / 2, (y1 + y2) / 2, 110, 25)
    time.sleep(2)
    _, (a1, _, a2, _) = need(out, "pinch-b3-after", pattern)
    w1 = a2 - a1
    ok = w1 <= w0 * 0.6
    print(f"{'PASS' if ok else 'FAIL'}: đoạn trên timeline rộng {w0} → {w1} px (cần ≤ 60%)")
    return 0 if ok else 1


def c1(out: str, pattern: str) -> int:
    a, (x1, y1, x2, y2) = need(out, "pinch-c1-before", pattern)
    if a.get("selected") != "true":
        adb("shell", "input", "tap", str((x1 + min(x2, 319)) // 2), str((y1 + y2) // 2))
        time.sleep(2)
        a, _ = need(out, "pinch-c1-selected", pattern)
    if a.get("selected") != "true":
        print("FAIL: không chọn được đoạn video")
        return 1
    sw, sh = screen_size()
    # Khung xem trước: giữa bề ngang, khoảng 38% chiều cao màn (trên thanh phát và timeline).
    pinch(sw / 2, sh * 0.38, 20, 50)
    time.sleep(2)
    print("đã chụm phóng đoạn trên khung xem trước (kiểm bằng video xuất)")
    return 0


def square(video: str) -> int:
    """Video thử của C1: nền đen, ô trắng 240 px giữa khung 1280x720. Sau khi chụm phóng, ô trong video xuất (đưa về
    1280x720) phải rộng ≥ 1,3 lần."""
    raw = subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-ss", "1.5", "-i", video, "-frames:v", "1", "-vf", "scale=1280:720,format=gray",
         "-f", "rawvideo", "-"],
        capture_output=True, check=True,
    ).stdout
    if len(raw) != 1280 * 720:
        print("FAIL: không đọc được khung")
        return 1
    row = raw[360 * 1280:361 * 1280]
    col = bytes(raw[y * 1280 + 640] for y in range(720))
    w = sum(1 for v in row if v > 128)
    h = sum(1 for v in col if v > 128)
    ratio = min(w, h) / 240
    ok = ratio >= 1.3
    print(f"{'PASS' if ok else 'FAIL'}: ô trắng {w}x{h} px (gốc 240), phóng {ratio:.2f} lần (cần ≥ 1,3)")
    return 0 if ok else 1


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    cmd = sys.argv[1]
    if cmd == "pinch":
        pinch(*map(float, sys.argv[2:6]))
        return 0
    if cmd == "bounds":
        a = find(sys.argv[2], sys.argv[3])
        if not a:
            return 1
        print(*box(a))
        return 0
    if cmd == "b3":
        return b3(sys.argv[2], sys.argv[3])
    if cmd == "c1":
        return c1(sys.argv[2], sys.argv[3])
    if cmd == "square":
        return square(sys.argv[2])
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main())
