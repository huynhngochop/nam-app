# Mắt Nhà: xem camera mọi hãng trên một màn hình (Android trước)

Quy tắc chung ở `/CLAUDE.md`. Thiết kế: canvas "App xem camera đa hãng"; kiến trúc: tài liệu "Mắt Nhà — Kiến trúc kỹ thuật".

## Kết nối camera (ba tầng)

| Tầng | Ở đâu | Ghi chú |
| --- | --- | --- |
| 1. ONVIF/RTSP | `src/onvif/*`, `src/connectors/onvif.ts`, `src/brands.ts` | SOAP tự viết (không thư viện XML), WS-Security + bù lệch giờ + HTTP Digest. Đường dẫn RTSP mặc định theo hãng chỉ là gợi ý khi không có ONVIF. |
| 2. Cloud hãng | `src/connectors/cloud/{ezviz,imou,tuya}.ts` | HTTP API, không SDK native. Người dùng nhập khoá nhà phát triển của chính họ (như Home Assistant); khoá bí mật trong SecureStore. Chưa thử với tài khoản thật: cần kiểm tra trước khi phát hành. |
| 3. Khép kín | — | Xiaomi Mi Home…: app nói rõ "chưa hỗ trợ". |

Màn hình chỉ gọi `src/connectors/index.ts` (streamUrl, PTZ, preset, playbackUrl, httpSnapshot), không gọi thẳng ONVIF/cloud.

## Module native `modules/cam-kit`

- Android (Kotlin, Media3 1.11.1: exoplayer + rtsp + hls, không FFmpeg/libVLC): `CamView` (một ExoPlayer mỗi ô, SurfaceView cho lưới, TextureView để phóng to), chụp ảnh (PixelCopy), ghi MP4 không giải mã lại (`Recorder.kt`: renderer đọc mẫu nén → MediaMuxer), quét WS-Discovery + cổng TCP, `HubService` (foreground connectedDevice), widget 4 ô, PiP, `deviceInfo` (số bộ giải mã phần cứng), đàm thoại hai chiều (`TalkSession.kt`: RTSP backchannel ONVIF, micro → G.711 → RTP qua TCP; app hỏi camera một lần, lưu `caps.talk`, nút chỉ hiện khi camera có loa).
- iOS (Swift, MobileVLCKit): chỉ ô video + chụp ảnh. Chưa build trong CI.
- JS: `src/native/camkit.ts`, `src/native/CamView.tsx`; không có module thì trả rỗng, app vẫn mở được.

## Xem từ xa qua Hub

Không dùng WebRTC (APK không nặng thêm). `Tunnel.kt`: Hub giữ WebSocket tới relay cho mỗi địa điểm đang chia sẻ; máy xem ở ngoài mạng camera mở cổng 127.0.0.1, ExoPlayer phát RTSP (TCP) qua cổng đó → relay → Hub → camera. `src/remote.ts` quyết định khi nào đi đường này (`viaHub` trong `streamUrl`); `src/lib/relay.ts` phần thuần có test. Phòng relay = sha256(mã chia sẻ + ":relay"); Hub chỉ mở tới đúng ip:cổng camera của địa điểm. OkHttp dùng bản có sẵn của React Native (`compileOnly`). Không cấu hình relay thì tắt hẳn.

## Hiệu năng

- Lưới: `src/grid.ts` giới hạn số ô phát cùng lúc theo RAM và `maxSupportedInstances` của bộ giải mã; ô còn lại hiện ảnh chụp gần nhất. Lưới luôn dùng luồng phụ; 4G thì tối đa 4 ô.
- App chạy nền: mọi ô dừng (trừ PiP). Tự nối lại theo backoff 1→30 giây; lỗi mật khẩu/đường dẫn thì dừng hẳn.
- Sự kiện: `src/events.ts` gộp trùng trong 60 giây, giữ 30 ngày, tối đa 3.000; lưu bằng `bigKvStorage`.

## Riêng tư

- Mật khẩu camera, khoá cloud, mã chia sẻ: chỉ trong `src/secure.ts` (SecureStore).
- Chia sẻ gia đình: `src/lib/seal.ts` mã hoá đầu-cuối; máy chủ (RPC `nc_mn_*` trong nam-cloud) chỉ giữ dữ liệu đã mã hoá.
- AI: tóm tắt chỉ gửi thống kê. Lọc báo động giả (Pro, người dùng bật): ảnh sự kiện ≤ 320 KB gửi Cổng AI `mn-label` (Gemini), không lưu; `src/lib/label.ts` đổi loại sự kiện và bỏ báo khi AI không thấy gì. Không có nhận diện khuôn mặt.

## Quảng cáo

Banner ngay trên menu dưới ở 5 tab (`TabBarWithAd`); màn không có menu dùng `BottomAd` (Hub, Điểm an ninh, Thư viện, Giới thiệu). Không quảng cáo ở màn xem camera, xem lại toàn màn hình và luồng thêm camera. Pro ẩn quảng cáo.

## Còn dở

- Xem từ xa cần dựng relay (`relay/` trong nam-cloud) và build với `EXPO_PUBLIC_MN_RELAY=wss://…`; chưa thử với mạng 4G thật.
- Tuya và Imou cần thử với tài khoản thật; Imou có thể đã giới hạn số thiết bị của tài khoản nhà phát triển miễn phí.
- Giá gói Pro (`PRICE_MN_PRO_*`) để trống.

## Số đo APK

| Ngày | Bản | Dung lượng | Ghi chú |
| --- | --- | --- | --- |
| 18/12/2026 | 0.1.0 | 27.512 KB (arm64, release) | Lần build CI đầu (PR #38); ngân sách 29.700 KB (+8%) |
| 19/12/2026 | 0.1.0 | 27.536 KB (arm64, release) | +24 KB: AI lọc báo động giả, đàm thoại 2 chiều, xem từ xa qua Hub (PR #41) |
