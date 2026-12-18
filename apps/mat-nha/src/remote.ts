/**
 * Xem từ xa qua Hub, không cần WebRTC.
 *
 * Hub (máy cũ ở nhà) giữ một kết nối WebSocket tới relay cho mỗi địa điểm đang chia sẻ. Máy người nhà ở ngoài
 * mạng nhà mở một cổng 127.0.0.1; ExoPlayer phát RTSP qua cổng đó, byte đi relay → Hub → camera.
 * Relay chỉ chuyển byte (không đọc RTSP), phòng = sha256(mã chia sẻ + ":relay").
 *
 * Bật khi có cấu hình EXPO_PUBLIC_MN_RELAY (wss://…); không có thì mọi hàm trả nguyên địa chỉ cũ.
 * Máy chủ relay: `relay/` trong repo nam-cloud.
 */
import { useEffect } from 'react';
import { allowedTargets, relayRoom, rtspHostPort, sameSubnet, toLocalTunnel } from './lib/relay';
import { camkit, camkitAvailable } from './native/camkit';
import { getCloudSecret } from './secure';
import { useMN } from './store';
import type { Camera } from './types';

export const RELAY_URL = (process.env.EXPO_PUBLIC_MN_RELAY ?? '').trim();
export const hasRelay = () => !!RELAY_URL && camkitAvailable;

let lan: { at: number; ip: string | null; prefix: number } | null = null;
async function localNet() {
  if (lan && Date.now() - lan.at < 30_000) return lan;
  const n = await camkit.localNetwork().catch(() => ({ ip: null, prefix: 0 }));
  lan = { at: Date.now(), ...n };
  return lan;
}

/**
 * Máy xem: nếu camera thuộc địa điểm đã chia sẻ và máy đang ở ngoài mạng của camera, trả địa chỉ đi qua Hub.
 * Máy đang là Hub, hoặc đang cùng Wi‑Fi với camera, thì giữ nguyên.
 */
export async function viaHub(cam: Camera, url: string): Promise<string> {
  if (!hasRelay() || useMN.getState().hubOn) return url;
  const site = useMN.getState().sites.find((s) => s.id === cam.siteId);
  if (!site?.shared) return url;
  const hp = rtspHostPort(url);
  if (!hp) return url;
  const net = await localNet();
  if (sameSubnet(net.ip, hp.host, net.prefix || 24)) return url;
  const code = await getCloudSecret(`share_${site.id}`);
  if (!code) return url;
  const port = await camkit.viewTunnel(RELAY_URL, relayRoom(code), hp.host, hp.port).catch(() => null);
  return port ? toLocalTunnel(url, port) : url;
}

/** Hub: mở phòng relay cho mọi địa điểm đang chia sẻ, chỉ cho phép đúng địa chỉ các camera của địa điểm đó. */
async function syncHubRooms() {
  const s = useMN.getState();
  const rooms: Record<string, string[]> = {};
  for (const site of s.sites.filter((x) => x.shared)) {
    const code = await getCloudSecret(`share_${site.id}`);
    if (!code) continue;
    const cams = s.cameras.filter((c) => c.siteId === site.id && (c.connector === 'onvif' || c.connector === 'rtsp'));
    const allowed = allowedTargets(cams.flatMap((c) => [c.streams.main, c.streams.sub]));
    if (allowed.length) rooms[relayRoom(code)] = allowed;
  }
  await camkit.hubTunnelSet(RELAY_URL, rooms);
}

export function useRelayKeeper() {
  const hubOn = useMN((s) => s.hubOn);
  const sites = useMN((s) => s.sites);
  const cams = useMN((s) => s.cameras);
  useEffect(() => {
    if (!hasRelay()) return;
    if (!hubOn) {
      void camkit.hubTunnelSet(RELAY_URL, {}).catch(() => undefined);
      return;
    }
    void syncHubRooms().catch(() => undefined);
  }, [hubOn, sites, cams]);
}
