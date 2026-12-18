# Dò nhịp nhạc (luồng H, đợt 2)

Hàm thuần trong `index.ts`: nhận dạng sóng từ `waveform()` của bộ máy video, trả mốc nhịp (ms), BPM và điểm khởi phát.

- `detectBeats(wave, { durationMs, startMs })`: đường khởi phát (độ tăng năng lượng nén log) → ngưỡng thích nghi →
  tự tương quan ra BPM (60–180, ưu tiên nhẹ quanh 120) → mốc nhịp hút vào đỉnh gần nhất.
- `snapDurationsToBeats(durations, beatsMs)`: hút điểm chuyển giữa các đoạn vào mốc nhịp gần nhất.
- Dùng ở "Video từ ảnh" (`TimingOption` kiểu `snap`, nút "Khớp nhịp nhạc"). Phân giải: cột khoảng 25 ms (tối đa 4000
  cột cho 100 giây đầu bài), phần sau bài nối theo khoảng nhịp trung vị.
