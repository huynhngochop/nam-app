import React, { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppBar, Button, Card, Check, EmptyState, Screen, T, radius, useTheme } from '@nam/ui';
import { conditionById, TIER_LABEL } from '../../src/data/conditions';
import { RED_FLAGS } from '../../src/data/tips';
import { useKL } from '../../src/store';
import { goBack } from '../../src/nav';

function CheckRow({
  on,
  onPress,
  label,
  danger,
}: {
  on: boolean;
  onPress: () => void;
  label: string;
  danger?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      style={{
        minHeight: 52,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: radius.md,
        backgroundColor: c.surface,
        borderWidth: on ? 2 : 1,
        borderColor: on ? (danger ? c.negative : c.a) : c.line,
      }}
    >
      <Check on={on} />
      <T v="body" style={{ flex: 1 }}>
        {label}
      </T>
    </Pressable>
  );
}

/** Kiểm tra dấu hiệu nặng trước khi mở lộ trình. Không có quảng cáo ở màn này. */
export default function Safety() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const cond = conditionById(String(id));
  const markSafe = useKL((s) => s.markSafe);
  const confirmDoctor = useKL((s) => s.confirmDoctor);
  const doctorDone = useKL((s) => s.doctorOk.includes(String(id)));
  const [flags, setFlags] = useState<boolean[]>(() => RED_FLAGS.map(() => false));
  const [doctor, setDoctor] = useState(doctorDone);
  if (!cond)
    return (
      <Screen>
        <AppBar onBack={goBack} />
        <EmptyState
          icon="search"
          title="Không tìm thấy bệnh này"
          action="Về Hôm nay"
          onAction={() => router.replace('/(tabs)/today')}
        />
      </Screen>
    );
  const danger = flags.some(Boolean);
  const needDoctor = cond.tier !== 'tu';
  const ok = !danger && (!needDoctor || doctor);
  return (
    <Screen
      scroll
      footer={
        danger ? (
          <Button
            title="Gọi cấp cứu 115"
            variant="danger"
            icon="phone"
            onPress={() => Linking.openURL('tel:115').catch(() => {})}
          />
        ) : (
          <Button
            title={needDoctor && !doctor ? 'Cần bác sĩ đồng ý trước' : 'Không có dấu hiệu nào · Tiếp tục'}
            disabled={!ok}
            onPress={() => {
              markSafe(cond.id);
              if (needDoctor) confirmDoctor(cond.id);
              router.replace({ pathname: '/session/[id]', params: { id: cond.id } });
            }}
          />
        )
      }
    >
      <AppBar onBack={goBack} title={cond.name} />
      <T v="display" accessibilityRole="header">
        Trước khi tập: kiểm tra nhanh
      </T>
      <T v="body" muted>
        Đánh dấu nếu bạn đang có bất kỳ dấu hiệu nào dưới đây.
      </T>
      {RED_FLAGS.map((f, i) => (
        <CheckRow
          key={f}
          label={f}
          danger
          on={flags[i]}
          onPress={() => setFlags(flags.map((v, j) => (j === i ? !v : v)))}
        />
      ))}
      {danger ? (
        <Card variant="danger" style={{ backgroundColor: '#fdecea' }}>
          <T v="headline" color="#912018">
            Hãy đi khám ngay hôm nay
          </T>
          <T v="body" color="#5c1a14">
            Dấu hiệu này cần bác sĩ kiểm tra trước. Lộ trình tập tạm khóa để giữ an toàn cho bạn. Nếu nặng hoặc đột
            ngột, gọi cấp cứu 115.
          </T>
        </Card>
      ) : null}
      {needDoctor && !danger ? (
        <View style={{ gap: 8 }}>
          <T v="headline" color={c.warning}>
            {TIER_LABEL[cond.tier].label}
          </T>
          <T v="body" muted>
            {TIER_LABEL[cond.tier].note}
          </T>
          <CheckRow
            on={doctor}
            onPress={() => setDoctor(!doctor)}
            label="Bác sĩ đã khám và đồng ý cho tôi tập các bài này."
          />
        </View>
      ) : null}
      <T v="caption" muted>
        Khỏe Lại hướng dẫn tập luyện, không thay thế chẩn đoán của bác sĩ.
      </T>
    </Screen>
  );
}
