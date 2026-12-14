import React, { useState } from 'react';
import { View } from 'react-native';
import {
  Button,
  Card,
  Chip,
  Chips,
  ListItem,
  Row,
  SectionHeader,
  Sheet,
  Stepper,
  T,
  TextField,
  useTheme,
  useToast,
} from '@nam/ui';
import { shortDate, shortMoney, uid } from '@nam/core';
import { customerStats, useHen } from './store';
import { cycleOf, dueAt, giftsOf, stampsOf } from './loyalty';
import { customerLink } from './cloudSync';
import { dueText, openSms } from './messages';
import type { Customer } from './types';

/** Hồ sơ khách · phần thu hút: tem, quà theo mốc, thẻ liệu trình, nhắc làm lại, gửi link riêng. */
export function CustomerLoyalty({ customer }: { customer: Customer }) {
  const { c } = useTheme();
  const toast = useToast();
  const state = useHen();
  const set = state.shop.settings;
  const stats = customerStats(customer.id, state.bookings, state.services);
  const st = stampsOf(stats.visits, customer.bonusStamps ?? 0, set.stampGoal ?? 0);
  const gifts = giftsOf(st.total, set.gifts, customer.giftsTaken);
  const packs = customer.packages ?? [];
  const [sell, setSell] = useState(false);
  const [pk, setPk] = useState({ serviceId: state.services[0]?.id ?? '', total: 10, price: 0 });

  // Dịch vụ làm gần nhất và ngày nên làm lại.
  const last = stats.history.find((b) => b.status === 'completed');
  const lastSvc = last ? state.services.find((s) => s.id === last.serviceIds[0]) : undefined;
  const due = last && lastSvc ? dueAt(last.startAt, cycleOf(lastSvc)) : null;

  const remindDue = async () => {
    if (!customer.phone || !lastSvc) return;
    const link = await customerLink(customer.phone).catch(() => null);
    openSms(customer.phone, dueText(state.shop, customer, lastSvc.name, link?.url)).catch(() =>
      toast('Máy không mở được tin nhắn'),
    );
  };

  return (
    <View style={{ gap: 12 }}>
      {set.stampGoal || gifts.all.length ? (
        <Card>
          <Row between>
            <T v="headline">{set.stampGoal ? `Tem ${st.current}/${st.goal}` : `${st.total} lần`}</T>
            <Row gap={4}>
              <T v="caption" muted>
                Tem tặng
              </T>
              <Stepper
                value={customer.bonusStamps ?? 0}
                min={0}
                max={50}
                onChange={(n) => state.patchCustomer(customer.id, { bonusStamps: n })}
              />
            </Row>
          </Row>
          {st.rewards ? (
            <T
              v="caption"
              color={c.positive}
            >{`Đã đủ tem ${st.rewards} lần${set.stampReward ? `: ${set.stampReward}` : ''}`}</T>
          ) : null}
          {gifts.ready.map((g) => (
            <Row key={g.at} between>
              <T v="caption">{`Quà mốc ${g.at} lần: ${g.label}`}</T>
              <Button
                title="Đã trao"
                size="sm"
                variant="secondary"
                onPress={() => state.patchCustomer(customer.id, { giftsTaken: [...(customer.giftsTaken ?? []), g.at] })}
              />
            </Row>
          ))}
          {gifts.next ? (
            <T v="caption" muted>{`Còn ${gifts.next.at - st.total} lần tới quà ${gifts.next.label}`}</T>
          ) : null}
        </Card>
      ) : null}

      <SectionHeader title="Thẻ liệu trình" action="Bán thẻ" onAction={() => setSell(true)} />
      {packs.length ? (
        packs.map((p) => (
          <ListItem
            key={p.id}
            title={p.name}
            subtitle={`Còn ${p.total - p.used}/${p.total} buổi · bán ${shortDate(new Date(p.soldAt))}${p.expiresAt ? ` · hạn ${shortDate(new Date(p.expiresAt))}` : ''}`}
            right={<T v="caption">{shortMoney(p.price)}</T>}
          />
        ))
      ) : (
        <T v="caption" muted>
          Chưa có thẻ. Thẻ được trừ buổi khi tính tiền.
        </T>
      )}

      {customer.phone && lastSvc && due ? (
        <Card variant="tint">
          <T v="caption">{`${lastSvc.name}: nên làm lại ${shortDate(new Date(due))}${due < Date.now() ? ' (đã tới hạn)' : ''}`}</T>
          <Button title="Nhắn nhắc làm lại" size="sm" icon="message-circle" onPress={remindDue} />
        </Card>
      ) : null}

      <Sheet
        visible={sell}
        onClose={() => setSell(false)}
        title="Bán thẻ liệu trình"
        footer={
          <Button
            title="Lưu thẻ"
            full
            disabled={!pk.serviceId || pk.total < 2}
            onPress={() => {
              const sv = state.services.find((s) => s.id === pk.serviceId);
              state.patchCustomer(customer.id, {
                packages: [
                  ...packs,
                  {
                    id: uid(),
                    name: `${sv?.name ?? 'Dịch vụ'} ${pk.total} buổi`,
                    serviceId: pk.serviceId,
                    total: pk.total,
                    used: 0,
                    price: pk.price,
                    soldAt: Date.now(),
                    expiresAt: Date.now() + 365 * 86400000,
                  },
                ],
              });
              setSell(false);
              toast('Đã lưu thẻ liệu trình', { tone: 'success' });
            }}
          />
        }
      >
        <View style={{ gap: 12 }}>
          <Chips>
            {state.services.map((s) => (
              <Chip
                key={s.id}
                label={s.name}
                selected={pk.serviceId === s.id}
                onPress={() => setPk({ ...pk, serviceId: s.id })}
              />
            ))}
          </Chips>
          <Row between>
            <T>Số buổi</T>
            <Stepper
              value={pk.total}
              min={2}
              max={50}
              onChange={(n) => setPk({ ...pk, total: n })}
              format={(n) => `${n} buổi`}
            />
          </Row>
          <TextField
            label="Giá thẻ (đồng)"
            keyboardType="number-pad"
            value={pk.price ? String(pk.price) : ''}
            onChangeText={(v) => setPk({ ...pk, price: Number(v.replace(/\D/g, '')) || 0 })}
          />
          <T v="caption" muted>
            Thẻ có hạn 12 tháng. Khách xem số buổi còn lại trong app.
          </T>
        </View>
      </Sheet>
    </View>
  );
}
