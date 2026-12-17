import React from 'react';
import { Redirect } from 'expo-router';
import { hasConsent, useKL } from '../src/store';

/** Lần đầu (hoặc khi điều khoản đổi phiên bản): màn Đồng ý điều khoản; sau đó vào Hôm nay. */
export default function Index() {
  const agreed = useKL(hasConsent);
  return <Redirect href={agreed ? '/(tabs)/today' : '/consent'} />;
}
