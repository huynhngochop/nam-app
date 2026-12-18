/**
 * Ezviz Open Platform (HTTP API, không dùng SDK native để APK nhẹ).
 * Người dùng nhập AppKey/AppSecret của ứng dụng nhà phát triển Ezviz (miễn phí, như Home Assistant),
 * hoặc khoá thương mại của Mắt Nhà khi có. Xem trực tiếp bằng địa chỉ HLS (protocol=2).
 */
import { getToken, setToken } from '../../secure';
import type { CloudAccount } from '../../types';
import { CloudApiError, kindFromAlarm, postForm, type CloudDriver, type PtzDir } from './common';

const TOKEN_URL = 'https://open.ezvizlife.com/api/lapp/token/get';

type Resp<T> = { code: string; msg?: string; data?: T; page?: { total: number } };

async function token(a: CloudAccount, secret: string): Promise<{ token: string; domain: string }> {
  const cached = await getToken(a.id);
  if (cached && cached.exp - Date.now() > 3600_000)
    return { token: cached.token, domain: cached.extra ?? 'https://open.ezvizlife.com' };
  const r = await postForm<Resp<{ accessToken: string; expireTime: number; areaDomain?: string }>>(TOKEN_URL, {
    appKey: a.appKey,
    appSecret: secret,
  });
  if (r.code !== '200' || !r.data) throw new CloudApiError(r.msg || 'Sai AppKey hoặc AppSecret của Ezviz', r.code);
  const domain = r.data.areaDomain || 'https://open.ezvizlife.com';
  await setToken(a.id, { token: r.data.accessToken, exp: r.data.expireTime, extra: domain });
  return { token: r.data.accessToken, domain };
}

async function call<T>(
  a: CloudAccount,
  secret: string,
  path: string,
  form: Record<string, string | number | undefined>,
) {
  let t = await token(a, secret);
  let r = await postForm<Resp<T>>(`${t.domain}${path}`, { accessToken: t.token, ...form });
  if (r.code === '10002') {
    // Token hết hạn: xin lại một lần.
    await setToken(a.id, null);
    t = await token(a, secret);
    r = await postForm<Resp<T>>(`${t.domain}${path}`, { accessToken: t.token, ...form });
  }
  if (r.code !== '200') throw new CloudApiError(r.msg || `Ezviz trả mã ${r.code}`, r.code);
  return r.data as T;
}

const DIR: Record<PtzDir, number> = { up: 0, down: 1, left: 2, right: 3, zoomIn: 8, zoomOut: 9 };

export const ezviz: CloudDriver = {
  async list(a, secret) {
    const out = [];
    for (let page = 0; page < 10; page++) {
      const data = await call<
        { deviceSerial: string; channelNo: number; channelName?: string; status?: number; isEncrypt?: number }[]
      >(a, secret, '/api/lapp/camera/list', { pageStart: page, pageSize: 50 });
      for (const c of data ?? [])
        out.push({
          deviceId: c.deviceSerial,
          channel: c.channelNo || 1,
          name: c.channelName || c.deviceSerial,
          online: c.status === 1,
          encrypted: c.isEncrypt === 1,
          ptz: true,
        });
      if (!data || data.length < 50) break;
    }
    return out;
  },
  async live(a, secret, deviceId, channel, sub, code) {
    const data = await call<{ url: string }>(a, secret, '/api/lapp/v2/live/address/get', {
      deviceSerial: deviceId,
      channelNo: channel,
      protocol: 2,
      quality: sub ? 2 : 1,
      code,
      expireTime: 3600,
    });
    if (!data?.url) throw new CloudApiError('Ezviz không trả địa chỉ xem', 'NO_URL');
    return data.url;
  },
  async playback(a, secret, deviceId, channel, from, to, code) {
    const f = (ms: number) => {
      const d = new Date(ms);
      const p = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
    };
    // type 2 = xem lại từ thẻ nhớ của camera.
    const data = await call<{ url: string }>(a, secret, '/api/lapp/v2/live/address/get', {
      deviceSerial: deviceId,
      channelNo: channel,
      protocol: 2,
      type: 2,
      startTime: f(from),
      stopTime: f(to),
      code,
    });
    if (!data?.url) throw new CloudApiError('Ezviz không trả địa chỉ xem lại', 'NO_URL');
    return data.url;
  },
  async ptz(a, secret, deviceId, channel, dir) {
    await call(a, secret, '/api/lapp/device/ptz/start', {
      deviceSerial: deviceId,
      channelNo: channel,
      direction: DIR[dir],
      speed: 1,
    });
  },
  async ptzStop(a, secret, deviceId, channel) {
    await call(a, secret, '/api/lapp/device/ptz/stop', { deviceSerial: deviceId, channelNo: channel });
  },
  async alarms(a, secret, since) {
    const data = await call<
      {
        deviceSerial: string;
        channelNo: number;
        alarmTime: number;
        alarmType?: number | string;
        alarmName?: string;
        alarmPicUrl?: string;
      }[]
    >(a, secret, '/api/lapp/alarm/list', { startTime: since, endTime: Date.now(), pageSize: 50, status: 2 });
    return (data ?? []).map((x) => ({
      deviceId: x.deviceSerial,
      channel: x.channelNo || 1,
      at: x.alarmTime,
      kind: kindFromAlarm(x.alarmName ?? x.alarmType),
      picUrl: x.alarmPicUrl,
    }));
  },
};
