import React, { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { track } from '@nam/core';
import { Button, Card, Chip, Chips, ListItem, Screen, StepDots, T, useTheme } from '@nam/ui';
import { BODY_ZONES, CONDITIONS } from '../src/data/conditions';
import { TierBadge } from '../src/components';
import { useKL } from '../src/store';
import { REMIND_TIMES, requestNotify } from '../src/notify';

/** Vùng đau gộp mặt trước / mặt sau thành một danh sách ngắn để chọn nhanh. */
const AREAS = (() => {
  const seen = new Map<string, string[]>();
  for (const z of BODY_ZONES) {
    const prev = seen.get(z.label) ?? [];
    seen.set(z.label, [...new Set([...prev, ...z.groups])]);
  }
  return [...seen].map(([label, groups]) => ({ label, groups }));
})();

/**
 * Sau khi đồng ý điều khoản: 3 bước, dưới 30 giây. Chọn vùng đau → chọn bệnh → giờ nhắc tập.
 * Mục đích: lần đầu vào Hôm nay đã thấy đúng lộ trình của mình (không phải lộ trình mẫu), và có lý do quay lại mỗi ngày.
 */
export default function Onboarding() {
  const { c } = useTheme();
  const choose = useKL((s) => s.choose);
  const finish = useKL((s) => s.finishOnboarding);
  const remind = useKL((s) => s.remind);
  const setRemind = useKL((s) => s.setRemind);
  const [step, setStep] = useState(0);
  const [area, setArea] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const list = useMemo(() => {
    const a = AREAS.find((x) => x.label === area);
    return a ? CONDITIONS.filter((cd) => a.groups.includes(cd.group)) : [];
  }, [area]);
  const done = () => {
    finish();
    track('onboarding_completed', { remind: useKL.getState().remind.on });
    router.replace('/(tabs)/today');
  };
  return (
    <Screen
      scroll
      footer={
        step === 2 ? (
          <View style={{ gap: 4 }}>
            <Button
              title={denied ? 'Mở Cài đặt' : 'Bật nhắc tập'}
              icon="bell"
              onPress={async () => {
                if (denied) return Linking.openSettings();
                const ok = await requestNotify();
                track('reminder_permission', { granted: ok });
                if (ok) {
                  setRemind({ on: true });
                  done();
                } else setDenied(true);
              }}
            />
            <Button title="Để sau" variant="text" onPress={done} />
          </View>
        ) : step === 0 ? (
          <Button title="Tôi chưa biết, xem danh mục" variant="text" onPress={() => setStep(1)} />
        ) : null
      }
    >
      <View style={{ paddingTop: 16, minHeight: 32 }}>
        <StepDots count={3} index={step} />
      </View>
      {step === 0 ? (
        <>
          <T v="display" accessibilityRole="header">
            Bạn đang đau ở đâu?
          </T>
          <T v="body" muted>
            Chọn một vùng để app gợi ý lộ trình phù hợp. Đổi được bất kỳ lúc nào.
          </T>
          <Chips>
            {AREAS.map((a) => (
              <Chip
                key={a.label}
                label={a.label}
                selected={area === a.label}
                onPress={() => {
                  setArea(a.label);
                  setStep(1);
                }}
              />
            ))}
          </Chips>
        </>
      ) : null}
      {step === 1 ? (
        <>
          <T v="display" accessibilityRole="header">
            Gần với tình trạng nào nhất?
          </T>
          <T v="body" muted>
            {area ? `Vùng ${area.toLowerCase()}` : 'Tất cả nhóm bệnh'} · chưa chắc thì chọn dòng đầu, bạn đổi sau được.
          </T>
          <Card style={{ paddingVertical: 4 }}>
            {(list.length ? list : CONDITIONS.slice(0, 30)).map((cd, i, arr) => (
              <ListItem
                key={cd.id}
                title={cd.name}
                subtitle={cd.group}
                right={<TierBadge tier={cd.tier} />}
                divider={i < arr.length - 1}
                onPress={() => {
                  choose(cd.id);
                  track('onboarding_condition', { id: cd.id });
                  setStep(2);
                }}
              />
            ))}
          </Card>
          <Button title="Chọn lại vùng đau" variant="text" onPress={() => setStep(0)} />
        </>
      ) : null}
      {step === 2 ? (
        <>
          <T v="display" accessibilityRole="header">
            Mỗi ngày 15 phút
          </T>
          <T v="body" muted>
            Tập đều mỗi ngày mới thấy khác. App nhắc bạn một lần mỗi ngày, không gửi gì khác. Tắt bất kỳ lúc nào.
          </T>
          <T v="headline">Giờ nhắc tập</T>
          <Chips>
            {REMIND_TIMES.map((t) => (
              <Chip key={t} label={t} selected={remind.time === t} onPress={() => setRemind({ time: t })} />
            ))}
          </Chips>
          {denied ? (
            <T v="caption" color={c.negative}>
              Thông báo đang bị tắt trong Cài đặt của máy.
            </T>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
