import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  AppBar,
  Button,
  Card,
  Chip,
  Chips,
  Dialog,
  ListItem,
  Row,
  Screen,
  Segmented,
  T,
  Toggle,
  type ThemePref,
} from '@nam/ui';
import { REMIND_TIMES, requestNotify } from '../src/notify';
import { useKL } from '../src/store';
import { goBack } from '../src/nav';

/** Cài đặt: giao diện, giọng đọc, điều khoản, nguồn, xóa dữ liệu. */
export default function Settings() {
  const theme = useKL((s) => s.theme);
  const setTheme = useKL((s) => s.setTheme);
  const voice = useKL((s) => s.voice);
  const setVoice = useKL((s) => s.setVoice);
  const bigText = useKL((s) => s.bigText);
  const setBigText = useKL((s) => s.setBigText);
  const wipe = useKL((s) => s.wipe);
  const consentAt = useKL((s) => s.consent?.at);
  const remind = useKL((s) => s.remind);
  const setRemind = useKL((s) => s.setRemind);
  const [ask, setAsk] = useState(false);
  return (
    <Screen scroll>
      <AppBar onBack={goBack} title="Cài đặt" />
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
          <View style={{ flex: 1 }}>
            <T v="headline">Giọng đọc hướng dẫn</T>
            <T v="caption" muted>
              Dùng giọng tiếng Việt có sẵn trên máy
            </T>
          </View>
          <Toggle value={voice} onChange={setVoice} label="Giọng đọc hướng dẫn" />
        </Row>
        <Row between>
          <View style={{ flex: 1 }}>
            <T v="headline">Chữ lớn khi tập</T>
            <T v="caption" muted>
              Dễ đọc khi đặt điện thoại xa. Cỡ chữ của máy vẫn được áp dụng.
            </T>
          </View>
          <Toggle value={bigText} onChange={setBigText} label="Chữ lớn khi tập" />
        </Row>
      </Card>
      <Card>
        <Row between>
          <View style={{ flex: 1 }}>
            <T v="headline">Nhắc tập mỗi ngày</T>
            <T v="caption" muted>
              Một thông báo mỗi ngày, không gửi gì khác
            </T>
          </View>
          <Toggle
            value={remind.on}
            label="Nhắc tập mỗi ngày"
            onChange={async (on) => {
              if (on && !(await requestNotify())) return;
              setRemind({ on });
            }}
          />
        </Row>
        {remind.on ? (
          <Chips>
            {REMIND_TIMES.map((t) => (
              <Chip key={t} label={t} selected={remind.time === t} onPress={() => setRemind({ time: t })} />
            ))}
          </Chips>
        ) : null}
      </Card>
      <Card>
        <ListItem title="Đổi vùng đau / bệnh đang tập" chevron onPress={() => router.push('/onboarding')} />
        <ListItem title="Điều khoản sử dụng" chevron onPress={() => router.push('/terms')} />
        <ListItem
          title="Nguồn & bản quyền"
          chevron
          divider={false}
          onPress={() => router.push({ pathname: '/sources/[id]', params: { id: 'all' } })}
        />
      </Card>
      {consentAt ? (
        <T v="caption" muted>
          Bạn đã đồng ý điều khoản lúc {new Date(consentAt).toLocaleString('vi-VN')}.
        </T>
      ) : null}
      <Button title="Xóa dữ liệu tập luyện" variant="danger" onPress={() => setAsk(true)} />
      <Dialog
        visible={ask}
        title="Xóa dữ liệu tập luyện?"
        body="Mức đau, buổi tập và tiến độ trên máy này sẽ bị xóa. Không hoàn tác được."
        confirm="Xóa"
        cancel="Hủy"
        destructive
        onConfirm={() => {
          wipe();
          setAsk(false);
        }}
        onCancel={() => setAsk(false)}
      />
    </Screen>
  );
}
