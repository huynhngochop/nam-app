import { dropLocal } from '../photos';
import { useKhach } from './store';

const YEAR = 365 * 86400000;

/** Ảnh sổ làm đẹp tự xóa sau 12 tháng (giữ lại dòng ghi chép, bỏ ảnh) để máy khách không đầy. */
export function purgeOldPhotos(now = Date.now()) {
  const st = useKhach.getState();
  for (const j of st.journal) {
    if (now - j.at < YEAR || (!j.before && !j.after)) continue;
    dropLocal(j.before);
    dropLocal(j.after);
    st.patchJournal(j.id, { before: undefined, after: undefined });
  }
}
