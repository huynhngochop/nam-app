import React from 'react';
import { Redirect } from 'expo-router';
import { useHair } from '../src/store';

/** Lần đầu: giới thiệu ngắn (bỏ qua được) → tab Thử tóc. */
export default function Index() {
  const onboarded = useHair((s) => s.onboarded);
  return <Redirect href={onboarded ? '/(tabs)/try' : '/onboarding'} />;
}
