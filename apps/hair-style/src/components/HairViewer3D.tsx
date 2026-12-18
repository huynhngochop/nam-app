import React from 'react';
import { View, type ViewStyle } from 'react-native';
import { requireNativeViewManager } from 'expo-modules-core';
import { visionReady } from '../vision';

type Props = {
  /** Đường dẫn file:// của hình khối tóc và texture; null: chỉ hiện đầu mẫu. */
  hair: { mesh: string; texture: string } | null;
  /** Màu nhuộm #rrggbb; null: màu của texture. */
  color: string | null;
  strength: number;
  /** Màu nền #rrggbb theo giao diện sáng, tối. */
  background: string;
  autoRotate: boolean;
  onLoad?: () => void;
  onLoadError?: (e: { nativeEvent: { message: string } }) => void;
  style?: ViewStyle;
};

let NativeView: React.ComponentType<Props> | null = null;
function nativeView() {
  if (!NativeView && visionReady) NativeView = requireNativeViewManager('HairViewer');
  return NativeView;
}

/**
 * Xem tóc 3D trên đầu mẫu: kéo để xoay 360 độ, chụm hai ngón để phóng to. Vẽ bằng OpenGL ES 3 trong module
 * hair-vision (Viewer3D.kt), chỉ vẽ lại khi có thay đổi nên không tốn pin lúc đứng yên.
 */
export function HairViewer3D(props: Props) {
  const V = nativeView();
  if (!V) return <View style={[{ backgroundColor: props.background }, props.style]} />;
  return <V {...props} />;
}
