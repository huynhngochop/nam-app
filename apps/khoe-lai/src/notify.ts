import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useKL } from './store';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function requestNotify(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  if (!cur.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

const ID = 'daily-exercise';

/** Một nhắc tập mỗi ngày theo giờ người dùng chọn; chạm vào mở thẳng màn Hôm nay. Không gửi gì khác. */
export async function scheduleReminder(time: string, on: boolean) {
  await Notifications.cancelScheduledNotificationAsync(ID).catch(() => {});
  if (!on) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('daily', {
      name: 'Nhắc tập hằng ngày',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const [hour, minute] = time.split(':').map(Number);
  await Notifications.scheduleNotificationAsync({
    identifier: ID,
    content: {
      title: 'Đến giờ tập rồi',
      body: 'Buổi tập hôm nay khoảng 15 phút. Ghi mức đau trước khi bắt đầu nhé.',
      data: { url: '/(tabs)/today' },
    },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'daily' },
  });
}

/** Gắn ở gốc app: đổi lịch khi cài đặt đổi, mở đúng màn khi chạm thông báo. */
export function useReminder() {
  const remind = useKL((s) => s.remind);
  useEffect(() => {
    scheduleReminder(remind.time, remind.on).catch(() => {});
  }, [remind.time, remind.on]);
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const url = r.notification.request.content.data?.url;
      if (typeof url === 'string') router.push(url as never);
    });
    return () => sub.remove();
  }, []);
}

export const REMIND_TIMES = ['06:00', '06:30', '07:00', '12:00', '17:30', '19:00', '20:30', '21:30'];
