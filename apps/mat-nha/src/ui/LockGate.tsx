import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Button, Icon, T, useTheme } from '@nam/ui';
import { useMN } from '../store';

/**
 * Khoá app bằng vân tay / khuôn mặt / mã máy: phủ lên toàn bộ app khi mở lại sau hơn 30 giây.
 * Máy không có khoá màn hình thì không chặn (không khoá được).
 */
export function LockGate({ children }: { children: React.ReactNode }) {
  const on = useMN((s) => s.appLock);
  const { c } = useTheme();
  const [locked, setLocked] = useState(on);
  const leftAt = useRef(0);

  const unlock = useCallback(async () => {
    const enrolled = await LocalAuthentication.isEnrolledAsync().catch(() => false);
    if (!enrolled) {
      setLocked(false);
      return;
    }
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Mở khoá Mắt Nhà',
      cancelLabel: 'Huỷ',
    }).catch(() => ({ success: false }));
    if (r.success) setLocked(false);
  }, []);

  useEffect(() => {
    if (!on) {
      setLocked(false);
      return;
    }
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') leftAt.current = Date.now();
      else if (leftAt.current && Date.now() - leftAt.current > 30_000) setLocked(true);
    });
    return () => sub.remove();
  }, [on]);

  useEffect(() => {
    if (on && locked) void unlock();
  }, [on, locked, unlock]);

  return (
    <View style={{ flex: 1 }}>
      {children}
      {on && locked ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
          ]}
        >
          <Icon name="lock" size={40} color={c.a} />
          <T v="title">Mắt Nhà đang khoá</T>
          <T muted center>
            Xác thực để xem camera.
          </T>
          <Button title="Mở khoá" icon="unlock" onPress={unlock} />
        </View>
      ) : null}
    </View>
  );
}
