/**
 * Chế độ Hub và việc định kỳ:
 * - Bật Hub: service nền giữ app chạy (máy cũ cắm sạc ở nhà), theo dõi sự kiện liên tục (watch.ts),
 *   chụp ảnh mọi camera 5 phút một lần (ảnh cho lưới, widget), gửi sự kiện cho cả nhà (sync.ts).
 * - Tóm tắt buổi sáng: sau 7 giờ, một thông báo mỗi ngày.
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { dateKey } from '@nam/core';
import { httpSnapshot } from './connectors';
import { useEvents } from './events';
import { buildDigest, polishDigest } from './lib/digest';
import { camkit } from './native/camkit';
import { notifyDigest } from './notify';
import { useMN } from './store';

const SNAP_EVERY_MS = 5 * 60_000;

async function snapshotRound() {
  const cams = useMN.getState().cameras.filter((c) => c.caps.snapshot && c.onvif?.snapshotUri);
  for (const c of cams) {
    const uri = await httpSnapshot(c, 'latest').catch(() => null);
    if (uri) useEvents.getState().setSnap(c.id, uri);
  }
}

export async function maybeMorningDigest(now = new Date()) {
  const s = useMN.getState();
  if (!s.digestOn || !s.cameras.length || now.getHours() < 7) return;
  const today = dateKey(now);
  if (s.digestDay === today) return;
  s.setDigestDay(today);
  const d = await polishDigest(buildDigest(useEvents.getState().events, s.cameras), s.cameras);
  await notifyDigest(d.text).catch(() => undefined);
}

export function useHubKeeper() {
  const hubOn = useMN((s) => s.hubOn);
  const count = useMN((s) => s.cameras.length);
  useEffect(() => {
    if (hubOn) {
      void camkit.hubStart(`Đang theo dõi ${count} camera`).catch(() => undefined);
    } else void camkit.hubStop();
  }, [hubOn, count]);

  useEffect(() => {
    if (!hubOn) return;
    void snapshotRound();
    const t = setInterval(() => {
      void snapshotRound();
      void maybeMorningDigest();
    }, SNAP_EVERY_MS);
    return () => clearInterval(t);
  }, [hubOn]);

  useEffect(() => {
    void maybeMorningDigest();
    const sub = AppState.addEventListener('change', (st) => st === 'active' && void maybeMorningDigest());
    return () => sub.remove();
  }, []);
}
