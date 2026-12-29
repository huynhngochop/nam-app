/**
 * Điểm vào duy nhất của màn hình để làm việc với camera, bất kể hãng hay cách kết nối:
 * lấy URL phát, xoay, vị trí đặt sẵn, xem lại, chụp ảnh qua HTTP.
 */
import { Directory, File, Paths } from 'expo-file-system';
import { brandOf } from '../brands';
import { httpFetch, withCredentials } from '../lib/net';
import { getPresets, gotoPreset, ptzMove, ptzStop, setPreset, type Preset } from '../onvif/client';
import { viaHub } from '../remote';
import { getCloudSecret, getCredential } from '../secure';
import { useMN } from '../store';
import type { Camera, CloudAccount, CloudBrand, StreamQuality } from '../types';
import type { CloudDriver, PtzDir } from './cloud/common';
import { ezviz } from './cloud/ezviz';
import { imou } from './cloud/imou';
import { tuya } from './cloud/tuya';

export const DRIVERS: Record<CloudBrand, CloudDriver> = { ezviz, imou, tuya };

export class NeedSetupError extends Error {}

export function accountOf(cam: Camera): CloudAccount | undefined {
  return cam.cloud ? useMN.getState().accounts.find((a) => a.id === cam.cloud!.account) : undefined;
}

async function cloudCtx(cam: Camera) {
  const a = accountOf(cam);
  if (!a || !cam.cloud) throw new NeedSetupError('Tài khoản cloud của camera này đã bị xoá');
  const secret = await getCloudSecret(a.id);
  if (!secret) throw new NeedSetupError('Thiếu khoá bí mật của tài khoản cloud');
  return { a, secret, driver: DRIVERS[a.brand], ref: cam.cloud };
}

/** URL cloud có hạn dùng: giữ 20 phút để lưới không xin lại liên tục. */
const cloudUrlCache = new Map<string, { url: string; at: number }>();

/** URL đầy đủ để phát (đã ghép tài khoản cho RTSP). */
export async function streamUrl(cam: Camera, q: StreamQuality): Promise<string | null> {
  if (cam.connector === 'onvif' || cam.connector === 'rtsp') {
    const path = (q === 'sub' ? cam.streams.sub : undefined) ?? cam.streams.main;
    if (!path) return null;
    return viaHub(cam, withCredentials(path, await getCredential(cam.id)));
  }
  const key = `${cam.id}:${q}`;
  const hit = cloudUrlCache.get(key);
  if (hit && Date.now() - hit.at < 20 * 60_000) return hit.url;
  const { a, secret, driver, ref } = await cloudCtx(cam);
  const code = a.brand === 'ezviz' ? (await getCredential(cam.id))?.pass || undefined : undefined;
  const url = await driver.live(a, secret, ref.deviceId, ref.channel, q === 'sub', code);
  cloudUrlCache.set(key, { url, at: Date.now() });
  return url;
}

export function forgetStreamUrl(camId: string) {
  cloudUrlCache.delete(`${camId}:sub`);
  cloudUrlCache.delete(`${camId}:main`);
}

const VEL: Record<PtzDir, [number, number, number]> = {
  up: [0, 0.6, 0],
  down: [0, -0.6, 0],
  left: [-0.6, 0, 0],
  right: [0.6, 0, 0],
  zoomIn: [0, 0, 0.5],
  zoomOut: [0, 0, -0.5],
};

export async function ptzStart(cam: Camera, dir: PtzDir) {
  if (cam.connector === 'onvif' && cam.onvif?.ptz && cam.onvif.profileMain) {
    const cred = (await getCredential(cam.id)) ?? { user: '', pass: '' };
    const [x, y, z] = VEL[dir];
    await ptzMove(cam.onvif.ptz, cred, cam.onvif.profileMain, x, y, z);
    return;
  }
  if (cam.cloud) {
    const { a, secret, driver, ref } = await cloudCtx(cam);
    await driver.ptz?.(a, secret, ref.deviceId, ref.channel, dir);
  }
}

export async function ptzEnd(cam: Camera) {
  if (cam.connector === 'onvif' && cam.onvif?.ptz && cam.onvif.profileMain) {
    const cred = (await getCredential(cam.id)) ?? { user: '', pass: '' };
    await ptzStop(cam.onvif.ptz, cred, cam.onvif.profileMain);
    return;
  }
  if (cam.cloud) {
    const { a, secret, driver, ref } = await cloudCtx(cam);
    await driver.ptzStop?.(a, secret, ref.deviceId, ref.channel);
  }
}

export async function listPresets(cam: Camera): Promise<Preset[]> {
  if (cam.connector !== 'onvif' || !cam.onvif?.ptz || !cam.onvif.profileMain) return [];
  const cred = (await getCredential(cam.id)) ?? { user: '', pass: '' };
  return getPresets(cam.onvif.ptz, cred, cam.onvif.profileMain);
}
export async function goPreset(cam: Camera, token: string) {
  if (cam.connector !== 'onvif' || !cam.onvif?.ptz || !cam.onvif.profileMain) return;
  const cred = (await getCredential(cam.id)) ?? { user: '', pass: '' };
  await gotoPreset(cam.onvif.ptz, cred, cam.onvif.profileMain, token);
}
export async function savePreset(cam: Camera, name: string) {
  if (cam.connector !== 'onvif' || !cam.onvif?.ptz || !cam.onvif.profileMain) return;
  const cred = (await getCredential(cam.id)) ?? { user: '', pass: '' };
  await setPreset(cam.onvif.ptz, cred, cam.onvif.profileMain, name);
}

/** URL xem lại theo khoảng thời gian (thẻ nhớ / đầu ghi), null nếu camera không hỗ trợ. */
export async function playbackUrl(cam: Camera, from: Date, to: Date): Promise<string | null> {
  if (cam.cloud) {
    const { a, secret, driver, ref } = await cloudCtx(cam);
    if (!driver.playback) return null;
    const code = a.brand === 'ezviz' ? (await getCredential(cam.id))?.pass || undefined : undefined;
    return driver.playback(a, secret, ref.deviceId, ref.channel, from.getTime(), to.getTime(), code);
  }
  const b = brandOf(cam.brand);
  if (!b.playback || !cam.host || cam.connector === 'ezviz' || cam.connector === 'imou' || cam.connector === 'tuya')
    return null;
  const port = cam.rtspPort ?? b.rtspPort;
  const base = `rtsp://${cam.host}${port !== 554 ? `:${port}` : ''}`;
  return withCredentials(`${base}${b.playback(cam.channel, from, to)}`, await getCredential(cam.id));
}

function dirOf(name: 'snaps' | 'latest' | 'events') {
  const d = new Directory(Paths.document, name);
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}
/** Ảnh người dùng chụp (Thư viện › Ảnh chụp). */
const snapDir = () => dirOf('snaps');

/**
 * Chụp ảnh qua HTTP (không mở luồng video) — dùng cho Hub, widget, ảnh sự kiện.
 * kind 'latest': ảnh mới nhất của camera (Hub chụp 5 phút/lần), mỗi camera chỉ giữ một tệp.
 * kind 'event': ảnh kèm sự kiện, giữ theo sự kiện (KEEP_DAYS) rồi pruneMedia xoá.
 * Không ghi vào thư mục ảnh của người dùng, để Thư viện không đầy ảnh tự chụp.
 */
export async function httpSnapshot(cam: Camera, kind: 'latest' | 'event' = 'event'): Promise<string | null> {
  const url = cam.onvif?.snapshotUri;
  if (!url) return null;
  const res = await httpFetch(url, { timeoutMs: 6000 }, await getCredential(cam.id));
  if (!res.ok) return null;
  const type = res.headers.get('content-type') ?? '';
  if (type && !/image/i.test(type)) return null;
  const buf = new Uint8Array(await res.arrayBuffer());
  if (buf.length < 200) return null;
  const dir = dirOf(kind === 'latest' ? 'latest' : 'events');
  const name = `${cam.id}-${Date.now()}.jpg`;
  const f = new File(dir, name);
  f.write(buf);
  // Tên tệp đổi mỗi lần để ô lưới không giữ ảnh cũ trong bộ nhớ đệm; ảnh trước của camera thì xoá.
  if (kind === 'latest') {
    for (const old of dir.list()) {
      if (old instanceof File && old.name.startsWith(`${cam.id}-`) && old.name !== name) {
        try {
          old.delete();
        } catch {
          // bỏ qua
        }
      }
    }
  }
  return f.uri;
}

/** Thời điểm chụp trong tên tệp `<id>-<ms>.jpg`, NaN nếu không có. */
export function shotTime(name: string): number {
  return Number(/-(\d{12,})\.jpg$/i.exec(name)?.[1]);
}

/** Xoá ảnh sự kiện cũ hơn số ngày giữ sự kiện. Gọi một lần khi mở app. */
export function pruneMedia(keepDays: number, now = Date.now()) {
  try {
    const dir = new Directory(Paths.document, 'events');
    if (!dir.exists) return 0;
    const cutoff = now - keepDays * 86_400_000;
    let n = 0;
    for (const f of dir.list()) {
      if (!(f instanceof File)) continue;
      const ts = shotTime(f.name);
      if (Number.isFinite(ts) && ts < cutoff) {
        f.delete();
        n++;
      }
    }
    return n;
  } catch {
    return 0;
  }
}

/** Lưu ảnh chụp từ ô video (file trong cache) vào thư mục ảnh của app. */
export function keepSnapshot(uri: string, camId: string): string {
  try {
    const src = new File(uri);
    const dst = new File(snapDir(), `${camId}-${Date.now()}.jpg`);
    src.move(dst);
    return dst.uri;
  } catch {
    return uri;
  }
}

/** Ảnh chụp từ cloud của hãng (ảnh cảnh báo) tải về máy. */
export async function downloadImage(url: string, name: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const f = new File(dirOf('events'), name);
    f.write(new Uint8Array(await res.arrayBuffer()));
    return f.uri;
  } catch {
    return null;
  }
}
