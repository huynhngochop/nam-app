import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { KIND_LABEL } from './events';
import { useMN, type QuietHours } from './store';
import type { Camera, CamEvent } from './types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function requestNotify(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

let channelReady = false;
async function channel() {
  if (channelReady || Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('alerts', {
    name: 'Cảnh báo camera',
    importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.setNotificationChannelAsync('digest', {
    name: 'Tóm tắt buổi sáng',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  channelReady = true;
}

/** Giờ im lặng, ví dụ 23:00 → 06:00 (qua nửa đêm). */
export function inQuietHours(q: QuietHours, now = new Date()): boolean {
  if (!q.on) return false;
  const m = now.getHours() * 60 + now.getMinutes();
  const toMin = (s: string) => {
    const [h, mm] = s.split(':').map(Number);
    return (h || 0) * 60 + (mm || 0);
  };
  const a = toMin(q.from);
  const b = toMin(q.to);
  return a <= b ? m >= a && m < b : m >= a || m < b;
}

/** Có báo sự kiện này không: theo chế độ an ninh, loại sự kiện, giờ im lặng, camera tắt báo. */
export function shouldAlert(e: CamEvent, cam: Camera | undefined, s = useMN.getState(), now = new Date()): boolean {
  if (!cam || cam.muteAlerts) return false;
  if (!s.alertKinds[s.mode].includes(e.kind)) return false;
  // Giờ im lặng: vẫn báo người/xe khi đang ở chế độ Vắng nhà hoặc Đi ngủ.
  if (inQuietHours(s.quiet, now) && !(s.mode !== 'home' && (e.kind === 'person' || e.kind === 'tamper'))) return false;
  return true;
}

export async function alertEvent(e: CamEvent, cam: Camera) {
  await channel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: `${KIND_LABEL[e.kind]} · ${cam.name}`,
      body: e.label ? `${e.label}. Chạm để xem trực tiếp.` : 'Chạm để xem trực tiếp.',
      data: { url: `/camera/${cam.id}` },
      ...(e.thumb && Platform.OS === 'ios'
        ? { attachments: [{ identifier: 'snap', url: e.thumb, type: 'public.jpeg' }] }
        : {}),
    },
    trigger: Platform.OS === 'android' ? { channelId: 'alerts' } : null,
  });
}

export async function notifyDigest(text: string) {
  await channel();
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Tóm tắt đêm qua', body: text, data: { url: '/(tabs)/ai' } },
    trigger: Platform.OS === 'android' ? { channelId: 'digest' } : null,
  });
}

/** Gắn ở gốc app: chạm thông báo thì mở đúng màn. */
export function useNotificationRouting() {
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const url = r.notification.request.content.data?.url;
      if (typeof url === 'string') router.push(url as never);
    });
    return () => sub.remove();
  }, []);
}
