import React, { useState } from 'react';
import { Paywall, useToast } from '@nam/ui';
import { buy, getPrice, PURCHASE_MESSAGES, restorePurchases, track } from '@nam/core';
import { goBack } from '../src/hooks';
import { useMN } from '../src/store';

/** Mắt Nhà Pro theo năm. Giá lấy từ cửa hàng / cấu hình (PRICE_* để trống, chủ app điền sau). */
export default function Pro() {
  const setPro = useMN((s) => s.setPro);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Paywall
      title="Mắt Nhà Pro"
      benefits={[
        'Không quảng cáo',
        'Tới 32 camera, lưới 16 ô',
        'Nhiều địa điểm: nhà, cửa hàng, kho',
        'AI lọc báo động giả, gắn nhãn người, xe, shipper',

        'Chia sẻ cho cả nhà không giới hạn',
      ]}
      plans={[
        {
          id: 'matnha.pro.year',
          label: 'Theo năm',
          priceKey: 'PRICE_MN_PRO_YEAR',
          price: getPrice('PRICE_MN_PRO_YEAR'),
          tag: 'Tiết kiệm nhất',
        },
        {
          id: 'matnha.pro.month',
          label: 'Theo tháng',
          priceKey: 'PRICE_MN_PRO_MONTH',
          price: getPrice('PRICE_MN_PRO_MONTH'),
        },
      ]}
      busy={busy}
      error={error}
      onClose={() => goBack('/(tabs)/settings')}
      onRestore={async () => {
        const ids = await restorePurchases();
        if (ids.some((i) => i.startsWith('matnha.pro'))) {
          setPro(true);
          toast('Đã khôi phục Pro', { tone: 'success' });
          goBack('/(tabs)/settings');
        } else toast('Không tìm thấy giao dịch cũ');
      }}
      onBuy={async (p) => {
        setBusy(true);
        setError(null);
        track('purchase_started', { productId: p.id });
        const r = await buy(p.id);
        setBusy(false);
        if (r.status === 'success') {
          setPro(true);
          toast(PURCHASE_MESSAGES.success, { tone: 'success' });
          goBack('/(tabs)/settings');
        } else if (r.status !== 'cancelled') {
          setError(`${PURCHASE_MESSAGES[r.status]}${r.code ? ` (Mã: ${r.code})` : ''}`);
        }
      }}
    />
  );
}
