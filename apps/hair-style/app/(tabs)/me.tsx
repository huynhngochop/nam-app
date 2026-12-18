import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  Card,
  Dialog,
  ListItem,
  PricePlaceholder,
  Row,
  Screen,
  Segmented,
  T,
  Toggle,
  type ThemePref,
} from '@nam/ui';
import { getPrice } from '@nam/core';
import { useHair } from '../../src/store';
import { wipeAll } from '../../src/files';
import { aiEnabled } from '../../src/ai';
import { STYLES } from '../../src/data/styles';
import { COLORS } from '../../src/data/colors';

/** Cài đặt: giao diện, gói Pro, gói kiểu tải thêm, Ảnh AI, quyền riêng tư, xoá ảnh. */
export default function Me() {
  const theme = useHair((s) => s.theme);
  const setTheme = useHair((s) => s.setTheme);
  const looks = useHair((s) => s.looks.length);
  const aiConsent = useHair((s) => s.aiConsent);
  const setAiConsent = useHair((s) => s.setAiConsent);
  const wipe = useHair((s) => s.wipe);
  const [ask, setAsk] = useState(false);
  return (
    <Screen scroll>
      <T v="display" accessibilityRole="header" style={{ paddingTop: 16 }}>
        Cài đặt
      </T>
      <Card>
        <T v="headline">Giao diện</T>
        <Segmented<ThemePref>
          options={[
            { key: 'system', label: 'Theo máy' },
            { key: 'light', label: 'Sáng' },
            { key: 'dark', label: 'Tối' },
          ]}
          value={theme}
          onChange={setTheme}
        />
      </Card>
      <Card>
        <Row between>
          <T v="headline">Tóc Hợp Pro</T>
          <PricePlaceholder priceKey="PRICE_HAIR_PRO" price={getPrice('PRICE_HAIR_PRO')} />
        </Row>
        <T v="caption" muted>
          Bỏ quảng cáo, bỏ chữ trên ảnh lưu, thêm lượt Ảnh AI. Chưa mở bán.
        </T>
      </Card>
      <ListItem
        title="Thư viện kiểu tóc"
        subtitle={`${STYLES.length} kiểu, ${COLORS.length} màu có sẵn trong máy. Gói tải thêm sẽ có sau.`}
        right={<Badge label="Sắp có" />}
      />
      {aiEnabled() ? (
        <Card>
          <Row between>
            <View style={{ flex: 1 }}>
              <T v="headline">Cho phép gửi ảnh để tạo Ảnh AI</T>
              <T v="caption" muted>
                Tắt thì app không gửi ảnh nào đi, mọi tính năng khác vẫn chạy trên máy.
              </T>
            </View>
            <Toggle
              value={!!aiConsent}
              onChange={(on) => (on ? router.push('/ai-consent') : setAiConsent(false))}
              label="Cho phép gửi ảnh để tạo Ảnh AI"
            />
          </Row>
        </Card>
      ) : null}
      <ListItem
        title="Quyền riêng tư"
        subtitle="Ảnh xử lý trên máy, những gì được lưu"
        chevron
        onPress={() => router.push('/privacy')}
      />
      <ListItem
        title="Xoá toàn bộ ảnh"
        subtitle={`Chân dung đang dùng và ${looks} ảnh đã lưu`}
        chevron
        onPress={() => setAsk(true)}
      />
      <T v="caption" muted center>
        Tóc Hợp · ảnh minh hoạ kiểu tóc là hình tạm, sẽ thay bằng ảnh thật
      </T>
      <Dialog
        visible={ask}
        title="Xoá toàn bộ ảnh?"
        body="Xoá chân dung, kết quả phân tích và mọi ảnh đã lưu trong app. Không lấy lại được."
        confirm="Xoá hết"
        cancel="Giữ lại"
        destructive
        onConfirm={() => {
          wipeAll();
          wipe();
          setAsk(false);
        }}
        onCancel={() => setAsk(false)}
      />
    </Screen>
  );
}
