import { useCallback, useState } from 'react';
import {
  AudioModule,
  AudioQuality,
  IOSOutputFormat,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingOptions,
} from 'expo-audio';

/** Ghi giọng người học: m4a mono 16 kHz, 32 kbps (~4 KB/giây). File chỉ lưu trên máy. */
const VOICE: RecordingOptions = {
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.MEDIUM },
  web: { mimeType: 'audio/webm', bitsPerSecond: 32000 },
};

/** Quyền micro chỉ xin khi người học bấm ghi âm lần đầu. Bị từ chối thì app vẫn học được. */
export function useVoiceRecorder() {
  const recorder = useAudioRecorder(VOICE);
  const state = useAudioRecorderState(recorder, 500);
  const [denied, setDenied] = useState(false);
  const [uri, setUri] = useState<string | null>(null);

  const start = useCallback(async () => {
    const p = await AudioModule.requestRecordingPermissionsAsync();
    if (!p.granted) {
      setDenied(true);
      return false;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setUri(null);
    return true;
  }, [recorder]);

  const stop = useCallback(async () => {
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    setUri(recorder.uri);
    return recorder.uri;
  }, [recorder]);

  return { isRecording: state.isRecording as boolean, denied, uri, start, stop, reset: () => setUri(null) };
}
