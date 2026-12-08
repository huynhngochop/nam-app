/**
 * Ghi âm giọng bé cho Mic Dũng Cảm và "Bé nói theo": m4a mono 16 kHz, 32 kbps (≈ 4 KB/giây), chỉ lưu trong máy.
 * Đo độ to (metering) để hiện thanh "Thì thầm → Giọng sư tử".
 */
import { useCallback, useRef, useState } from 'react';
import {
  AudioModule,
  AudioQuality,
  IOSOutputFormat,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';

const VOICE: RecordingOptions = {
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  isMeteringEnabled: true,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.MEDIUM },
  web: { mimeType: 'audio/webm', bitsPerSecond: 32000 },
};

export function useVoiceRecorder() {
  const recorder = useAudioRecorder(VOICE);
  const state = useAudioRecorderState(recorder, 200);
  const [denied, setDenied] = useState(false);
  const busy = useRef(false);

  const start = useCallback(async () => {
    const r = await AudioModule.requestRecordingPermissionsAsync();
    if (!r.granted) {
      setDenied(true);
      return false;
    }
    setDenied(false);
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    return true;
  }, [recorder]);

  /** Dừng, trả về file (null nếu quá ngắn). */
  const stop = useCallback(async (): Promise<string | null> => {
    if (busy.current) return null;
    busy.current = true;
    try {
      const ms = state.durationMillis ?? 0;
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      return ms >= 600 ? recorder.uri : null;
    } finally {
      busy.current = false;
    }
  }, [recorder, state.durationMillis]);

  // metering: dBFS từ -160 (im) đến 0 (rất to) → 0..1
  const db = state.metering ?? -160;
  const level = Math.max(0, Math.min(1, (db + 55) / 50));

  return {
    isRecording: !!state.isRecording,
    seconds: Math.floor((state.durationMillis ?? 0) / 1000),
    level,
    denied,
    start,
    stop,
  };
}

/** Phát lại một file ghi âm. */
export function useClipPlayer(uri: string | null) {
  const player = useAudioPlayer(uri ? { uri } : null);
  return {
    play: () => {
      if (!uri) return;
      player.seekTo(0);
      player.play();
    },
  };
}
