import React from 'react';
import { AppBar, Card, Screen, T } from '@nam/ui';
import { goBack } from '../src/nav';

const SECTIONS: { title: string; body: string }[] = [
  {
    title: 'Ảnh xử lý trên máy',
    body: 'Tìm khuôn mặt, tách vùng tóc, đo dáng mặt, đo tông da và xem nhanh tóc 3D trên ảnh đều chạy trên điện thoại. Không cần mạng, không gửi ảnh đi.',
  },
  {
    title: 'Những gì được lưu',
    body: 'Ảnh chân dung gần nhất, kết quả phân tích và ảnh bạn bấm Lưu, nằm trong thư mục riêng của app. Gỡ app hoặc dùng Xoá toàn bộ ảnh là xoá hết. App không ghi vào thư viện ảnh của máy.',
  },
  {
    title: 'Camera',
    body: 'Khung hình camera chỉ dùng để tìm vùng tóc theo thời gian thực, không ghi hình, không ghi âm.',
  },
  {
    title: 'Ảnh như thật (AI, tuỳ chọn)',
    body: 'Chỉ khi bạn bấm Ảnh như thật và đã đồng ý, app mới gửi phần ảnh quanh khuôn mặt, kiểu và màu đã chọn cùng một mã ngẫu nhiên của lần cài app (để đếm lượt) tới máy chủ Tóc Hợp, rồi tới Google Gemini để vẽ lại tóc. Máy chủ không lưu ảnh. Bạn rút lại đồng ý trong Cài đặt.',
  },
  {
    title: 'Tải mẫu tóc 3D',
    body: 'Lần đầu mở một kiểu có mẫu 3D, app tải mẫu đó từ GitHub (nơi lưu mẫu của app). Chỉ tải xuống, không gửi ảnh hay thông tin của bạn đi. Mẫu đã tải dùng được khi không có mạng.',
  },
  {
    title: 'Nhận diện khuôn mặt',
    body: 'App dùng bộ nhận diện khuôn mặt của dịch vụ Google Play có sẵn trên máy. Lần đầu dùng, máy có thể cần mạng để tải bộ này.',
  },
  {
    title: 'Quảng cáo',
    body: 'Bản miễn phí có một banner quảng cáo của Google. Quảng cáo không nhận được ảnh của bạn.',
  },
];

export default function Privacy() {
  return (
    <Screen scroll>
      <AppBar onBack={goBack} backIcon="x" title="Quyền riêng tư" />
      {SECTIONS.map((s) => (
        <Card key={s.title}>
          <T v="headline">{s.title}</T>
          <T v="body">{s.body}</T>
        </Card>
      ))}
    </Screen>
  );
}
