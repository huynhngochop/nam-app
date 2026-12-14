import React from 'react';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { T, useTheme } from '@nam/ui';
import { vnd } from '@nam/core';
import { BANKS, vietQr } from './loyalty';
import type { Bank } from './types';

/** Mã VietQR: mọi app ngân hàng quét được, điền sẵn số tiền và nội dung. Tạo ngay trên máy, không gọi dịch vụ ngoài. */
export function BankQr({
  bank,
  amount,
  info,
  size = 200,
}: {
  bank: Bank;
  amount?: number;
  info?: string;
  size?: number;
}) {
  const { c } = useTheme();
  const name = BANKS.find((b) => b.bin === bank.bin)?.name ?? 'Ngân hàng';
  return (
    <View style={{ alignItems: 'center', gap: 6, paddingVertical: 8 }}>
      <View style={{ padding: 10, backgroundColor: '#ffffff', borderRadius: 12 }}>
        <QRCode value={vietQr(bank, amount, info)} size={size} color="#000000" backgroundColor="#ffffff" />
      </View>
      <T v="headline">{bank.holder}</T>
      <T v="caption" muted>{`${name} · ${bank.account}`}</T>
      {amount ? (
        <T v="title" color={c.a}>
          {vnd(amount)}
        </T>
      ) : null}
      {info ? <T v="caption" muted>{`Nội dung: ${info}`}</T> : null}
    </View>
  );
}
