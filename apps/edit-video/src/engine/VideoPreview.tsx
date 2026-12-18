import { requireNativeViewManager } from 'expo-modules-core';
import { type ComponentType } from 'react';
import { View, type ViewProps } from 'react-native';

/**
 * Khung xem trước. Hiện hình của trình phát chung (preview.load / play / seek trong index.ts).
 * Mỗi lúc chỉ nên có một <VideoPreview /> trên màn hình. Không có module native thì là một View đen.
 */
let NativePreview: ComponentType<ViewProps> | null = null;
try {
  NativePreview = requireNativeViewManager<ViewProps>('VideoEngine');
} catch {
  NativePreview = null;
}

export function VideoPreview(props: ViewProps) {
  if (!NativePreview) return <View {...props} style={[{ backgroundColor: '#000' }, props.style]} />;
  return <NativePreview {...props} />;
}
