import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppBar, Banner, Button, Chip, Chips, Screen, T, TextField } from '@nam/ui';
import { NOTE_MAX, REPORT_REASONS, makeReport, submitReport, type ReportReason } from '../../src/ai/report';
import { goBack } from '../../src/ai/ui';
import { ai } from '../../src/i18n/ai';

/** Báo cáo nội dung AI: chọn lý do, ghi chú tuỳ ý. Lưu vào hàng chờ trên máy, gửi khi có máy chủ. Không gửi ảnh. */
export default function Report() {
  const { tool } = useLocalSearchParams<{ tool?: string }>();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);

  const send = useCallback(() => {
    const r = makeReport(tool, reason ?? undefined, note, Date.now());
    if (!r) return;
    submitReport(r);
    setSent(true);
  }, [tool, reason, note]);

  return (
    <Screen
      scroll
      footer={
        sent ? (
          <Button title={ai.report.done} onPress={goBack} />
        ) : (
          <Button title={ai.report.send} icon="send" onPress={send} disabled={!reason} />
        )
      }
    >
      <AppBar title={ai.report.title} onBack={goBack} />
      {sent ? (
        <>
          <Banner tone="ok" icon="check-circle" text={ai.report.stored} />
          <T muted>{ai.report.outside}</T>
        </>
      ) : (
        <>
          <T muted>{ai.report.intro}</T>
          <View style={{ gap: 8 }}>
            <T v="headline">{ai.report.reason}</T>
            <Chips>
              {REPORT_REASONS.map((r) => (
                <Chip key={r} label={ai.report.reasons[r]} selected={reason === r} onPress={() => setReason(r)} />
              ))}
            </Chips>
          </View>
          <TextField label={ai.report.note} value={note} onChangeText={setNote} multiline maxLength={NOTE_MAX} />
        </>
      )}
    </Screen>
  );
}
