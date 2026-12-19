import React from 'react';
import { View } from 'react-native';
import { AppBar, Card, Screen, T } from '@nam/ui';
import { goBack } from '../src/hooks';
import { BottomAd } from '../src/ui/adSlots';

const PRIVACY = [
  'Video và ảnh đi thẳng giữa camera và điện thoại của bạn (hoặc qua máy chủ của chính hãng camera với tài khoản cloud). Mắt Nhà không lưu video của bạn.',
  'Mật khẩu camera và khoá tài khoản hãng nằm trong vùng bảo mật của điện thoại (Android Keystore).',
  'Chia sẻ gia đình được mã hoá đầu-cuối bằng mã chia sẻ; máy chủ chỉ giữ dữ liệu đã mã hoá.',
  'Tóm tắt bằng AI chỉ gửi thống kê sự kiện (giờ, loại, tên camera bạn đặt). AI lọc báo động giả chỉ chạy khi bạn bật: ảnh nhỏ của sự kiện đi qua máy chủ để gắn nhãn rồi bị bỏ, không lưu.',
  'Nhận diện khuôn mặt người quen là dữ liệu sinh trắc học nhạy cảm nên chưa có trong app.',
  'Bản miễn phí có quảng cáo của Google AdMob, nội dung phù hợp mọi lứa tuổi.',
];

const LICENSES = [
  'AndroidX Media3 (ExoPlayer) — Apache License 2.0',
  'React Native, Expo — MIT',
  'Feather Icons — MIT',
  'Be Vietnam Pro — SIL Open Font License 1.1',
  'Zustand, FlashList — MIT',
];

export default function About() {
  return (
    <View style={{ flex: 1 }}>
      <Screen scroll>
        <AppBar onBack={() => goBack('/(tabs)/settings')} title="Quyền riêng tư và giấy phép" />
        <Card>
          <T v="headline">Quyền riêng tư</T>
          {PRIVACY.map((p) => (
            <T key={p} v="caption">
              • {p}
            </T>
          ))}
        </Card>
        <Card>
          <T v="headline">Tên hãng</T>
          <T v="caption" muted>
            Hikvision, Dahua, Imou, Ezviz, TP-Link Tapo, KBVision, Reolink, Uniview, Yoosee, Tuya, Xiaomi là thương hiệu
            của chủ sở hữu tương ứng. Mắt Nhà không liên kết với các hãng này; tên chỉ dùng để bạn chọn đúng loại
            camera.
          </T>
        </Card>
        <Card>
          <T v="headline">Giấy phép mã nguồn mở</T>
          {LICENSES.map((l) => (
            <T key={l} v="caption" muted>
              {l}
            </T>
          ))}
        </Card>
      </Screen>
      <BottomAd />
    </View>
  );
}
