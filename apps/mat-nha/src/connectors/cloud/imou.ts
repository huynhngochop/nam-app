/**
 * Imou Open Platform (HTTP API). Người dùng nhập App ID/App Secret của ứng dụng trên open.imou.com
 * (như tích hợp Imou của Home Assistant), thiết bị đã có trong tài khoản Imou Life cùng tài khoản đó.
 * Chữ ký: bản mới HMAC-SHA256 (khoá = sha256(appSecret)) + Base64; máy chủ cũ dùng MD5 — thử bản mới trước,
 * lỗi chữ ký thì thử MD5 một lần và nhớ lựa chọn.
 */
import { imouSign } from '../../lib/sign';
import { getToken, setToken } from '../../secure';
import type { CloudAccount } from '../../types';
import { CloudApiError, kindFromAlarm, postJson, type CloudDriver, type PtzDir } from './common';

export const IMOU_REGIONS: Record<string, string> = {
  sg: 'https://openapi-sg.easy4ip.com/openapi',
  eu: 'https://openapi-fk.easy4ip.com/openapi',
  us: 'https://openapi-or.easy4ip.com/openapi',
  cn: 'https://openapi.lechange.cn/openapi',
};

type Resp<T> = { result?: { code: string; msg?: string; data?: T } };

let signMode: 'hmac' | 'md5' = 'hmac';

function nonce() {
  const r = () =>
    Math.floor(Math.random() * 0x10000)
      .toString(16)
      .padStart(4, '0');
  return `${r()}${r()}-${r()}-4${r().slice(1)}-${r()}-${r()}${r()}${r()}`;
}

async function raw<T>(a: CloudAccount, secret: string, method: string, params: Record<string, unknown>): Promise<T> {
  const base = IMOU_REGIONS[a.region] ?? IMOU_REGIONS.sg;
  const send = (mode: 'hmac' | 'md5') => {
    const time = Math.floor(Date.now() / 1000);
    const n = nonce();
    return postJson<Resp<T>>(`${base}/${method}`, {
      system: { ver: '1.0', appId: a.appKey, time, nonce: n, sign: imouSign(time, n, secret, mode) },
      id: n,
      params,
    });
  };
  let r = await send(signMode);
  if (r.result?.code === 'SN1001' || r.result?.code === 'SN1004') {
    const other = signMode === 'hmac' ? 'md5' : 'hmac';
    const r2 = await send(other);
    if (r2.result?.code === '0') signMode = other;
    r = r2;
  }
  if (!r.result || r.result.code !== '0')
    throw new CloudApiError(r.result?.msg || 'Imou từ chối yêu cầu', r.result?.code ?? 'ERR');
  return r.result.data as T;
}

async function token(a: CloudAccount, secret: string): Promise<string> {
  const cached = await getToken(a.id);
  if (cached && cached.exp - Date.now() > 600_000) return cached.token;
  const d = await raw<{ accessToken: string; expireTime: number }>(a, secret, 'accessToken', {});
  await setToken(a.id, { token: d.accessToken, exp: Date.now() + (d.expireTime || 3600 * 24) * 1000 });
  return d.accessToken;
}

async function call<T>(a: CloudAccount, secret: string, method: string, params: Record<string, unknown>) {
  try {
    return await raw<T>(a, secret, method, { token: await token(a, secret), ...params });
  } catch (e) {
    if ((e as CloudApiError).code === 'TK1002' || (e as CloudApiError).code === 'TK1004') {
      await setToken(a.id, null);
      return raw<T>(a, secret, method, { token: await token(a, secret), ...params });
    }
    throw e;
  }
}

type Stream = { hls?: string; streamId?: number; coverUrl?: string };
const pickHls = (streams: Stream[] | undefined, sub: boolean) => {
  const list = (streams ?? []).filter((s) => s.hls && s.hls.startsWith('https'));
  const all = list.length ? list : (streams ?? []).filter((s) => s.hls);
  return (all.find((s) => s.streamId === (sub ? 1 : 0)) ?? all[0])?.hls;
};

const OP: Record<PtzDir, string> = { up: '0', down: '1', left: '2', right: '3', zoomIn: '8', zoomOut: '9' };

export const imou: CloudDriver = {
  async list(a, secret) {
    const d = await call<{
      deviceList?: {
        deviceId: string;
        status?: string;
        deviceModel?: string;
        channels?: { channelId: string; channelName?: string; channelOnline?: boolean; ability?: string }[];
      }[];
    }>(a, secret, 'deviceBaseList', { bindId: -1, limit: 128, type: 'bindAndShare', needApInfo: false });
    const out = [];
    for (const dev of d.deviceList ?? []) {
      const chs = dev.channels?.length ? dev.channels : [{ channelId: '0', channelName: dev.deviceId }];
      for (const ch of chs)
        out.push({
          deviceId: dev.deviceId,
          channel: Number(ch.channelId) || 0,
          name: ch.channelName || dev.deviceId,
          online: dev.status === 'online' || !!ch.channelOnline,
          model: dev.deviceModel,
          ptz: /PT/i.test(ch.ability ?? ''),
        });
    }
    return out;
  },
  async live(a, secret, deviceId, channel, sub) {
    const id = { deviceId, channelId: String(channel) };
    try {
      const d = await call<{ streams?: Stream[] }>(a, secret, 'bindDeviceLive', { ...id, streamId: sub ? 1 : 0 });
      const url = pickHls(d.streams, sub);
      if (url) return url;
    } catch (e) {
      // LV1001: đã có địa chỉ xem rồi → đọc lại bên dưới.
      if ((e as CloudApiError).code !== 'LV1001') throw e;
    }
    const d = await call<{ streams?: Stream[] }>(a, secret, 'getLiveStreamInfo', id);
    const url = pickHls(d.streams, sub);
    if (!url) throw new CloudApiError('Imou không trả địa chỉ xem', 'NO_URL');
    return url;
  },
  async ptz(a, secret, deviceId, channel, dir) {
    await call(a, secret, 'controlMovePTZ', {
      deviceId,
      channelId: String(channel),
      operation: OP[dir],
      duration: 500,
    });
  },
  async alarms(a, secret, since) {
    const devs = await imou.list(a, secret);
    const out = [];
    for (const d of devs.slice(0, 16)) {
      const r = await call<{
        alarms?: { time: number; type?: string | number; name?: string; picurlArray?: string[] }[];
      }>(a, secret, 'getAlarmMessage', {
        deviceId: d.deviceId,
        channelId: String(d.channel),
        beginTime: fmt(since),
        endTime: fmt(Date.now()),
        count: 20,
      }).catch(() => ({ alarms: [] }));
      for (const x of r.alarms ?? [])
        out.push({
          deviceId: d.deviceId,
          channel: d.channel,
          at: x.time > 1e12 ? x.time : x.time * 1000,
          kind: kindFromAlarm(x.name ?? x.type),
          picUrl: x.picurlArray?.[0],
        });
    }
    return out;
  },
};

function fmt(ms: number) {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
