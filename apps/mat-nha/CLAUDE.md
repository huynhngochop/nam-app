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

- Android (Kotlin, Media3 1.11.1: exoplayer + rtsp + hls, không FFmpeg/libVLC): `CamView` (một ExoPlayer mỗi ô, SurfaceView cho lưới, TextureView để phóng to), chụp ảnh (PixelCopy), ghi MP4 không giải mã lại (`Recorder.kt`: renderer đọc mẫu nén → MediaMuxer), quét mạng (WS-Discovery, gói UDP thô `udpProbe` do JS dựng, mDNS qua NsdManager, cổng TCP), tìm camera chưa vào Wi‑Fi (`Nearby.kt`: danh sách Wi‑Fi, quảng bá BLE), `HubService` (foreground connectedDevice), widget 4 ô, PiP, `deviceInfo` (số bộ giải mã phần cứng), đàm thoại hai chiều (`TalkSession.kt`: RTSP backchannel ONVIF, micro → G.711 → RTP qua TCP; app hỏi camera một lần, lưu `caps.talk`, nút chỉ hiện khi camera có loa).
- iOS (Swift, MobileVLCKit): chỉ ô video + chụp ảnh. Chưa build trong CI.
- JS: `src/native/camkit.ts`, `src/native/CamView.tsx`; không có module thì trả rỗng, app vẫn mở được.

## Quét camera (`app/add/scan.tsx`)

- Mạng nội bộ, chạy song song (`src/scan.ts`; phần thuần có test ở `src/lib/scan.ts`): ONVIF, Hikvision SADP (UDP 37020, báo cả máy chưa kích hoạt), Dahua DHDiscover (UDP 37810), XMeye (UDP 34569), SSDP/UPnP (chỉ đọc mô tả nằm trên chính máy trả lời, lọc bỏ TV/router), mDNS, dò cổng 554/8554/8000/37777/34567/8899/80 và đọc trang web để nhận hãng.
- Camera Hikvision chưa kích hoạt: app mở trang web của camera để đặt mật khẩu (giao thức kích hoạt SADP/ISAPI có mã hoá riêng, chưa tự làm).
- Camera chưa vào Wi‑Fi (`src/lib/nearby.ts`): so tên Wi‑Fi camera phát (EZVIZ_, Tapo_Cam_, GW_AP_…) và quảng bá BLE (Tuya FD50, Xiaomi FE95 khi tên nói là camera…), rồi mở app hãng trên Play. Không tự gửi mật khẩu Wi‑Fi cho camera: mỗi hãng một giao thức riêng, gắn tài khoản cloud.
- Quét mã QR trên nhãn (`app/add/qr.tsx`, phần thuần `src/lib/qr.ts`): như bước đầu của app chính hãng. Đọc hãng, serial, mã xác minh (Ezviz/Hik-Connect) hoặc mã an toàn SC (Imou/Dahua), JSON, rtsp://; rồi quét Wi‑Fi và so serial (đuôi DeviceSN của SADP, SerialNo của Dahua) để tìm đúng camera, điền sẵn mật khẩu qua `src/prefill.ts` (chỉ trong bộ nhớ, không qua tham số điều hướng). Trình quét là Google code scanner (`CodeScan.kt`, play-services-code-scanner): không xin quyền camera; máy không có Google Play thì nhập tay serial + mã. Mẫu mã QR mới đối chiếu với tài liệu và nhãn mẫu, cần thử thêm với nhãn thật.
- Dùng lại mật khẩu của camera cùng hãng đã thêm (`src/ui/ReusePassword.tsx`), một chạm, không hiện mật khẩu.
- Cổng ONVIF theo hãng (`onvifPort` trong `src/brands.ts`): Tapo 2020, Reolink 8000, Yoosee 5000; quét cổng có 2020.
- Camera chưa vào Wi‑Fi: mở thẳng app hãng nếu đã cài (`openApp`, cần `<queries>` trong manifest), chưa cài thì mở Google Play.
- HTTP thường (cleartext) phải bật ở bản release (`modules/cam-kit/app.plugin.js`): ONVIF, ảnh chụp, sự kiện và nhận hãng đều là http:// trong LAN.
- Quyền: "Thiết bị lân cận" + Bluetooth scan (`neverForLocation`); Android ≤ 12 cần vị trí (maxSdk 32). Chỉ hỏi khi bấm "Tìm camera chưa cài". Khai báo Data safety trên Play: không thu vị trí.

## Giao diện

Theo canvas "App xem camera đa hãng" (bản 27/12/2026): nền gần đen, thẻ xanh đêm cho trạng thái/quét, thẻ hổ phách cho Pro và camera chưa cài. Bảng màu `mn` trong `packages/ui/src/tokens.ts`; thẻ, ô, nhãn, chuyển chế độ an ninh ở `src/ui/kit.tsx`. Màn Trực tiếp có thẻ tình trạng nhà (`src/lib/status.ts`).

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
| 27/12/2026 | 0.1.0 | 27.572 KB (arm64, release) | +36 KB: quét sâu, tìm camera chưa vào Wi‑Fi, giao diện mới (PR #50) |
