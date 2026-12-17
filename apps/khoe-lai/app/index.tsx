import React from 'react';
import { Redirect } from 'expo-router';
import { hasConsent, useKL } from '../src/store';

/** Lần đầu (hoặc khi điều khoản đổi phiên bản): Đồng ý điều khoản → chọn vùng đau, bệnh, giờ nhắc → Hôm nay. */
export default function Index() {
  const agreed = useKL(hasConsent);
  const onboarded = useKL((s) => s.onboarded);
  return <Redirect href={!agreed ? '/consent' : onboarded ? '/(tabs)/today' : '/onboarding'} />;
}
