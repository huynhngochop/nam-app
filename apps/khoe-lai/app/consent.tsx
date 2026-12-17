import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { track } from '@nam/core';
import { Button, Check, Icon, type IconName, Row, Screen, T, radius, useTheme } from '@nam/ui';
import { useKL } from '../src/store';
import { FOLK_BG, FOLK_LINE } from '../src/components';

const POINTS: { icon: IconName; tone: 'a' | 'warn' | 'neg'; title: string; body: string }[] = [
  {
    icon: 'file-text',
    tone: 'a',
    title: 'Thông tin để tham khảo.',
    body: 'Bài tập, mẹo và bài thuốc được sưu tầm từ các nguồn ghi rõ trong app, không phải lời khuyên y khoa và không dùng để chẩn đoán.',
  },
  {
    icon: 'alert-circle',
    tone: 'warn',
    title: 'Mẹo dân gian, bài thuốc có thể chưa đúng.',
    body: 'Nhiều nội dung chưa được kiểm chứng đầy đủ. Mỗi mục đều có nhãn mức bằng chứng; hãy hỏi bác sĩ trước khi áp dụng.',
  },
  {
    icon: 'user',
    tone: 'a',
    title: 'Hỏi bác sĩ trước',
    body: 'nếu bạn đang mang thai, có bệnh mạn tính, vừa phẫu thuật, hoặc đang dùng thuốc.',
  },
  {
    icon: 'phone',
    tone: 'neg',
    title: 'Dừng ngay và đi khám',
    body: 'khi đau tăng, tê lan rộng, yếu chân, bí tiểu. Trường hợp khẩn cấp gọi 115.',
  },
];

/** Màn đồng ý điều khoản: hiện ở lần mở đầu và khi điều khoản đổi phiên bản. Không có quảng cáo. */
export default function Consent() {
  const { c, scheme } = useTheme();
  const accept = useKL((s) => s.accept);
  const [ok, setOk] = useState(false);
  const tone = { a: [c.at, c.a], warn: ['#fcebdd', '#a4342a'], neg: ['#fdecea', c.negative] } as const;
  return (
    <Screen
      scroll
      footer={
        <View style={{ gap: 12 }}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: ok }}
            onPress={() => setOk(!ok)}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <Check on={ok} />
            <T v="body" style={{ flex: 1 }}>
              Tôi đã đọc, hiểu và đồng ý với các lưu ý trên.
            </T>
          </Pressable>
          <Button
            title="Bắt đầu"
            disabled={!ok}
            onPress={() => {
              accept();
              track('consent_accepted');
              router.replace(useKL.getState().onboarded ? '/(tabs)/today' : '/onboarding');
            }}
          />
        </View>
      }
    >
      <View style={{ paddingTop: 24, gap: 6 }}>
        <Icon name="feather" size={40} color={c.a} />
        <T v="display" accessibilityRole="header">
          Trước khi bắt đầu
        </T>
        <T v="body" muted>
          Xin bạn đọc kỹ 4 điều sau. Chỉ mất một phút.
        </T>
      </View>
      {POINTS.map((p) => {
        const [bg, fg] = tone[p.tone];
        return (
          <Row key={p.title} gap={12} style={{ alignItems: 'flex-start' }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                backgroundColor: scheme === 'dark' ? c.surface2 : bg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={p.icon} size={18} color={fg} />
            </View>
            <T v="body" style={{ flex: 1 }}>
              <T v="body" weight="bold">
                {p.title}
              </T>{' '}
              {p.body}
            </T>
          </Row>
        );
      })}
      <View
        style={{
          padding: 12,
          borderRadius: radius.md,
          borderWidth: 1,
          backgroundColor: FOLK_BG[scheme],
          borderColor: FOLK_LINE[scheme],
          gap: 6,
        }}
      >
        <T v="caption">
          Bạn tự quyết định việc áp dụng nội dung trong app. Khỏe Lại và người biên soạn không chịu trách nhiệm về thiệt
          hại phát sinh khi nội dung được dùng thay cho việc khám, chẩn đoán và điều trị của nhân viên y tế.
        </T>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push('/terms')}
          style={{ minHeight: 32, justifyContent: 'center' }}
        >
          <T v="caption" accent weight="semibold">
            Đọc đầy đủ Điều khoản sử dụng
          </T>
        </Pressable>
      </View>
    </Screen>
  );
}
