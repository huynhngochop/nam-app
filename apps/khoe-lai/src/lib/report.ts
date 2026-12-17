/** Bản tóm tắt tiến độ dạng chữ để gửi bác sĩ qua Zalo, email… (bảng chia sẻ của máy, không thêm thư viện PDF). */
type S = {
  day: string;
  conditionId: string;
  stage: number;
  done: number;
  total: number;
  painBefore?: number;
  painAfter?: number;
};

export function buildReport(o: {
  conditionName: string;
  stageName: string;
  sessions: S[];
  painLogs: { day: string; level: number }[];
  skipped: string[];
  now?: Date;
}) {
  const fmt = (d: string) => d.split('-').reverse().join('/');
  const pains = o.painLogs.slice(-14);
  const days = [...new Set(o.sessions.map((s) => s.day))].sort().slice(-14);
  const both = o.sessions.filter((s) => s.painBefore !== undefined && s.painAfter !== undefined).slice(-10);
  const lines = [
    'TIẾN ĐỘ TẬP PHỤC HỒI (ghi từ app Khỏe Lại)',
    `Tình trạng đang tập: ${o.conditionName}`,
    `Giai đoạn hiện tại: ${o.stageName}`,
    `Số ngày có tập (14 ngày gần nhất): ${days.length}`,
    pains.length
      ? `Mức đau 0–10 theo ngày: ${pains.map((p) => `${fmt(p.day).slice(0, 5)}: ${p.level}`).join(', ')}`
      : 'Chưa ghi mức đau.',
    both.length
      ? `Đau trước → sau buổi tập (${both.length} buổi gần nhất): ${both.map((s) => `${s.painBefore}→${s.painAfter}`).join(', ')}`
      : '',
    o.skipped.length ? `Bài đã bỏ vì tê lan / đau tăng: ${o.skipped.join(', ')}` : '',
    '',
    'Người tập tự ghi trên điện thoại; app không chẩn đoán. Xin bác sĩ cho ý kiến về việc tiếp tục hay điều chỉnh bài tập.',
  ];
  return lines.filter((l, i) => l !== '' || i === lines.length - 2).join('\n');
}
