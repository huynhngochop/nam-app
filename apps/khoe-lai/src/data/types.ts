/** Kiểu dữ liệu nội dung Khỏe Lại. Nội dung thuần (không React) để kiểm thử bằng Node. */

export type Region =
  'co' | 'lung-tren' | 'lung' | 'vai' | 'tay' | 'hong' | 'goi' | 'chan' | 'toan-than' | 'san-chau' | 'ham-mat';

/** Tư thế để vẽ hình minh họa (src/figures.tsx). */
export type Pose = 'nam-ngua' | 'nam-sap' | 'bo' | 'dung' | 'ngoi' | 'nam-nghieng' | 'tuong' | 'tay' | 'ban-chan';

/** Cách dùng nguồn: viết lại theo ý, chuyển thể có ghi ngày, chỉ tham khảo/liên kết, nhúng video. */
export type SourceUse = 'viet-lai' | 'chuyen-the' | 'tham-khao' | 'nhung';

export type Source = {
  id: string;
  title: string;
  publisher: string;
  url?: string;
  license: string;
  use: SourceUse;
  /** Ngày lấy nội dung (YYYY-MM-DD). */
  accessed: string;
};

export type Exercise = {
  id: string;
  name: string;
  region: Region;
  /** 1 nhẹ · 2 vừa · 3 khó hơn */
  level: 1 | 2 | 3;
  minutes: number;
  /** Số lần, số hiệp hoặc thời gian giữ, viết cho người đọc. */
  dose: string;
  /** Số lần đếm trong màn tập (0 = bài tính theo thời gian). */
  reps: number;
  pose: Pose;
  steps: string[];
  /** Lỗi hay gặp, cách làm đúng. */
  tips: string[];
  /** Khi nào dừng bài này. */
  stopIf: string;
  equipment?: string;
  /** Bài dưỡng sinh, mẹo dân gian: luôn hiện dấu DÂN GIAN và câu lưu ý. */
  folk?: boolean;
  sources: string[];
};

/** Mức an toàn của một bệnh. */
export type Tier = 'tu' | 'bs' | 'gs';

export type Stage = { name: string; weeks: string; exercises: string[] };

export type Condition = {
  id: string;
  name: string;
  group: string;
  tier: Tier;
  regions: Region[];
  /** Lộ trình viết riêng; không có thì dựng theo vùng (src/lib/program.ts). */
  program?: Stage[];
  intro?: string;
};

export type TipKind = 'self' | 'meds' | 'folk';
export type Evidence = 'good' | 'maybe' | 'weak' | 'no';

export type Tip = {
  id: string;
  kind: TipKind;
  level: Evidence;
  title: string;
  body: string;
  /** Vùng hoặc id bệnh áp dụng; '*' = mọi bệnh. */
  for: string[];
  sources: string[];
};
