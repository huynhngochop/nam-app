/**
 * Thu giọng lồng tiếng (E4). Chỉ xin quyền micro khi người dùng bấm "Thu"; trước đó màn đã nói rõ để làm gì.
 * Bản thu là file .m4a trong bộ nhớ riêng của app, không gửi đi đâu, chèn vào dự án thành rãnh âm thanh 'voice'
 * tại chỗ bắt đầu thu. Video phát cùng lúc (tuỳ chọn) để người dùng nói khớp hình.
 *
 * Bộ thu tạo bằng tay (không dùng `useAudioRecorder`) để tự quyết lúc giải phóng: đóng bảng giữa chừng vẫn dừng
 * thu cho xong file rồi mới giải phóng, không mất bản thu.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import {
  AudioModule,
  RecordingPresets,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioRecorder,
} from 'expo-audio';
import { Button, ListItem, T, Toggle, radius, useTheme } from '@nam/ui';
import { uid } from '@nam/core';
import { engineAvailable, probe } from '../../engine';
import type { Project } from '../../engine/types';
import { addVoiceAudio } from '../../editor/ops-round3';
import { usePlayhead } from '../../editor/playhead';
import { VOICE_COUNTDOWN_S, fmtClock, keepRecording, voiceTitle, voiceWindow } from '../../editor/voiceover';
import { keepFile } from '../media';
import { editor3 as e3 } from '../../i18n/editor3';
import type { Apply } from './sheets';

export type PlaybackControl = { toggle: () => void; pause: () => void };

type Phase = 'idle' | 'asking' | 'denied' | 'countdown' | 'recording' | 'saving';

/** Giọng nói: một kênh, AAC 96 kbps (đủ rõ, file nhỏ hơn bản stereo 128 kbps của mẫu có sẵn). */
function recorderOptions() {
  const p = RecordingPresets.HIGH_QUALITY;
  const common = {
    extension: '.m4a',
    sampleRate: 44100,
    numberOfChannels: 1,
    bitRate: 96000,
    isMeteringEnabled: true,
  };
  // Native nhận tuỳ chọn đã gộp theo nền tảng (như createRecordingOptions của expo-audio).
  return { ...common, ...(Platform.OS === 'ios' ? p.ios : p.android) } as unknown as ConstructorParameters<
    typeof AudioModule.AudioRecorder
  >[0];
}

/** Mức micro (dB, khoảng −60..0) thành 0..1 để vẽ thanh mức. */
const level = (db: number | undefined) => (db == null ? 0 : Math.max(0, Math.min(1, (db + 60) / 60)));

export function VoiceOverBody({
  project,
  timeMs,
  apply,
  toast,
  playback,
  onAdded,
}: {
  project: Project;
  timeMs: number;
  apply: Apply;
  toast: (s: string) => void;
  playback?: PlaybackControl;
  onAdded: (audioId: string) => void;
}) {
  const { c } = useTheme();
  const [phase, setPhase] = useState<Phase>('idle');
  const [count, setCount] = useState(VOICE_COUNTDOWN_S);
  const [elapsed, setElapsed] = useState(0);
  const [meter, setMeter] = useState(0);
  const [withVideo, setWithVideo] = useState(true);
  const [canAskAgain, setCanAskAgain] = useState(true);

  const rec = useRef<AudioRecorder | null>(null);
  const timers = useRef<ReturnType<typeof setInterval>[]>([]);
  const win = useRef<{ startMs: number; maxMs: number } | null>(null);
  const alive = useRef(true);
  const phaseRef = useRef<Phase>('idle');
  phaseRef.current = phase;

  const clearTimers = () => {
    timers.current.forEach(clearInterval);
    timers.current = [];
  };

  const release = () => {
    const r = rec.current;
    rec.current = null;
    try {
      r?.release();
    } catch {
      // đã giải phóng
    }
    void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
  };

  /** Dừng thu; `save` = chèn bản thu vào dự án. Gọi được cả sau khi bảng đã đóng. */
  const finishing = useRef(false);
  const finish = async (save: boolean) => {
    clearTimers();
    // Bấm Dừng hai lần, hay hết giờ đúng lúc bấm: chỉ dừng một lần.
    if (finishing.current) return;
    finishing.current = true;
    try {
      await stopAndSave(save);
    } finally {
      finishing.current = false;
    }
  };
  const stopAndSave = async (save: boolean) => {
    const r = rec.current;
    const w = win.current;
    if (alive.current) setPhase(save ? 'saving' : 'idle');
    playback?.pause();
    if (!r) return;
    let dur = 0;
    try {
      dur = r.getStatus().durationMillis;
      if (r.isRecording) await r.stop();
      dur = Math.max(dur, r.getStatus().durationMillis);
    } catch {
      // bộ thu lỗi: bỏ bản thu
      save = false;
    }
    const uri = r.uri;
    release();
    if (w) usePlayhead.getState().seek(w.startMs, 'jump');
    if (!save) return;
    if (!uri || !keepRecording(dur)) {
      toast(e3.voice.tooShort);
    } else {
      const id = uid();
      const kept = keepFile(uri, 'voice.m4a');
      // Bộ thu báo cả độ trễ lúc bắt đầu: lấy độ dài thật của file để điểm cắt không vượt file.
      const real = engineAvailable
        ? await probe(kept).then(
            (r) => r.durationMs,
            () => 0,
          )
        : 0;
      const len = Math.min(real > 0 ? Math.min(dur, real) : dur, w?.maxMs ?? dur);
      apply((p, now) =>
        addVoiceAudio(p, id, { uri: kept, durationMs: len, title: voiceTitle(p) }, w?.startMs ?? 0, now),
      );
      toast(e3.voice.added);
      if (alive.current) onAdded(id);
    }
    if (alive.current) setPhase('idle');
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;

  // Đóng bảng hay rời màn khi đang thu: vẫn lưu bản thu; đang đếm ngược thì huỷ.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const ph = phaseRef.current;
      if (ph === 'recording') void finishRef.current(true);
      else if (ph === 'countdown') void finishRef.current(false);
      else if (ph !== 'saving') release();
    };
  }, []);

  const beginRecording = () => {
    const r = rec.current;
    const w = win.current;
    if (!r || !w) return;
    usePlayhead.getState().seek(w.startMs, 'jump');
    r.record();
    setElapsed(0);
    setPhase('recording');
    if (withVideo && playback && !usePlayhead.getState().playing) playback.toggle();
    const t = setInterval(() => {
      const cur = rec.current;
      if (!cur) return;
      const s = cur.getStatus();
      setElapsed(s.durationMillis);
      setMeter(level(s.metering));
      if (s.durationMillis >= w.maxMs) void finishRef.current(true);
    }, 150);
    timers.current.push(t);
  };

  const start = async () => {
    const w = voiceWindow(project, timeMs);
    if (!w || phase !== 'idle') return;
    win.current = w;
    playback?.pause();
    setPhase('asking');
    try {
      let perm = await getRecordingPermissionsAsync();
      if (!perm.granted && perm.canAskAgain) perm = await requestRecordingPermissionsAsync();
      if (!alive.current) return;
      if (!perm.granted) {
        setCanAskAgain(perm.canAskAgain);
        setPhase('denied');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      // AudioModule là đối tượng native, không phải namespace của ES module.
      // eslint-disable-next-line import/namespace
      const r = new AudioModule.AudioRecorder(recorderOptions());
      rec.current = r;
      await r.prepareToRecordAsync();
      if (!alive.current) {
        release();
        return;
      }
    } catch {
      release();
      if (alive.current) {
        toast(e3.voice.fail);
        setPhase('idle');
      }
      return;
    }
    let n = VOICE_COUNTDOWN_S;
    setCount(n);
    setPhase('countdown');
    const t = setInterval(() => {
      n -= 1;
      if (n > 0) {
        setCount(n);
        return;
      }
      clearTimers();
      beginRecording();
    }, 1000);
    timers.current.push(t);
  };

  const empty = !project.main.length;
  const w = voiceWindow(project, timeMs);

  if (phase === 'denied') {
    return (
      <View style={{ gap: 12 }}>
        <T>{e3.voice.denied}</T>
        {canAskAgain ? (
          <Button title={e3.voice.retry} icon="mic" onPress={() => setPhase('idle')} />
        ) : (
          <Button title={e3.voice.openSettings} icon="settings" onPress={() => void Linking.openSettings()} />
        )}
        <Button title={e3.voice.back} variant="secondary" onPress={() => setPhase('idle')} />
      </View>
    );
  }

  const recording = phase === 'recording';
  return (
    <View style={{ gap: 12 }}>
      <T v="caption" muted>
        {e3.voice.hint}
      </T>
      <T v="caption" muted>
        {e3.voice.privacy}
      </T>
      {phase === 'countdown' || recording ? (
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 8 }}>
          <T v="display" accessibilityLiveRegion="polite">
            {phase === 'countdown' ? String(count) : fmtClock(elapsed)}
          </T>
          {recording ? (
            <>
              <View
                style={{ width: '100%', height: 8, borderRadius: radius.pill, backgroundColor: c.surface2 }}
                accessibilityLabel={e3.voice.level}
              >
                <View
                  style={{
                    width: `${Math.round(meter * 100)}%`,
                    height: 8,
                    borderRadius: radius.pill,
                    backgroundColor: c.negative,
                  }}
                />
              </View>
              {w ? (
                <T v="caption" muted>
                  {e3.voice.limit(fmtClock(win.current?.maxMs ?? w.maxMs))}
                </T>
              ) : null}
            </>
          ) : (
            <T v="caption" muted>
              {e3.voice.getReady}
            </T>
          )}
        </View>
      ) : (
        <>
          {playback ? (
            <ListItem
              title={e3.voice.withVideo}
              subtitle={e3.voice.headphones}
              divider={false}
              right={<Toggle label={e3.voice.withVideo} value={withVideo} onChange={setWithVideo} />}
            />
          ) : null}
          {w ? (
            <T v="caption" muted>
              {e3.voice.from(fmtClock(w.startMs))}
            </T>
          ) : null}
        </>
      )}
      {recording ? (
        <Button title={e3.voice.stop} icon="square" color={c.negative} onPress={() => void finish(true)} />
      ) : phase === 'countdown' ? (
        <Button title={e3.voice.cancel} variant="secondary" onPress={() => void finish(false)} />
      ) : (
        <Button
          title={e3.voice.record}
          icon="mic"
          onPress={() => void start()}
          loading={phase === 'asking' || phase === 'saving'}
          disabled={empty || !w}
        />
      )}
    </View>
  );
}
