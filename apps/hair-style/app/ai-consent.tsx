import React from 'react';
import { View } from 'react-native';
import { AppBar, Button, Card, Icon, Row, Screen, T, useTheme } from '@nam/ui';
import { useHair } from '../src/store';
import { goBack } from '../src/nav';

const POINTS: { icon: 'crop' | 'send' | 'clock' | 'hash' | 'toggle-left'; text: string }[] = [
  {
    icon: 'crop',
    text: 'Chỉ gửi phần ảnh quanh khuôn mặt (tối đa 1024 điểm ảnh) cùng kiểu và màu bạn chọn, không gửi ảnh gốc.',
  },
  {
    icon: 'send',
    text: 'Ảnh đi qua máy chủ của Tóc Hợp (Singapore) tới dịch vụ tạo ảnh Google Gemini, có thể xử lý ở nước ngoài.',
  },
  { icon: 'clock', text: 'Máy chủ không lưu ảnh: tạo xong là bỏ. Ảnh kết quả chỉ lưu trên máy bạn.' },
  {
    icon: 'hash',
    text: 'Kèm một mã ngẫu nhiên của lần cài app để đếm lượt mỗi ngày, không phải mã máy hay tài khoản.',
  },
  { icon: 'toggle-left', text: 'Bạn rút lại đồng ý bất cứ lúc nào trong Cài đặt.' },
];

/** Hỏi đồng ý trước lần gửi ảnh đầu tiên cho chế độ Ảnh như thật. Không đặt quảng cáo ở màn này. */
export default function AiConsent() {
  const { c } = useTheme();
  const setAiConsent = useHair((s) => s.setAiConsent);
  return (
    <Screen
      scroll
      footer={
        <View style={{ gap: 8 }}>
          <Button
            title="Đồng ý gửi ảnh"
            full
            onPress={() => {
              setAiConsent(true);
              goBack();
            }}
          />
          <Button title="Không, chỉ thử trên máy" variant="text" full onPress={() => goBack()} />
        </View>
      }
    >
      <AppBar onBack={goBack} backIcon="x" title="Ảnh như thật" />
      <T v="display" accessibilityRole="header">
        Gửi ảnh để tạo ảnh như thật?
      </T>
      <T v="body" muted>
        Xem nhanh chạy hoàn toàn trên máy nhưng chỉ ghép tóc 3D lên ảnh. Ảnh như thật dùng AI vẽ lại phần tóc cho giống
        ảnh chụp, cần mạng và gửi ảnh lên máy chủ.
      </T>
      <Card>
        {POINTS.map((p) => (
          <Row key={p.icon} gap={12} style={{ alignItems: 'flex-start' }}>
            <Icon name={p.icon} size={20} color={c.a} />
            <T v="body" style={{ flex: 1 }}>
              {p.text}
            </T>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}
