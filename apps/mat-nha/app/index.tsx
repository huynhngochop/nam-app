import React from 'react';
import { Redirect } from 'expo-router';
import { useMN } from '../src/store';

/** Lần đầu: giới thiệu ngắn + xin quyền thông báo → lưới camera. */
export default function Index() {
  const onboarded = useMN((s) => s.onboarded);
  return <Redirect href={onboarded ? '/(tabs)/live' : '/onboarding'} />;
}
