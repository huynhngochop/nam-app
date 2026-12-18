import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppBar, Card, EmptyState, ListItem, Row, Screen, T, useTheme } from '@nam/ui';
import { useEvents } from '../src/events';
import { goBack } from '../src/hooks';
import { securityReport } from '../src/lib/security';
import { getCredential } from '../src/secure';
import { useMN } from '../src/store';
import type { Credential } from '../src/types';
import { BottomAd } from '../src/ui/adSlots';

/** Điểm an ninh và việc cần làm (mật khẩu yếu, mở cổng ra internet, camera mất kết nối, chưa khoá app). */
export default function Security() {
  const { c } = useTheme();
  const cams = useMN((s) => s.cameras);
  const appLock = useMN((s) => s.appLock);
  const events = useEvents((s) => s.events);
  const [creds, setCreds] = useState<Record<string, Credential | null>>({});
  useEffect(() => {
    Promise.all(cams.map(async (x) => [x.id, await getCredential(x.id)] as const)).then((l) =>
      setCreds(Object.fromEntries(l)),
    );
  }, [cams]);
  const r = useMemo(() => securityReport({ cams, creds, events, appLock }), [cams, creds, events, appLock]);
  const color = r.score >= 80 ? c.positive : r.score >= 50 ? c.warning : c.negative;
  return (
    <View style={{ flex: 1 }}>
      <Screen scroll>
        <AppBar onBack={() => goBack('/(tabs)/ai')} title="Điểm an ninh" />
        {!cams.length ? (
          <EmptyState icon="shield" title="Chưa có camera" body="Thêm camera để kiểm tra an ninh." />
        ) : (
          <>
            <Card>
              <Row>
                <View
                  style={{
                    width: 72,
                    height: 72,
                    borderRadius: 36,
                    borderWidth: 6,
                    borderColor: color,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <T v="title">{r.score}</T>
                </View>
                <T style={{ flex: 1 }}>
                  {r.issues.length
                    ? `${r.issues.length} việc nên làm để nhà an toàn hơn.`
                    : 'Rất tốt, không có việc gì cần làm.'}
                </T>
              </Row>
            </Card>
            {r.issues.map((i) => (
              <Card key={i.id}>
                <T v="headline">{i.title}</T>
                <T v="caption" muted>
                  {i.fix}
                </T>
                {i.camId ? (
                  <ListItem
                    title="Mở cài đặt camera"
                    chevron
                    divider={false}
                    onPress={() => router.push(`/edit/${i.camId}`)}
                  />
                ) : null}
                {i.id === 'applock' ? (
                  <ListItem
                    title="Bật khoá app"
                    chevron
                    divider={false}
                    onPress={() => router.push('/(tabs)/settings')}
                  />
                ) : null}
              </Card>
            ))}
            <T v="caption" muted>
              Kiểm tra chạy trên máy bạn; mật khẩu không được gửi đi đâu.
            </T>
          </>
        )}
      </Screen>
      <BottomAd />
    </View>
  );
}
