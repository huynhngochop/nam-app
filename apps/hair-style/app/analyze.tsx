import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, EmptyState, Icon, Row, Screen, T, useTheme } from '@nam/ui';
import { runAnalysis, STEP_NAMES, type AnalysisStep } from '../src/analysis';
import { visionMessage } from '../src/vision';
import { pickFromLibrary } from '../src/pick';
import { goBack } from '../src/nav';

const STEPS = Object.keys(STEP_NAMES) as AnalysisStep[];

/** Phân tích ảnh (1 đến 2 giây trên máy): hiện từng bước. Không đặt quảng cáo ở màn này. */
export default function Analyze() {
  const { uri } = useLocalSearchParams<{ uri?: string }>();
  const { c } = useTheme();
  const [step, setStep] = useState(0);
  const [fail, setFail] = useState<string | null>(null);

  useEffect(() => {
    if (!uri) return;
    let alive = true;
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 450);
    runAnalysis(uri)
      .then((r) => {
        if (!alive) return;
        if (r.ok) router.replace({ pathname: '/result', params: { w: r.warnings.join('\n') } });
        else setFail(r.message);
      })
      .catch((e: unknown) => alive && setFail(visionMessage(e)))
      .finally(() => clearInterval(timer));
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [uri]);

  if (!uri || fail) {
    return (
      <Screen>
        <View style={{ paddingTop: 16 }}>
          <Button title="Quay lại" icon="arrow-left" variant="text" onPress={() => goBack()} />
        </View>
        <EmptyState
          icon={fail ? 'alert-circle' : 'image'}
          title={fail ? 'Chưa phân tích được' : 'Chưa có ảnh'}
          body={fail ?? 'Chụp hoặc chọn một ảnh chân dung nhìn thẳng để bắt đầu.'}
        />
        <Button
          title="Chụp ảnh"
          icon="camera"
          full
          onPress={() => router.replace({ pathname: '/live', params: { mode: 'photo' } })}
        />
        <Button title="Chọn ảnh khác" icon="image" variant="secondary" full onPress={() => void pickFromLibrary()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 20, paddingTop: 48 }}>
        <Image source={{ uri }} style={{ width: 180, height: 220, borderRadius: 24 }} resizeMode="cover" />
        <T v="title" center accessibilityRole="header">
          Đang xem khuôn mặt và mái tóc
        </T>
        <View style={{ gap: 12, alignSelf: 'stretch', paddingHorizontal: 24 }}>
          {STEPS.map((s, i) => (
            <Row key={s} gap={12}>
              {i < step ? (
                <Icon name="check-circle" size={20} color={c.positive} />
              ) : i === step ? (
                <ActivityIndicator size="small" color={c.a} />
              ) : (
                <Icon name="circle" size={20} color={c.line} />
              )}
              <T v="body" muted={i > step}>
                {STEP_NAMES[s]}
              </T>
            </Row>
          ))}
        </View>
        <T v="caption" muted center>
          Mọi bước chạy trên máy, ảnh không gửi đi đâu.
        </T>
      </View>
    </Screen>
  );
}
