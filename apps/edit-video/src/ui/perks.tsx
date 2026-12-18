/**
 * Quyền lợi mở bằng quảng cáo có thưởng (luật ở src/monetize.ts) và bảng hỏi "Xem quảng cáo để mở".
 * Người dùng luôn tự bấm mới hiện quảng cáo; không có quảng cáo (mất mạng, hết quảng cáo) thì báo, không khoá thêm gì.
 */
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { preloadRewarded, rewardedAvailable, showRewarded, useAdsVisible } from '@nam/ads';
import { Button, Sheet, T } from '@nam/ui';
import { extendPerks, perksActive } from '../monetize';
import { useSettings } from '../store/projects';

/** Quyền lợi đang mở không (tự cập nhật khi hết hạn trong lúc mở màn). */
export function usePerks(): { active: boolean; until: number } {
  const until = useSettings((s) => s.perksUntil);
  useAdsVisible(); // vẽ lại khi SDK quảng cáo sẵn sàng (rewardedAvailable đổi)
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until <= now) return;
    const id = setTimeout(() => setNow(Date.now()), Math.min(until - now + 50, 2 ** 31 - 1));
    return () => clearTimeout(id);
  }, [until, now]);
  return { active: perksActive(until, Date.now(), !rewardedAvailable()), until };
}

/** Đọc ngay lúc gọi (không qua render), dùng trong hàm xử lý bấm nút. */
export function perksNow(): boolean {
  return perksActive(useSettings.getState().perksUntil, Date.now(), !rewardedAvailable());
}

export type UnlockResult = 'unlocked' | 'dismissed' | 'unavailable';

/** Xem một quảng cáo có thưởng; xem đủ thì mở quyền lợi 24 giờ. */
export async function unlockPerks(): Promise<UnlockResult> {
  if (!rewardedAvailable()) return 'unlocked';
  const outcome = await showRewarded();
  if (outcome !== 'earned') return outcome;
  const s = useSettings.getState();
  s.setPerksUntil(extendPerks(s.perksUntil, Date.now()));
  return 'unlocked';
}

/**
 * Bảng hỏi trước khi xem quảng cáo có thưởng. `what` nói người dùng đang muốn mở gì (vd. "mẫu cao cấp").
 * onUnlocked gọi sau khi mở xong để làm tiếp việc người dùng định làm.
 */
export function UnlockSheet({
  visible,
  what,
  onClose,
  onUnlocked,
}: {
  visible: boolean;
  what: string;
  onClose: () => void;
  onUnlocked: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setMessage(null);
    preloadRewarded();
  }, [visible]);
  const watch = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = await unlockPerks();
      if (r === 'unlocked') {
        onClose();
        onUnlocked();
      } else if (r === 'dismissed') setMessage('Cần xem hết quảng cáo để mở. Bạn thử lại khi tiện nhé.');
      else setMessage('Chưa tải được quảng cáo. Kiểm tra mạng rồi thử lại.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`Mở ${what}`}
      footer={
        <View style={{ gap: 8 }}>
          <Button title="Xem quảng cáo để mở" icon="play-circle" onPress={watch} loading={busy} />
          <Button title="Để sau" variant="secondary" onPress={onClose} />
        </View>
      }
    >
      <T>
        Xem một quảng cáo ngắn để dùng miễn phí trong 24 giờ: gói mẫu cao cấp, xuất 2K và 60 khung hình/giây, 8 phông
        chữ thêm.
      </T>
      <T v="caption" muted>
        Xuất 1080p, không hình mờ và nhạc trong máy luôn miễn phí.
      </T>
      {message ? <T v="caption">{message}</T> : null}
    </Sheet>
  );
}
