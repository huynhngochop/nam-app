/**
 * Tuya / Smart Life (camera không thương hiệu) qua Tuya OpenAPI: dự án cloud trên iot.tuya.com,
 * liên kết tài khoản app Smart Life, nhập Access ID/Secret và UID. Luồng xem: HLS do Tuya cấp (allocate).
 * Chữ ký: HMAC-SHA256 theo chuẩn mới của Tuya (client_id + access_token + t + nonce + stringToSign).
 */
import { tuyaSign, tuyaStringToSign } from '../../lib/sign';
import { getToken, setToken } from '../../secure';
import type { CloudAccount } from '../../types';
import { CloudApiError, type CloudDriver, type PtzDir } from './common';

export const TUYA_REGIONS: Record<string, string> = {
  us: 'https://openapi.tuyaus.com',
  eu: 'https://openapi.tuyaeu.com',
  in: 'https://openapi.tuyain.com',
  cn: 'https://openapi.tuyacn.com',
  sg: 'https://openapi-sg.iotbing.com',
};

type Resp<T> = { success: boolean; code?: number; msg?: string; result?: T };

async function req<T>(
  a: CloudAccount,
  secret: string,
  method: string,
  path: string,
  body?: unknown,
  accessToken = '',
): Promise<T> {
  const base = TUYA_REGIONS[a.region] ?? TUYA_REGIONS.us;
  const b = body === undefined ? '' : JSON.stringify(body);
  const t = String(Date.now());
  const nonce = '';
  const sign = tuyaSign(a.appKey, secret, t, nonce, tuyaStringToSign(method, path, b), accessToken);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        client_id: a.appKey,
        sign,
        t,
        sign_method: 'HMAC-SHA256',
        nonce,
        ...(accessToken ? { access_token: accessToken } : {}),
        'content-type': 'application/json',
      },
      body: b || undefined,
      signal: ctrl.signal,
    });
    const r = (await res.json()) as Resp<T>;
    if (!r.success) throw new CloudApiError(r.msg || 'Tuya từ chối yêu cầu', String(r.code ?? 'ERR'));
    return r.result as T;
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw new CloudApiError('Máy chủ Tuya không trả lời', 'TIMEOUT');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function token(a: CloudAccount, secret: string) {
  const cached = await getToken(a.id);
  if (cached && cached.exp - Date.now() > 300_000) return cached.token;
  const r = await req<{ access_token: string; expire_time: number }>(a, secret, 'GET', '/v1.0/token?grant_type=1');
  await setToken(a.id, { token: r.access_token, exp: Date.now() + r.expire_time * 1000 });
  return r.access_token;
}

async function call<T>(a: CloudAccount, secret: string, method: string, path: string, body?: unknown) {
  try {
    return await req<T>(a, secret, method, path, body, await token(a, secret));
  } catch (e) {
    if ((e as CloudApiError).code === '1010' || (e as CloudApiError).code === '1011') {
      await setToken(a.id, null);
      return req<T>(a, secret, method, path, body, await token(a, secret));
    }
    throw e;
  }
}

const PTZ: Record<PtzDir, string> = { up: '0', right: '2', down: '4', left: '6', zoomIn: '0', zoomOut: '0' };

export const tuya: CloudDriver = {
  async list(a, secret) {
    if (!a.uid) throw new CloudApiError('Thiếu UID tài khoản Smart Life đã liên kết', 'NO_UID');
    const r = await call<
      { id: string; name: string; online: boolean; category: string; model?: string; product_name?: string }[]
    >(a, secret, 'GET', `/v1.0/users/${encodeURIComponent(a.uid)}/devices`);
    return (r ?? [])
      .filter((d) => d.category === 'sp' || /cam|camera|ipc/i.test(`${d.product_name ?? ''} ${d.name}`))
      .map((d) => ({
        deviceId: d.id,
        channel: 1,
        name: d.name,
        online: d.online,
        model: d.model ?? d.product_name,
        ptz: true,
      }));
  },
  async live(a, secret, deviceId) {
    const r = await call<{ url: string }>(
      a,
      secret,
      'POST',
      `/v1.0/devices/${encodeURIComponent(deviceId)}/stream/actions/allocate`,
      {
        type: 'hls',
      },
    );
    if (!r?.url) throw new CloudApiError('Tuya không trả địa chỉ xem', 'NO_URL');
    return r.url;
  },
  async ptz(a, secret, deviceId, _ch, dir) {
    if (dir === 'zoomIn' || dir === 'zoomOut') return;
    await call(a, secret, 'POST', `/v1.0/devices/${encodeURIComponent(deviceId)}/commands`, {
      commands: [{ code: 'ptz_control', value: PTZ[dir] }],
    });
  },
  async ptzStop(a, secret, deviceId) {
    await call(a, secret, 'POST', `/v1.0/devices/${encodeURIComponent(deviceId)}/commands`, {
      commands: [{ code: 'ptz_stop', value: true }],
    });
  },
};
