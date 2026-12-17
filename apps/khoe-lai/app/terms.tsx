import React from 'react';
import { View } from 'react-native';
import { AppBar, Button, Card, Screen, T, radius, useTheme } from '@nam/ui';
import { goBack } from '../src/nav';
import { FOLK_BG, FOLK_LINE } from '../src/components';
import { TERMS_VERSION } from '../src/store';

/** [EMAIL LIÊN HỆ]: điền địa chỉ thật trước khi phát hành. */
const CONTACT = '[EMAIL LIÊN HỆ]';

const SECTIONS: { title: string; body: string; folk?: boolean }[] = [
  {
    title: '1. Mục đích của app',
    body: 'Khỏe Lại cung cấp bài tập, mẹo chăm sóc và thông tin về thuốc, bài thuốc để bạn tham khảo. Nội dung được sưu tầm từ các nguồn ghi rõ trong app và viết lại cho dễ hiểu.',
  },
  {
    title: '2. Không thay thế bác sĩ',
    body: 'Nội dung không phải lời khuyên y khoa, không dùng để chẩn đoán, kê đơn hay thay việc khám và điều trị. Hãy hỏi bác sĩ trước khi tập hoặc dùng thuốc, nhất là khi bạn đang mang thai, có bệnh mạn tính, vừa phẫu thuật hoặc đang dùng thuốc.',
  },
  {
    title: '3. Mẹo dân gian và bài thuốc',
    body: 'Nhiều mẹo dân gian và bài thuốc chưa được kiểm chứng đầy đủ, có thể chưa đúng với bệnh của bạn. Mỗi mục có nhãn mức bằng chứng. App không ghi liều thuốc.',
    folk: true,
  },
  {
    title: '4. Trách nhiệm khi áp dụng',
    body: 'Bạn tự quyết định việc áp dụng nội dung. Dừng ngay và đi khám khi thấy đau tăng, tê lan, yếu chân hay bí tiểu; khẩn cấp gọi 115. Khỏe Lại và người biên soạn không chịu trách nhiệm về thiệt hại phát sinh khi nội dung được dùng thay cho việc khám, chẩn đoán và điều trị của nhân viên y tế, trong phạm vi pháp luật cho phép.',
  },
  {
    title: '5. Nguồn và bản quyền',
    body: `Mỗi bài ghi nguồn. Nếu bạn là chủ sở hữu nội dung và muốn chỉnh sửa hoặc gỡ, gửi thư tới ${CONTACT}.`,
  },
  {
    title: '6. Quảng cáo',
    body: 'App miễn phí và có quảng cáo Google AdMob. Quảng cáo không phải lời khuyên hay sản phẩm do Khỏe Lại giới thiệu.',
  },
  {
    title: '7. Dữ liệu của bạn',
    body: 'Mức đau, buổi tập và tiến độ chỉ lưu trên máy của bạn. Bạn có thể xóa hết trong phần Cài đặt.',
  },
];

export default function Terms() {
  const { scheme } = useTheme();
  return (
    <Screen scroll footer={<Button title="Đã hiểu" onPress={() => goBack('/consent')} />}>
      <AppBar onBack={() => goBack('/consent')} title="Điều khoản sử dụng" large />
      <T v="caption" muted>
        Phiên bản {TERMS_VERSION}.0 · hiệu lực từ [NGÀY]
      </T>
      {SECTIONS.map((s) =>
        s.folk ? (
          <View
            key={s.title}
            style={{
              padding: 14,
              gap: 6,
              borderRadius: radius.md,
              borderWidth: 1,
              backgroundColor: FOLK_BG[scheme],
              borderColor: FOLK_LINE[scheme],
            }}
          >
            <T v="headline" accessibilityRole="header">
              {s.title}
            </T>
            <T v="body">{s.body}</T>
          </View>
        ) : (
          <Card key={s.title}>
            <T v="headline" accessibilityRole="header">
              {s.title}
            </T>
            <T v="body">{s.body}</T>
          </Card>
        ),
      )}
      <T v="caption" muted>
        Điều khoản có thể được cập nhật; khi thay đổi nội dung chính, app sẽ hỏi bạn đồng ý lại.
      </T>
    </Screen>
  );
}
