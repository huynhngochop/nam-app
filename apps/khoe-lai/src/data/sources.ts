import type { Source, SourceUse } from './types';

/**
 * Nguồn sưu tầm. Nguyên tắc (xem CLAUDE.md của app):
 * - viết lại các bước bằng lời của mình, tự vẽ hình; không chép nguyên văn, không lấy ảnh/video của người khác;
 * - NHS: giấy phép OGL + điều khoản riêng của NHS, ghi ngày lấy; Physiopedia: CC BY-SA, cấm thu thập hàng loạt → chỉ tham khảo, liên kết;
 * - video: chỉ nhúng hoặc mở bằng trình phát YouTube chính thức.
 */
export const SOURCES: Source[] = [
  {
    id: 'byt-phcn-2025',
    title: 'Hướng dẫn quy trình kỹ thuật về Phục hồi chức năng, Tập 1 (QĐ 3553/QĐ-BYT, 14/11/2025)',
    publisher: 'Bộ Y tế',
    url: 'https://luatvietnam.vn/y-te/quyet-dinh-3553-qd-byt-2025-huong-dan-quy-trinh-ky-thuat-phuc-hoi-chuc-nang-tap-1-418621-d1.html',
    license: 'Văn bản hành chính nhà nước',
    use: 'viet-lai',
    accessed: '2026-12-17',
  },
  {
    id: 'nhs-back-pain',
    title: 'Back pain',
    publisher: 'NHS',
    url: 'https://www.nhs.uk/conditions/back-pain/',
    license: 'Open Government Licence v3.0 + điều khoản NHS',
    use: 'chuyen-the',
    accessed: '2026-12-17',
  },
  {
    id: 'nhs-sciatica',
    title: 'Sciatica',
    publisher: 'NHS',
    url: 'https://www.nhs.uk/conditions/sciatica/',
    license: 'Open Government Licence v3.0 + điều khoản NHS',
    use: 'chuyen-the',
    accessed: '2026-12-17',
  },
  {
    id: 'nhs-neck-pain',
    title: 'Neck pain',
    publisher: 'NHS',
    url: 'https://www.nhs.uk/conditions/neck-pain/',
    license: 'Open Government Licence v3.0 + điều khoản NHS',
    use: 'chuyen-the',
    accessed: '2026-12-17',
  },
  {
    id: 'nhs-shoulder-pain',
    title: 'Shoulder pain',
    publisher: 'NHS',
    url: 'https://www.nhs.uk/conditions/shoulder-pain/',
    license: 'Open Government Licence v3.0 + điều khoản NHS',
    use: 'chuyen-the',
    accessed: '2026-12-17',
  },
  {
    id: 'nhs-knee-pain',
    title: 'Knee pain',
    publisher: 'NHS',
    url: 'https://www.nhs.uk/conditions/knee-pain/',
    license: 'Open Government Licence v3.0 + điều khoản NHS',
    use: 'chuyen-the',
    accessed: '2026-12-17',
  },
  {
    id: 'nhs-heel-pain',
    title: 'Heel pain',
    publisher: 'NHS',
    url: 'https://www.nhs.uk/conditions/heel-pain/',
    license: 'Open Government Licence v3.0 + điều khoản NHS',
    use: 'chuyen-the',
    accessed: '2026-12-17',
  },
  {
    id: 'nice-ng59',
    title: 'Low back pain and sciatica in over 16s: assessment and management (NG59)',
    publisher: 'NICE',
    url: 'https://www.nice.org.uk/guidance/ng59',
    license: 'Chỉ tham khảo, viết lại bằng lời của mình',
    use: 'tham-khao',
    accessed: '2026-12-17',
  },
  {
    id: 'physiopedia',
    title: 'Physiopedia (bài về bài tập trị liệu)',
    publisher: 'Physiopedia',
    url: 'https://www.physio-pedia.com',
    license: 'CC BY-SA · không sao chép hàng loạt',
    use: 'tham-khao',
    accessed: '2026-12-17',
  },
  {
    id: 'dan-gian',
    title: 'Kinh nghiệm dân gian, dưỡng sinh truyền miệng',
    publisher: 'Chưa có nguồn kiểm chứng',
    license: 'Không áp dụng',
    use: 'tham-khao',
    accessed: '2026-12-17',
  },
];

export const SOURCE_USE_LABEL: Record<SourceUse, string> = {
  'viet-lai': 'Nguồn chính · viết lại',
  'chuyen-the': 'Chuyển thể · có ghi ngày',
  'tham-khao': 'Chỉ tham khảo · liên kết',
  nhung: 'Video nhúng',
};

const byId = new Map(SOURCES.map((s) => [s.id, s]));
export const sourceById = (id: string) => byId.get(id);

/** Người duyệt chuyên môn. Để trống cho tới khi có bác sĩ / KTV PHCN duyệt; app hiện nhãn "Chờ chuyên gia duyệt". */
export const REVIEWER: { name: string; role: string; date: string } | null = null;
