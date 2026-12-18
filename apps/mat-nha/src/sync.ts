/**
 * Chia sẻ địa điểm cho gia đình và sự kiện từ Hub, qua máy chủ chung nam-cloud.
 *
 * Mã hoá đầu-cuối: chủ nhà tạo MÃ CHIA SẺ (10 ký tự) và đưa cho người nhà (Zalo, nói miệng…).
 * - id tra cứu trên máy chủ = sha256(mã + ":id") — máy chủ không biết mã.
 * - khoá = sha256(mã + ":key"); cấu hình camera (kể cả mật khẩu) mã hoá bằng dòng khoá HMAC-SHA256 (CTR)
 *   và có thẻ xác thực HMAC. Máy chủ chỉ giữ dữ liệu đã mã hoá.
 * Không cấu hình máy chủ (hasCloud() = false) thì mọi hàm báo CloudOffError và app vẫn chạy một mình.
 */
import { CloudOffError, hasCloud, rpc } from '@nam/core';
import { normalizeCode, newShareCode, open, seal, shareIdOf } from './lib/seal';
import { getCloudSecret, getCredential, setCloudSecret, setCredential } from './secure';
import { useMN } from './store';
import type { Camera, CamEvent, Credential, Site } from './types';
export { newShareCode, normalizeCode, shareIdOf } from './lib/seal';

type Payload = { site: { name: string }; cameras: (Camera & { cred?: Credential | null })[]; owner: string; v: 1 };

/** Tạo (hoặc làm mới) gói chia sẻ cho một địa điểm; trả mã để đưa người nhà. */
export async function shareSite(site: Site, ownerName: string): Promise<string> {
  if (!hasCloud()) throw new CloudOffError();
  const code = (await getCloudSecret(`share_${site.id}`)) ?? newShareCode();
  const cams = useMN.getState().cameras.filter((c) => c.siteId === site.id && !c.cloud);
  const cameras = await Promise.all(cams.map(async (c) => ({ ...c, cred: await getCredential(c.id) })));
  const payload: Payload = { site: { name: site.name }, cameras, owner: ownerName, v: 1 };
  await rpc('nc_mn_share_put', { p_id: shareIdOf(code), p_data: seal(code, JSON.stringify(payload)) }, { auth: true });
  await setCloudSecret(`share_${site.id}`, code);
  useMN.setState((s) => ({ sites: s.sites.map((x) => (x.id === site.id ? { ...x, shared: true } : x)) }));
  return code;
}

export async function stopSharing(site: Site) {
  const code = await getCloudSecret(`share_${site.id}`);
  if (code && hasCloud())
    await rpc('nc_mn_share_delete', { p_id: shareIdOf(code) }, { auth: true }).catch(() => undefined);
  await setCloudSecret(`share_${site.id}`, null);
  useMN.setState((s) => ({ sites: s.sites.map((x) => (x.id === site.id ? { ...x, shared: false } : x)) }));
}

/** Người nhà nhập mã: tải, giải mã, thêm địa điểm và camera (kèm mật khẩu vào SecureStore). */
export async function joinShare(code: string): Promise<{ siteId: string; cameras: number }> {
  if (!hasCloud()) throw new CloudOffError();
  const row = await rpc<{ data: string } | null>('nc_mn_share_get', { p_id: shareIdOf(code) }, { auth: true });
  if (!row?.data) throw new Error('Không tìm thấy mã chia sẻ này');
  const p = JSON.parse(open(code, row.data)) as Payload;
  const st = useMN.getState();
  const siteId = st.addSite(p.site.name);
  useMN.setState((s) => ({
    sites: s.sites.map((x) => (x.id === siteId ? { ...x, shared: true, ownerName: p.owner } : x)),
  }));
  await setCloudSecret(`share_${siteId}`, normalizeCode(code));
  // Giữ nguyên id camera của chủ nhà để sự kiện từ Hub khớp đúng camera trên máy người nhà.
  const have = new Set(useMN.getState().cameras.map((c) => c.id));
  const fresh = p.cameras.filter((c) => !have.has(c.id));
  st.addCameras(fresh.map(({ cred: _c, order: _o, createdAt: _t, ...c }) => ({ ...c, siteId })));
  for (const c of fresh) await setCredential(c.id, c.cred ?? null);
  return { siteId, cameras: fresh.length };
}

/** Hub gửi sự kiện lên để cả nhà nhận (chỉ loại, giờ, id camera — không ảnh). */
export async function pushHubEvent(e: CamEvent, cam: Camera) {
  if (!hasCloud()) return;
  const code = await getCloudSecret(`share_${cam.siteId}`);
  if (!code) return;
  await rpc(
    'nc_mn_event_add',
    {
      p_site: shareIdOf(code),
      p_cam: cam.id,
      p_kind: e.kind,
      p_at: new Date(e.at).toISOString(),
      p_label: e.label ?? null,
    },
    { auth: true, timeoutMs: 8000 },
  );
}

export type RemoteEvent = { cam: string; kind: CamEvent['kind']; at: string; label?: string | null };

/** Máy người nhà lấy sự kiện do Hub gửi (từ thời điểm `since`). */
export async function pullSharedEvents(siteId: string, since: number): Promise<RemoteEvent[]> {
  if (!hasCloud()) return [];
  const code = await getCloudSecret(`share_${siteId}`);
  if (!code) return [];
  return (
    (await rpc<RemoteEvent[]>(
      'nc_mn_events',
      { p_site: shareIdOf(code), p_since: new Date(since).toISOString() },
      { auth: true },
    )) ?? []
  );
}
