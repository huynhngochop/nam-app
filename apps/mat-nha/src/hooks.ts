import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { router, type Href } from 'expo-router';
import { decoderBudget } from './grid';
import { camkit, type DeviceInfo } from './native/camkit';

/** App đang hiện trên màn hình (không chạy nền, không tắt màn). */
export function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

/** Đang dùng 4G/5G (tiết kiệm dữ liệu). */
export function useCellular(): boolean {
  const [cell, setCell] = useState(false);
  useEffect(() => NetInfo.addEventListener((s) => setCell(s.type === 'cellular')), []);
  return cell;
}

let infoMemo: DeviceInfo | null = null;
export function useDeviceInfo(): DeviceInfo | null {
  const [info, setInfo] = useState<DeviceInfo | null>(infoMemo);
  useEffect(() => {
    if (infoMemo) return;
    let on = true;
    camkit.deviceInfo().then((i) => {
      infoMemo = i;
      if (on) setInfo(i);
    });
    return () => {
      on = false;
    };
  }, []);
  return info;
}

/** Số ô được phát video thật cùng lúc. */
export function useDecoderBudget(): number {
  const info = useDeviceInfo();
  const cell = useCellular();
  return decoderBudget(info, cell);
}

/** Quay lại an toàn: không có màn trước (mở từ thông báo, widget, đường dẫn) thì về lưới. */
export function goBack(fallback: string = '/(tabs)/live') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback as Href);
}
