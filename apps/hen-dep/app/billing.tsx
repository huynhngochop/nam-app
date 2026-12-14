import React, { useState } from 'react';
import { router } from 'expo-router';
import { Paywall, useToast } from '@nam/ui';
import { buy, getLimit, getPrice, PURCHASE_MESSAGES, restorePurchases, track } from '@nam/core';
import { useHen } from '../src/store';
import { FREE_UNTIL, YEAR_PRICE } from '../src/types';

const PRODUCT = 'hendep.year';
const YEAR_TEXT = `${YEAR_PRICE.toLocaleString('vi-VN')}đ/năm`;

/**
 * HD-C14 · Gói cho tiệm. Khách dùng miễn phí. Tiệm miễn phí tới hết 31/12/2027; từ 01/01/2028 là gói năm 299.000đ
 * (sản phẩm hendep.year trên Google Play). Trong giai đoạn miễn phí không cho mua để không ai bị trừ tiền sớm.
 */
export default function Billing() {
  const toast = useToast();
  const state = useHen();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const free = Date.now() < FREE_UNTIL;
  const paidUntil = state.plan.paidUntil ? new Date(state.plan.paidUntil).toLocaleDateString('vi-VN') : null;
  const activate = () =>
    state.set({ plan: { ...state.plan, code: 'year', cycle: 'year', paidUntil: Date.now() + 365 * 86400000 } });

  return (
    <Paywall
      title="Gói cho tiệm"
      reason={
        state.plan.code === 'year'
          ? `Tiệm đang dùng gói năm${paidUntil ? `, tới ${paidUntil}` : ''}.`
          : free
            ? `Hẹn Đẹp miễn phí cho tiệm tới hết 31/12/2027. Từ 01/01/2028 là ${YEAR_TEXT}. Khách của tiệm luôn dùng miễn phí.`
            : `Giai đoạn miễn phí đã kết thúc. Gia hạn ${YEAR_TEXT} để tiếp tục nhận lịch và nhắc khách.`
      }
      benefits={[
        'Không giới hạn lịch hẹn, khách và thợ',
        'Trang đặt lịch, link riêng cho từng khách, nhắc lịch',
        'Tem, quà, ưu đãi, giờ vàng, mùa lễ, đánh giá thật',
        `${getLimit('AI_QUOTA_STANDARD', 60)} lượt AI mỗi tháng (đọc bảng giá, soạn ưu đãi)`,
        'Không có quảng cáo trong phần quản lý tiệm',
      ]}
      plans={[
        {
          id: PRODUCT,
          label: 'Gói năm',
          priceKey: 'PRICE_HENDEP_YEAR',
          price: getPrice('PRICE_HENDEP_YEAR') ?? YEAR_TEXT,
          sub: free ? 'Bắt đầu tính phí từ 01/01/2028' : 'Trả một lần mỗi năm',
        },
      ]}
      ctaFor={() => (free ? 'Đang miễn phí' : 'Đăng ký')}
      busy={busy}
      error={error}
      onClose={() => router.back()}
      onRestore={async () => {
        const ids = await restorePurchases();
        if (ids.some((i) => i.startsWith('hendep.'))) {
          activate();
          toast('Đã khôi phục gói', { tone: 'success' });
          router.back();
        } else toast('Không tìm thấy giao dịch cũ');
      }}
      onBuy={async (p) => {
        if (free) {
          toast('Tiệm đang được miễn phí tới hết 2027, chưa cần đăng ký');
          return;
        }
        setBusy(true);
        setError(null);
        track('b2b_purchase_started', { productId: p.id });
        const result = await buy(p.id);
        setBusy(false);
        if (result.status === 'success') {
          activate();
          toast(PURCHASE_MESSAGES.success, { tone: 'success' });
          router.back();
        } else if (result.status !== 'cancelled')
          setError(`${PURCHASE_MESSAGES[result.status]}${result.code ? ` (Mã: ${result.code})` : ''}`);
      }}
    />
  );
}
