/**
 * Lớp nối giữa màn Mẫu và hệ template (phần C: `src/templates`, bộ sinh tổ hợp, chỉ mục tìm kiếm).
 * Màn hình chỉ gọi các hàm ở đây. Khi C có API, sửa file này để đọc từ `src/templates`; màn hình không đổi.
 * Hiện tại: vài mẫu minh hoạ để dựng giao diện lưới, bộ lọc và màn chi tiết.
 */
import type { AspectRatio as Aspect } from '../editor/model';

export type TemplateSummary = {
  id: string;
  name: string;
  aspect: Aspect;
  /** Số ô ảnh/video người dùng thay vào. */
  slots: number;
  durationMs: number;
  mood: string;
  tags: string[];
  /** Hai màu để vẽ ô xem trước tạm (ảnh xem trước thật do bộ máy dựng khi cuộn tới). */
  colors: [string, string];
  featured?: boolean;
};

export const MOODS = ['Vui tươi', 'Nhẹ nhàng', 'Sôi động', 'Hoài niệm', 'Sang trọng'];

const DEMO: TemplateSummary[] = [
  {
    id: 'demo-du-lich',
    name: 'Chuyến đi',
    aspect: '9:16',
    slots: 6,
    durationMs: 15000,
    mood: 'Sôi động',
    tags: ['du lịch', 'hè'],
    colors: ['#ff8a57', '#5b9be9'],
    featured: true,
  },
  {
    id: 'demo-sinh-nhat',
    name: 'Sinh nhật',
    aspect: '9:16',
    slots: 5,
    durationMs: 12000,
    mood: 'Vui tươi',
    tags: ['sinh nhật', 'tiệc'],
    colors: ['#ffd84d', '#ff4d6d'],
    featured: true,
  },
  {
    id: 'demo-tet',
    name: 'Đón Tết',
    aspect: '9:16',
    slots: 8,
    durationMs: 20000,
    mood: 'Vui tươi',
    tags: ['tết', 'gia đình'],
    colors: ['#d93f2b', '#ffd84d'],
    featured: true,
  },
  {
    id: 'demo-ky-niem',
    name: 'Ngày xưa',
    aspect: '4:5',
    slots: 4,
    durationMs: 14000,
    mood: 'Hoài niệm',
    tags: ['kỷ niệm', 'gia đình'],
    colors: ['#a8916b', '#f2e3c6'],
    featured: true,
  },
  {
    id: 'demo-mon-an',
    name: 'Món ngon',
    aspect: '1:1',
    slots: 3,
    durationMs: 9000,
    mood: 'Nhẹ nhàng',
    tags: ['ẩm thực', 'bán hàng'],
    colors: ['#7ad14d', '#f2b49b'],
  },
  {
    id: 'demo-san-pham',
    name: 'Giới thiệu sản phẩm',
    aspect: '9:16',
    slots: 4,
    durationMs: 10000,
    mood: 'Sang trọng',
    tags: ['bán hàng'],
    colors: ['#1a1530', '#a996ff'],
    featured: true,
  },
  {
    id: 'demo-cuoi',
    name: 'Ngày cưới',
    aspect: '16:9',
    slots: 10,
    durationMs: 30000,
    mood: 'Sang trọng',
    tags: ['cưới', 'gia đình'],
    colors: ['#f6e7d8', '#c9a46b'],
  },
  {
    id: 'demo-the-thao',
    name: 'Tập luyện',
    aspect: '9:16',
    slots: 6,
    durationMs: 12000,
    mood: 'Sôi động',
    tags: ['thể thao'],
    colors: ['#4dd8c0', '#111111'],
  },
  {
    id: 'demo-thu-cung',
    name: 'Thú cưng',
    aspect: '1:1',
    slots: 5,
    durationMs: 11000,
    mood: 'Vui tươi',
    tags: ['thú cưng'],
    colors: ['#f2b49b', '#5b9e6b'],
  },
  {
    id: 'demo-mua',
    name: 'Mưa chiều',
    aspect: '9:16',
    slots: 3,
    durationMs: 10000,
    mood: 'Nhẹ nhàng',
    tags: ['tâm trạng'],
    colors: ['#4b4f8f', '#9fd3e6'],
  },
  {
    id: 'demo-be',
    name: 'Bé lớn từng ngày',
    aspect: '4:5',
    slots: 8,
    durationMs: 18000,
    mood: 'Nhẹ nhàng',
    tags: ['gia đình', 'em bé'],
    colors: ['#ffd84d', '#9fd3e6'],
  },
  {
    id: 'demo-youtube',
    name: 'Mở đầu kênh',
    aspect: '16:9',
    slots: 2,
    durationMs: 6000,
    mood: 'Sôi động',
    tags: ['giới thiệu'],
    colors: ['#ff4d6d', '#1a1530'],
  },
];

/** Bỏ dấu tiếng Việt để tìm "tet" ra "Tết". */
export function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

const folded = new WeakMap<TemplateSummary, string>();
const keyOf = (t: TemplateSummary) => {
  let k = folded.get(t);
  if (!k) {
    k = fold(`${t.name} ${t.mood} ${t.tags.join(' ')}`);
    folded.set(t, k);
  }
  return k;
};

export type TemplateQuery = { text?: string; aspect?: Aspect | null; mood?: string | null };

export function searchTemplates(q: TemplateQuery): TemplateSummary[] {
  const words = fold(q.text ?? '')
    .split(/\s+/)
    .filter(Boolean);
  return DEMO.filter(
    (t) =>
      (!q.aspect || t.aspect === q.aspect) &&
      (!q.mood || t.mood === q.mood) &&
      words.every((w) => keyOf(t).includes(w)),
  );
}

export function featuredTemplates(): TemplateSummary[] {
  return DEMO.filter((t) => t.featured);
}

export function templateById(id: string): TemplateSummary | undefined {
  return DEMO.find((t) => t.id === id);
}

/** Tổng số mẫu có trong app (hiện ở màn Mẫu). */
export function templateCount(): number {
  return DEMO.length;
}

/**
 * Cách tạo dự án từ mẫu khi người dùng đã chọn ảnh/video. Bản tạm: chia đều thời lượng mẫu cho các ảnh và dùng
 * chuyển cảnh mờ dần. Khi phần C có `applyTemplate`, màn chi tiết mẫu gọi hàm đó thay cho hàm này.
 */
export function templateCreateOptions(tpl: TemplateSummary, count: number) {
  return {
    aspect: tpl.aspect,
    templateId: tpl.id,
    name: tpl.name,
    photoMs: Math.max(1000, Math.round(tpl.durationMs / Math.max(1, count) / 100) * 100),
    transition: 'fade' as const,
  };
}
