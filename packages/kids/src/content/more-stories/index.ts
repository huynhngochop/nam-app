/**
 * Kho truyện mở rộng (gói Pro), chia theo giá trị sống, mỗi tệp khoảng 40 truyện. Toàn bộ nằm sẵn trong APK:
 * lên Pro không cần tải thêm. Truyện gốc (24 truyện, có 3 truyện miễn phí mỗi giá trị) ở ../stories.ts.
 * Tệp này dựng tự động từ danh sách tệp trong thư mục.
 */
import share1 from './share-1';
import share2 from './share-2';
import share3 from './share-3';
import share4 from './share-4';

export const MORE_STORIES: string[] = [share1, share2, share3, share4];
