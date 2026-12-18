/**
 * Connector tầng 1: ONVIF (hỏi thẳng camera đường dẫn luồng, PTZ, sự kiện) và RTSP thủ công (đường dẫn theo hãng).
 */
import { brandOf, capsFor, guessBrand } from '../brands';
import { replaceHost, rtspUrl, stripCredentials, hostOf } from '../lib/net';
import {
  getDeviceInfo,
  getProfiles,
  getServices,
  getSnapshotUri,
  getStreamUri,
  groupBySource,
  pickProfiles,
} from '../onvif/client';
import type { BrandId, Camera, Credential } from '../types';

export type CameraDraft = Omit<Camera, 'order' | 'createdAt' | 'id' | 'siteId'>;

export function deviceUrl(host: string, port?: number) {
  const h = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
  return `http://${h}${port && port !== 80 ? `:${port}` : ''}/onvif/device_service`;
}

/** Camera trả host khác (IP nội bộ khác mạng, 0.0.0.0, tên máy): luôn dùng IP người dùng đã nhập/quét. */
function fixHost(url: string | undefined, host: string): string | undefined {
  if (!url) return url;
  const h = hostOf(url);
  return h && h !== host ? replaceHost(url, host) : url;
}

/**
 * Hỏi camera/đầu ghi qua ONVIF, trả một bản nháp cho mỗi kênh (đầu ghi NVR nhiều kênh → nhiều camera).
 * Ném OnvifError('AUTH') khi sai mật khẩu để màn hình hỏi lại.
 */
export async function probeOnvif(
  xaddr: string,
  cred: Credential,
  hint?: { name?: string; brand?: BrandId },
): Promise<CameraDraft[]> {
  const host = hostOf(xaddr) ?? '';
  const info = await getDeviceInfo(xaddr, cred).catch((e) => {
    if ((e as { code?: string })?.code === 'AUTH') throw e;
    return {} as Awaited<ReturnType<typeof getDeviceInfo>>;
  });
  const svc = await getServices(xaddr, cred);
  const media = fixHost(svc.media, host) ?? xaddr.replace(/device_service$/, 'media_service');
  const ptz = fixHost(svc.ptz, host);
  const events = fixHost(svc.events, host);
  const profiles = await getProfiles(media, cred);
  if (!profiles.length) throw new Error('Camera không có luồng video nào');
  const brand =
    hint?.brand && hint.brand !== 'generic' ? hint.brand : guessBrand(info.manufacturer, info.model, hint?.name);
  const groups = groupBySource(profiles);
  const multi = groups.length > 1;
  const out: CameraDraft[] = [];
  for (let i = 0; i < groups.length; i++) {
    const { main, sub } = pickProfiles(groups[i]);
    if (!main) continue;
    const mainUri = fixHost(await getStreamUri(media, cred, main.token), host);
    const subUri =
      sub && sub.token !== main.token
        ? fixHost(await getStreamUri(media, cred, sub.token).catch(() => undefined), host)
        : undefined;
    const snapshotUri = fixHost(await getSnapshotUri(media, cred, (sub ?? main).token), host);
    const baseName = hint?.name || info.model || brandOf(brand).name;
    out.push({
      name: multi ? `${baseName} · Kênh ${i + 1}` : baseName,
      brand,
      connector: 'onvif',
      host,
      channel: i + 1,
      streams: { main: mainUri && stripCredentials(mainUri), sub: subUri && stripCredentials(subUri) },
      onvif: { xaddr, media, ptz, events, profileMain: main.token, profileSub: sub?.token, snapshotUri },
      caps: capsFor(brand, 'onvif', {
        ptz: !!ptz && main.ptz,
        presets: !!ptz && main.ptz,
        events: events ? 'onvif' : 'none',
        snapshot: !!snapshotUri,
      }),
      model: info.model,
      firmware: info.firmware,
    });
  }
  return out;
}

/** Bản nháp RTSP theo đường dẫn mặc định của hãng (khi camera không có ONVIF). */
export function rtspDraft(opts: {
  brand: BrandId;
  host: string;
  port?: number;
  channel?: number;
  channels?: number;
  name?: string;
}): CameraDraft[] {
  const b = brandOf(opts.brand);
  if (!b.live) return [];
  const n = Math.max(1, Math.min(64, opts.channels ?? 1));
  const first = opts.channel ?? 1;
  const out: CameraDraft[] = [];
  for (let k = 0; k < n; k++) {
    const ch = first + k;
    out.push({
      name: n > 1 ? `${opts.name || b.name} · Kênh ${ch}` : opts.name || b.name,
      brand: opts.brand,
      connector: 'rtsp',
      host: opts.host,
      rtspPort: opts.port ?? b.rtspPort,
      channel: ch,
      streams: {
        main: rtspUrl(opts.host, opts.port ?? b.rtspPort, b.live(ch, false)),
        sub: rtspUrl(opts.host, opts.port ?? b.rtspPort, b.live(ch, true)),
      },
      caps: capsFor(opts.brand, 'rtsp'),
    });
  }
  return out;
}

/** Bản nháp từ URL người dùng dán vào (rtsp://… hoặc http(s)://….m3u8). */
export function urlDraft(url: string, name: string, brand: BrandId = 'generic'): CameraDraft {
  const clean = stripCredentials(url.trim());
  return {
    name: name || 'Camera',
    brand,
    connector: 'rtsp',
    host: hostOf(clean),
    channel: 1,
    streams: { main: clean, sub: undefined },
    caps: capsFor(brand, 'rtsp'),
  };
}
