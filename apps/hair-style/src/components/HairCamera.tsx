import React, { forwardRef } from 'react';
import { View, type ViewStyle } from 'react-native';
import { requireNativeViewManager } from 'expo-modules-core';
import { visionReady } from '../vision';

export type HairCameraHandle = { takePhoto(): Promise<string> };

type Props = {
  color: string | null;
  strength: number;
  facing: 'front' | 'back';
  active: boolean;
  onReady?: () => void;
  onCameraError?: (e: { nativeEvent: { code: string; message: string } }) => void;
  style?: ViewStyle;
};

// Chỉ nạp view native khi module có trong bản cài (web / Expo Go không có).
let NativeView: React.ComponentType<Props & { ref?: React.Ref<HairCameraHandle> }> | null = null;
function nativeView() {
  if (!NativeView && visionReady) NativeView = requireNativeViewManager('HairVision');
  return NativeView;
}

/** Camera trước/sau, đổi màu tóc từng khung hình bằng mặt nạ tóc MediaPipe (chạy trên máy). */
export const HairCamera = forwardRef<HairCameraHandle, Props>(function HairCamera(props, ref) {
  const V = nativeView();
  if (!V) return <View style={[{ backgroundColor: '#000' }, props.style]} />;
  return <V ref={ref} {...props} />;
});
