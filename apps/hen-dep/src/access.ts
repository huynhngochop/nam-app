/**
 * Phân quyền theo route. Ẩn tab chưa đủ: người dùng vẫn mở được màn khác bằng đường dẫn / deep link.
 * Một app, hai vai trò: khách chỉ thấy phần khách ("(khach)" và "k/…"), tiệm chỉ thấy phần tiệm.
 * Trả về đường dẫn cần chuyển tới, hoặc null nếu được phép.
 */
export type Role = 'owner' | 'staff';
export type Mode = 'khach' | 'tiem';

/** Màn chỉ dành cho chủ tiệm (segment đầu tiên sau khi bỏ group như "(tabs)"). */
export const OWNER_ONLY = new Set([
  'revenue',
  'shop',
  'settings',
  'billing',
  'services',
  'staff',
  'campaign',
  'campaign-ai',
  'link',
  'scan',
  'setup',
  'loyalty',
  'photos',
  'reviews',
]);

export const KHACH_HOME = '/(khach)/hen';

/** mode mặc định: đã đăng nhập tiệm thì là tiệm, chưa thì chưa chọn. */
export function redirectFor(
  segments: string[],
  role: Role | null,
  mode: Mode | null = role ? 'tiem' : null,
): string | null {
  const first = segments.find((s) => !s.startsWith('('));
  const isKhach = segments[0] === '(khach)' || first === 'k';
  // Link riêng tiệm gửi (hendep://k/link?…) mở được ở mọi vai trò: màn đó tự lưu tiệm và hỏi chuyển giao diện.
  if (first === 'k' && segments.includes('link')) return null;
  if (!mode) return !first || first === 'welcome' ? null : '/welcome';
  if (mode === 'khach') return isKhach || !first || first === 'welcome' ? null : KHACH_HOME;
  if (isKhach) return role ? '/(tabs)/calendar' : '/auth';
  if (!role) return first && first !== 'auth' && first !== 'welcome' ? '/auth' : null;
  if (role === 'staff' && first && OWNER_ONLY.has(first)) return '/(tabs)/calendar';
  return null;
}
