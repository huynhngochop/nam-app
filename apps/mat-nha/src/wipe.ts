/**
 * "Xoá toàn bộ dữ liệu" trên máy này: danh sách camera, mật khẩu trong SecureStore, khoá cloud,
 * mã chia sẻ (và gói chia sẻ trên máy chủ của địa điểm mình chia sẻ), sự kiện, ảnh và video.
 * Gói Pro đã mua giữ nguyên.
 */
import { Directory, Paths } from 'expo-file-system';
import { useEvents } from './events';
import { setCloudSecret, setCredential, setToken } from './secure';
import { useMN } from './store';
import { stopSharing } from './sync';

export async function wipeAll() {
  const s = useMN.getState();
  // Địa điểm mình chia sẻ cho người nhà: xoá gói (có mật khẩu camera đã mã hoá) trên máy chủ.
  for (const site of s.sites) {
    if (site.shared && !site.ownerName) await stopSharing(site).catch(() => undefined);
    await setCloudSecret(`share_${site.id}`, null);
  }
  for (const c of s.cameras) await setCredential(c.id, null);
  for (const a of s.accounts) {
    await setCloudSecret(a.id, null);
    await setToken(a.id, null);
  }
  for (const name of ['snaps', 'latest', 'events', 'recordings']) {
    try {
      const d = new Directory(Paths.document, name);
      if (d.exists) d.delete();
    } catch {
      // bỏ qua
    }
  }
  useEvents.setState({ events: [], snaps: {} });
  s.wipe();
}
