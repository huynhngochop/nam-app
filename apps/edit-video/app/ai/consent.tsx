import React, { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Button, Card, Check, Screen, T, useToast } from '@nam/ui';
import { canAccept, safeNext } from '../../src/ai/consent';
import { useAiStore } from '../../src/ai/store';
import { goBack } from '../../src/ai/ui';
import { ai } from '../../src/i18n/ai';

/** Ngày theo giờ máy, kiểu Việt Nam: 18/12/2026. */
function viDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

/**
 * Cam kết trước lần đầu dùng khuôn mặt (thay mặt, hoá thân). Đã đồng ý thì màn này cho xem lại và rút lại.
 * `?next=` chỉ nhận đường dẫn của công cụ dùng mặt (safeNext), để không bị dùng làm lối chuyển hướng tuỳ ý.
 */
export default function Consent() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const consent = useAiStore((s) => s.consent);
  const toast = useToast();
  const [checked, setChecked] = useState<boolean[]>(() => ai.consent.items.map(() => false));

  const accept = useCallback(() => {
    if (!canAccept(checked, ai.consent.items.length)) return;
    useAiStore.getState().acceptConsent(Date.now());
    if (next) router.replace(safeNext(next));
    else goBack();
  }, [checked, next]);

  const revoke = useCallback(() => {
    useAiStore.getState().revokeConsent();
    setChecked(ai.consent.items.map(() => false));
    toast(ai.consent.revoked, { tone: 'info' });
  }, [toast]);

  return (
    <Screen
      scroll
      footer={
        consent ? (
          <Button title={ai.consent.revoke} variant="secondary" icon="x-circle" onPress={revoke} />
        ) : (
          <View style={{ gap: 8 }}>
            <Button
              title={ai.consent.accept}
              icon="check"
              onPress={accept}
              disabled={!canAccept(checked, ai.consent.items.length)}
            />
            <Button title={ai.consent.later} variant="text" onPress={() => router.replace('/ai')} />
          </View>
        )
      }
    >
      <AppBar title={ai.consent.title} onBack={goBack} />
      <T>{ai.consent.intro}</T>
      {ai.consent.items.map((text, i) => {
        const on = consent ? true : checked[i];
        return (
          <Pressable
            key={i}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on, disabled: !!consent }}
            disabled={!!consent}
            onPress={() => setChecked((cur) => cur.map((v, j) => (j === i ? !v : v)))}
          >
            <Card>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                <Check on={on} />
                <T style={{ flex: 1 }}>{text}</T>
              </View>
            </Card>
          </Pressable>
        );
      })}
      <T v="caption" muted>
        {ai.consent.note}
      </T>
      {consent ? (
        <T v="caption" muted>
          {ai.consent.already(viDate(consent.at))}
        </T>
      ) : null}
    </Screen>
  );
}
