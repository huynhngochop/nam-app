/**
 * Chính sách quyền riêng tư của app. Một nguồn cho cả màn "Chính sách quyền riêng tư" trong app và file
 * legal/privacy-policy.md (bản để đăng lên web, dán link vào Google Play). Sửa ở đây rồi chạy
 * `npx tsx apps/edit-video/tools/write-legal.ts`; kiểm thử báo lỗi nếu hai bản lệch nhau.
 *
 * Các chỗ trong ngoặc vuông là của chủ app điền trước khi phát hành (tên nhà phát triển, email liên hệ).
 * Đây là bản nháp dựa trên cách app đang chạy, không phải tư vấn pháp lý.
 */
export const PRIVACY_TITLE = 'Chính sách quyền riêng tư';
export const PRIVACY_UPDATED = '18/12/2026';
export const PUBLISHER = '[Tên nhà phát triển]';
export const CONTACT = '[Email liên hệ]';

export type LegalSection = { title: string; body: string[] };

export const PRIVACY_SECTIONS: LegalSection[] = [
  {
    title: 'Tóm tắt',
    body: [
      `App "Dựng Video" (sau đây gọi là "app") do ${PUBLISHER} phát triển. App chỉnh sửa video ngay trên điện thoại, không cần tài khoản.`,
      'Ảnh, video và nhạc bạn chọn chỉ được xử lý trên máy của bạn. App không tải chúng lên máy chủ nào.',
      'App hiện quảng cáo của Google AdMob để được miễn phí. Google có thể thu thập một số dữ liệu thiết bị để hiện và đo quảng cáo, như mô tả ở mục Quảng cáo.',
    ],
  },
  {
    title: 'Dữ liệu app xử lý trên máy',
    body: [
      'Ảnh, video và file nhạc bạn chọn qua trình chọn của hệ thống: app chép vào bộ nhớ riêng của app để dựng video. Chúng không rời khỏi máy, trừ khi bạn tự chia sẻ video đã xuất.',
      'Giọng bạn thu để lồng tiếng: lưu thành file âm thanh trong bộ nhớ riêng của app, chỉ dùng để dựng video và không gửi đi đâu.',
      'Dự án (cách bạn cắt, ghép, chữ, hiệu ứng) và cài đặt: lưu trong bộ nhớ riêng của app.',
      'Video đã xuất: lưu vào thư viện ảnh của máy (thư mục Movies) khi xuất xong.',
      'App không thu thập tên, email, số điện thoại, danh bạ, vị trí chính xác hay tin nhắn của bạn và không có tài khoản người dùng.',
    ],
  },
  {
    title: 'Quyền trên Android',
    body: [
      'App không xin quyền đọc toàn bộ thư viện ảnh. Bạn chọn từng ảnh, video bằng trình chọn ảnh của hệ thống, app chỉ thấy những file bạn chọn.',
      'Android 9 trở xuống: app xin quyền ghi bộ nhớ chỉ để lưu video đã xuất vào thư viện ảnh.',
      'Internet: chỉ dùng để tải quảng cáo. Mọi tính năng chỉnh sửa chạy được khi không có mạng.',
      'Micro: app chỉ xin quyền micro khi bạn bấm Thu trong mục Thu giọng lồng tiếng, và chỉ dùng micro trong lúc thu. Bạn có thể từ chối; mọi tính năng khác vẫn dùng được.',
      'App không dùng camera.',
    ],
  },
  {
    title: 'Quảng cáo',
    body: [
      'App dùng Google AdMob (Google LLC). Để hiện quảng cáo, đo hiệu quả và chống gian lận, AdMob có thể thu thập: mã quảng cáo của thiết bị (Advertising ID), địa chỉ IP và vị trí gần đúng suy ra từ IP, thông tin máy và hệ điều hành, lượt xem và lượt bấm quảng cáo, dữ liệu chẩn đoán lỗi.',
      'Ở Khu vực kinh tế châu Âu, Vương quốc Anh, Thụy Sĩ và những nơi luật yêu cầu, app hỏi ý bạn trước khi dùng dữ liệu cho quảng cáo cá nhân hoá. Bạn đổi lựa chọn bất cứ lúc nào trong Cài đặt > Tuỳ chọn quyền riêng tư.',
      'Ở mọi nơi, bạn có thể đặt lại hoặc xoá mã quảng cáo trong Cài đặt của Android (Quyền riêng tư > Quảng cáo).',
      'Quảng cáo được giới hạn ở mức nội dung phù hợp cho mọi lứa tuổi. Cách Google dùng dữ liệu: https://policies.google.com/technologies/partner-sites',
    ],
  },
  {
    title: 'Chia sẻ dữ liệu',
    body: [
      'App không bán dữ liệu của bạn. Ngoài Google AdMob như trên, app không gửi dữ liệu cho bên thứ ba nào.',
      'Khi bạn bấm Chia sẻ, video đi tới app bạn chọn (Zalo, Facebook, TikTok…) theo chính sách của app đó.',
    ],
  },
  {
    title: 'Lưu giữ và xoá dữ liệu',
    body: [
      'Dữ liệu trong app nằm trên máy của bạn cho tới khi bạn xoá dự án trong app hoặc gỡ app. Gỡ app sẽ xoá dự án và file tạm; video đã lưu vào thư viện ảnh vẫn còn.',
      'App không giữ bản sao nào trên máy chủ nên không có dữ liệu nào khác để xoá. Dữ liệu quảng cáo do Google lưu theo chính sách của Google.',
    ],
  },
  {
    title: 'Trẻ em',
    body: [
      'App không dành cho trẻ em dưới 13 tuổi và không cố ý thu thập dữ liệu của trẻ em. Nếu bạn biết trẻ em đã dùng app và lo ngại về dữ liệu, hãy liên hệ để được hỗ trợ.',
    ],
  },
  {
    title: 'Bảo mật',
    body: [
      'Dữ liệu dự án nằm trong vùng lưu trữ riêng của app, các app khác không đọc được. Kết nối tải quảng cáo dùng mã hoá HTTPS.',
    ],
  },
  {
    title: 'Thay đổi chính sách',
    body: [
      'Khi app thay đổi cách xử lý dữ liệu, chính sách này sẽ được cập nhật và ghi ngày ở đầu trang. Thay đổi lớn sẽ được báo trong app.',
    ],
  },
  {
    title: 'Liên hệ',
    body: [`Câu hỏi về quyền riêng tư: ${CONTACT}.`],
  },
];

/** Bản Markdown để đăng lên web (legal/privacy-policy.md). */
export function privacyMarkdown(): string {
  const parts = [`# ${PRIVACY_TITLE}`, '', `Cập nhật: ${PRIVACY_UPDATED}`, ''];
  for (const s of PRIVACY_SECTIONS) {
    parts.push(`## ${s.title}`, '');
    for (const p of s.body) parts.push(p, '');
  }
  return parts.join('\n');
}
