import React from 'react';
import { View } from 'react-native';
import { AppBar, Button, Card, Icon, Row, Screen, T, useTheme } from '@nam/ui';
import { useHair } from '../src/store';
import { goBack } from '../src/nav';

const POINTS: { icon: 'crop' | 'send' | 'clock' | 'toggle-left'; text: string }[] = [
  { icon: 'crop', text: 'Chỉ gửi phần ảnh quanh khuôn mặt (1024 điểm ảnh), không gửi ảnh gốc hay thông tin máy.' },
  { icon: 'send', text: 'Ảnh đi qua máy chủ của Tóc Hợp tới dịch vụ tạo ảnh AI, có thể đặt ở nước ngoài.' },
  { icon: 'clock', text: 'Máy chủ chỉ giữ ảnh trong lúc tạo, xong thì xoá; ảnh kết quả chỉ lưu trên máy bạn.' },
  { icon: 'toggle-left', text: 'Bạn rút lại đồng ý bất cứ lúc nào trong Cài đặt.' },
];

/** Hỏi đồng ý trước lần gửi ảnh đầu tiên cho chế độ Ảnh AI. Không đặt quảng cáo ở màn này. */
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
      <AppBar onBack={goBack} backIcon="x" title="Ảnh AI" />
      <T v="display" accessibilityRole="header">
        Gửi ảnh để tạo ảnh như thật?
      </T>
      <T v="body" muted>
        Thử tóc thường chạy hoàn toàn trên máy. Ảnh AI cho kết quả giống thật hơn nhưng cần gửi ảnh lên mạng.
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
