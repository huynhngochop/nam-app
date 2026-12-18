import { requireNativeViewManager } from 'expo-modules-core';
import React, { forwardRef, useImperativeHandle, useRef, type ComponentType } from 'react';
import { View, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import type { CamError, CamStatus } from '../types';

export type CamStateEvent = { state: CamStatus; code?: CamError | null; message?: string | null };
export type Snapshot = { uri: string; width: number; height: number };

export type CamViewProps = ViewProps & {
  /** URL đầy đủ (đã ghép tài khoản). */
  url?: string | null;
  /** false = giải phóng trình phát (ô ra khỏi màn hình, app chạy nền, vượt giới hạn bộ giải mã). */
  active: boolean;
  muted?: boolean;
  /** Ép RTP qua TCP. */
  tcp?: boolean;
  /** TextureView: cho phép phóng to (dùng ở màn xem một camera). */
  texture?: boolean;
  fit?: 'contain' | 'cover';
  zoom?: number;
  panX?: number;
  panY?: number;
  /** Đổi số này để kết nối lại. */
  retryKey?: number;
  onCamState?: (e: CamStateEvent) => void;
  onCamSize?: (e: { width: number; height: number }) => void;
};

export type CamViewHandle = { snapshot: (maxWidth?: number, quality?: number) => Promise<Snapshot> };

type NativeProps = Omit<CamViewProps, 'onCamState' | 'onCamSize'> & {
  onCamState?: (e: NativeSyntheticEvent<CamStateEvent>) => void;
  onCamSize?: (e: NativeSyntheticEvent<{ width: number; height: number }>) => void;
};
type NativeRef = { snapshot: (maxWidth: number, quality: number) => Promise<Snapshot> };

type NativeComp = ComponentType<NativeProps & { ref?: React.Ref<NativeRef> }>;
let Native: NativeComp | null = null;
try {
  Native = requireNativeViewManager<NativeProps>('CamKit') as unknown as NativeComp;
} catch {
  Native = null;
}
export const nativeViewAvailable = !!Native;

/** Ô video gốc. Không có module native thì là ô đen (app vẫn chạy trên web / Expo Go). */
export const CamView = forwardRef<CamViewHandle, CamViewProps>(function CamView(
  { onCamState, onCamSize, ...props },
  ref,
) {
  const inner = useRef<NativeRef>(null);
  useImperativeHandle(ref, () => ({
    snapshot: (maxWidth = 0, quality = 85) => {
      if (!inner.current) return Promise.reject(new Error('Chưa có hình để chụp'));
      return inner.current.snapshot(maxWidth, quality);
    },
  }));
  if (!Native) return <View {...props} style={[{ backgroundColor: '#000' }, props.style]} />;
  const N = Native;
  return (
    <N
      ref={inner}
      {...props}
      url={props.url ?? null}
      muted={props.muted ?? true}
      tcp={props.tcp ?? false}
      texture={props.texture ?? false}
      fit={props.fit ?? 'contain'}
      zoom={props.zoom ?? 1}
      panX={props.panX ?? 0}
      panY={props.panY ?? 0}
      retryKey={props.retryKey ?? 0}
      onCamState={onCamState ? (e: NativeSyntheticEvent<CamStateEvent>) => onCamState(e.nativeEvent) : undefined}
      onCamSize={
        onCamSize ? (e: NativeSyntheticEvent<{ width: number; height: number }>) => onCamSize(e.nativeEvent) : undefined
      }
    />
  );
});
