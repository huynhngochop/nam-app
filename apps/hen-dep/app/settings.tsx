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
  ExitAppItem,
  ListItem,
  Row,
  Screen,
  SectionHeader,
  Segmented,
  Stepper,
  T,
  TextField,
  Toggle,
  useToast,
} from '@nam/ui';
import { hasCloud, shortMoney } from '@nam/core';
import { useHen, useOutbox } from '../src/store';
import { hasServer } from '../src/messages';
import { bookingPageOn } from '../src/cloudSync';
import { useKhach } from '../src/khach/store';
import Constants from 'expo-constants';

const DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const FROM = ['07:00', '08:00', '09:00', '10:00'];
const TO = ['18:00', '19:00', '20:00', '21:00', '22:00'];

/** HD-C13 · Cài đặt tiệm: thông tin, giờ mở cửa, quy tắc đặt lịch, nhắc lịch, chống bỏ hẹn, giao diện, dữ liệu. */
export default function Settings() {
  const server = hasServer() || bookingPageOn();
  const toast = useToast();
  const state = useHen();
  const pending = useOutbox((o) => o.items.length);
  const shopSettings = state.shop.settings;
  const [name, setName] = useState(state.shop.name);
  const [address, setAddress] = useState(state.shop.address);
  const [phone, setPhone] = useState(state.shop.phone);
  const [ask, setAsk] = useState<null | 'clear' | 'logout' | 'demo'>(null);
  const setSt = (p: Partial<typeof shopSettings>) => state.setShop({ settings: { ...shopSettings, ...p } });
  const dirty = name !== state.shop.name || address !== state.shop.address || phone !== state.shop.phone;

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <AppBar title="Cài đặt tiệm" onBack={() => router.back()} />
      <SectionHeader title="Thông tin tiệm" />
      <TextField label="Tên tiệm" value={name} onChangeText={setName} maxLength={60} />
      <TextField label="Địa chỉ" value={address} onChangeText={setAddress} icon="map-pin" />
      <TextField label="SĐT tiệm" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      {dirty ? (
        <Button
          title="Lưu thông tin"
          size="md"
          disabled={name.trim().length < 2}
          onPress={() => {
            state.setShop({ name: name.trim(), address: address.trim(), phone: phone.trim() });
            toast('Đã lưu', { tone: 'success' });
          }}
        />
      ) : null}

      <SectionHeader title="Giờ mở cửa" />
      {state.shop.hours.map((h) => (
        <Card key={h.day} variant="fill">
          <Row between>
            <T v="headline">{DAYS[h.day]}</T>
            <Toggle
              label={`Mở cửa ${DAYS[h.day]}`}
              value={h.open}
              onChange={(v) =>
                state.setShop({ hours: state.shop.hours.map((x) => (x.day === h.day ? { ...x, open: v } : x)) })
              }
            />
          </Row>
          {h.open ? (
            <>
              <Chips scroll>
                {FROM.map((t) => (
                  <Chip
                    key={t}
                    label={`Mở ${t}`}
                    selected={h.from === t}
                    onPress={() =>
                      state.setShop({ hours: state.shop.hours.map((x) => (x.day === h.day ? { ...x, from: t } : x)) })
                    }
                  />
                ))}
              </Chips>
              <Chips scroll>
                {TO.map((t) => (
                  <Chip
                    key={t}
                    label={`Đóng ${t}`}
                    selected={h.to === t}
                    onPress={() =>
                      state.setShop({ hours: state.shop.hours.map((x) => (x.day === h.day ? { ...x, to: t } : x)) })
                    }
                  />
                ))}
              </Chips>
            </>
          ) : null}
        </Card>
      ))}

      {hasCloud() ? (
        <>
          <SectionHeader title="Nhiều máy & đặt lịch online" />
          <ListItem
            title="Đồng bộ nhiều máy"
            subtitle={
              state.cloud
                ? bookingPageOn()
                  ? 'Đang bật · có trang đặt lịch'
                  : 'Đang bật'
                : 'Chủ tiệm và thợ dùng chung lịch'
            }
            chevron
            onPress={() => router.push('/team')}
          />
        </>
      ) : null}

      <SectionHeader title="Khách tự đặt lịch" />
      {server ? (
        <>
          <ListItem
            title="Cho khách tự đặt qua link"
            right={
              <Toggle
                label="Khách tự đặt"
                value={shopSettings.selfBooking}
                onChange={(v) => setSt({ selfBooking: v })}
              />
            }
          />
          <Row between>
            <T v="body" style={{ flex: 1 }}>
              Đặt trước ít nhất
            </T>
            <Stepper
              value={shopSettings.minLeadMin}
              min={0}
              max={1440}
              step={30}
              onChange={(n) => setSt({ minLeadMin: n })}
              format={(n) => (n >= 60 ? `${n / 60} giờ` : `${n} phút`)}
            />
          </Row>
          <Row between>
            <T v="body" style={{ flex: 1 }}>
              Hủy trước
            </T>
            <Stepper
              value={shopSettings.cancelBeforeH}
              min={0}
              max={48}
              onChange={(n) => setSt({ cancelBeforeH: n })}
              format={(n) => `${n} giờ`}
            />
          </Row>
        </>
      ) : (
        <Card variant="tint">
          <T v="body">
            {hasCloud()
              ? 'Mở trang đặt lịch cho khách ở mục Đồng bộ nhiều máy phía trên. Cọc chống bỏ hẹn và gửi Zalo tự động sẽ có sau.'
              : 'Trang đặt lịch cho khách, cọc chống bỏ hẹn và gửi Zalo tự động cần máy chủ Hẹn Đẹp — sẽ bật khi máy chủ sẵn sàng. Hiện tại bạn tạo lịch trong app và gửi xác nhận, nhắc lịch bằng tin nhắn.'}
          </T>
        </Card>
      )}

      <SectionHeader title="Lịch hẹn" />
      <Row between>
        <T v="body" style={{ flex: 1 }}>
          Nghỉ giữa 2 khách
        </T>
        <Stepper
          value={shopSettings.bufferMin}
          min={0}
          max={60}
          step={5}
          onChange={(n) => setSt({ bufferMin: n })}
          format={(n) => `${n} phút`}
        />
      </Row>
      <Row between>
        <T v="body" style={{ flex: 1 }}>
          Bước giờ đặt
        </T>
        <Segmented
          options={[
            { key: '15', label: '15p' },
            { key: '30', label: '30p' },
          ]}
          value={String(shopSettings.slotStepMin) as '15' | '30'}
          onChange={(k) => setSt({ slotStepMin: Number(k) })}
        />
      </Row>

      <SectionHeader title="Nhắc lịch & đánh giá" />
      <ListItem
        title="Nhắc khách trước 24 giờ"
        subtitle="Máy báo bạn đúng giờ, bấm vào để gửi tin nhắc"
        right={<Toggle label="Nhắc 24 giờ" value={shopSettings.remind24h} onChange={(v) => setSt({ remind24h: v })} />}
      />
      <ListItem
        title="Nhắc khách trước 2 giờ"
        right={<Toggle label="Nhắc 2 giờ" value={shopSettings.remind2h} onChange={(v) => setSt({ remind2h: v })} />}
      />
      <ListItem
        title="Xin đánh giá sau khi xong"
        subtitle="Hiện nút gửi tin cảm ơn ở lịch hẹn đã hoàn thành"
        right={<Toggle label="Xin đánh giá" value={shopSettings.askReview} onChange={(v) => setSt({ askReview: v })} />}
      />
      {server ? (
        <ListItem
          title="Yêu cầu cọc với khách từng bỏ hẹn"
          subtitle="Khách bỏ hẹn ≥ 2 lần phải cọc khi đặt qua link"
          right={
            <Toggle
              label="Cọc chống bỏ hẹn"
              value={shopSettings.depositForNoShow}
              onChange={(v) => setSt({ depositForNoShow: v })}
            />
          }
        />
      ) : null}

      <SectionHeader title="Khách VIP" />
      <Row between>
        <T v="body" style={{ flex: 1 }}>
          Từ số lần
        </T>
        <Stepper value={shopSettings.vipVisits} min={1} max={50} onChange={(n) => setSt({ vipVisits: n })} />
      </Row>
      <Row between>
        <T v="body" style={{ flex: 1 }}>
          Hoặc đã chi từ
        </T>
        <Stepper
          value={shopSettings.vipSpend}
          min={500000}
          max={20000000}
          step={500000}
          onChange={(n) => setSt({ vipSpend: n })}
          format={shortMoney}
        />
      </Row>

      <SectionHeader title="Giao diện" />
      <Segmented
        options={[
          { key: 'system', label: 'Theo máy' },
          { key: 'light', label: 'Sáng' },
          { key: 'dark', label: 'Tối' },
        ]}
        value={state.theme}
        onChange={(k) => state.set({ theme: k })}
      />

      <SectionHeader title="Dữ liệu" />
      {pending ? <T v="caption" muted>{`${pending} thay đổi chưa gửi lên máy chủ`}</T> : null}
      <View style={{ gap: 8 }}>
        <Button title="Nạp dữ liệu mẫu" variant="secondary" size="md" onPress={() => setAsk('demo')} />
        <Button title="Xóa toàn bộ dữ liệu tiệm" variant="danger" size="md" onPress={() => setAsk('clear')} />
        <Button
          title="Chuyển sang giao diện khách"
          variant="text"
          size="md"
          icon="repeat"
          onPress={() => {
            useKhach.getState().setMode('khach');
            router.replace('/' as never);
          }}
        />
        <Button title="Đăng xuất" variant="text" size="md" onPress={() => setAsk('logout')} />
      </View>
      <T v="caption" muted center>
        Hẹn Đẹp {Constants.expoConfig?.version}
      </T>

      <ExitAppItem />
      <Dialog
        visible={ask === 'demo'}
        title="Nạp dữ liệu mẫu?"
        body="Thay thợ, dịch vụ, khách và lịch hẹn hiện có bằng dữ liệu mẫu."
        confirm="Nạp"
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          state.loadDemo();
          setAsk(null);
          toast('Đã nạp dữ liệu mẫu');
        }}
      />
      <Dialog
        visible={ask === 'clear'}
        title="Xóa toàn bộ dữ liệu?"
        body="Thợ, dịch vụ, khách, lịch hẹn và chiến dịch trên máy này sẽ bị xóa. Không hoàn tác được."
        confirm="Xóa hết"
        destructive
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          state.clearAll();
          setAsk(null);
          toast('Đã xóa dữ liệu');
        }}
      />
      <Dialog
        visible={ask === 'logout'}
        title="Đăng xuất?"
        body={
          pending
            ? `Còn ${pending} thay đổi chưa gửi. Đăng xuất bây giờ sẽ mất các thay đổi này.`
            : 'Dữ liệu vẫn giữ trên máy chủ.'
        }
        confirm="Đăng xuất"
        destructive={!!pending}
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          setAsk(null);
          state.set({ auth: null });
          router.replace('/auth');
        }}
      />
    </Screen>
  );
}
