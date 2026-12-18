/** Phần chung của connector cloud (Ezviz, Imou, Tuya). */
import type { CloudAccount, EventKind } from '../../types';

export type CloudDevice = {
  deviceId: string;
  channel: number;
  name: string;
  online: boolean;
  model?: string;
  ptz?: boolean;
  /** Camera bật mã hoá hình (Ezviz): cần mã xác minh để xem. */
  encrypted?: boolean;
};

export type CloudAlarm = { deviceId: string; channel: number; at: number; kind: EventKind; picUrl?: string };

/** Hướng xoay chung: up, down, left, right, zoomIn, zoomOut. */
export type PtzDir = 'up' | 'down' | 'left' | 'right' | 'zoomIn' | 'zoomOut';

export type CloudDriver = {
  /** Lấy danh sách camera của tài khoản. */
  list(a: CloudAccount, secret: string): Promise<CloudDevice[]>;
  /** URL HLS (https) có hạn dùng để phát; sub = luồng nhỏ cho lưới. */
  live(
    a: CloudAccount,
    secret: string,
    deviceId: string,
    channel: number,
    sub: boolean,
    code?: string,
  ): Promise<string>;
  /** URL xem lại (thẻ nhớ của camera) theo khoảng thời gian. */
  playback?(
    a: CloudAccount,
    secret: string,
    deviceId: string,
    channel: number,
    from: number,
    to: number,
    code?: string,
  ): Promise<string>;
  ptz?(a: CloudAccount, secret: string, deviceId: string, channel: number, dir: PtzDir): Promise<void>;
  ptzStop?(a: CloudAccount, secret: string, deviceId: string, channel: number): Promise<void>;
  alarms?(a: CloudAccount, secret: string, since: number): Promise<CloudAlarm[]>;
};

export class CloudApiError extends Error {
  constructor(
    msg: string,
    public code: string,
  ) {
    super(msg);
  }
}

export async function postJson<T>(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
  timeoutMs = 12000,
): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const txt = await res.text();
    try {
      return JSON.parse(txt) as T;
    } catch {
      throw new CloudApiError(`Máy chủ hãng trả lỗi HTTP ${res.status}`, String(res.status));
    }
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw new CloudApiError('Máy chủ hãng không trả lời', 'TIMEOUT');
    throw e;
  } finally {
    clearTimeout(t);
  }
}

export async function postForm<T>(
  url: string,
  form: Record<string, string | number | undefined>,
  timeoutMs = 12000,
): Promise<T> {
  const body = Object.entries(form)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: ctrl.signal,
    });
    return (await res.json()) as T;
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw new CloudApiError('Máy chủ hãng không trả lời', 'TIMEOUT');
    throw e;
  } finally {
    clearTimeout(t);
  }
}

/** Đoán loại sự kiện từ mã/ tên cảnh báo của hãng. */
export function kindFromAlarm(s: string | number | undefined): EventKind {
  const t = String(s ?? '').toLowerCase();
  if (/human|person|people|body|face|人/.test(t)) return 'person';
  if (/vehicle|car/.test(t)) return 'vehicle';
  if (/package|parcel/.test(t)) return 'package';
  if (/pet|animal/.test(t)) return 'animal';
  if (/sound|audio|cry|voice/.test(t)) return 'sound';
  if (/line|cross|intrusion|region/.test(t)) return 'line';
  if (/tamper|cover|shelter/.test(t)) return 'tamper';
  return 'motion';
}
