import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import {
  Badge,
  Button,
  Card,
  Grid,
  Icon,
  ListItem,
  Row,
  Screen,
  SearchField,
  SectionHeader,
  T,
  useTheme,
} from '@nam/ui';
import { hhmm } from '@nam/core';
import { KIND_LABEL, useEvents } from '../../src/events';
import { applyAsk, parseAsk } from '../../src/lib/ask';
import { buildDigest, polishDigest, type Digest } from '../../src/lib/digest';
import { securityReport } from '../../src/lib/security';
import { getCredential } from '../../src/secure';
import { useMN } from '../../src/store';
import type { Credential } from '../../src/types';
import { HeroCard, IconTile, useTones } from '../../src/ui/kit';

const EXAMPLES = ['Hôm nay ai đến nhà?', 'Xe vào sân đêm qua', 'Gói hàng tuần này', 'Cổng lúc 7 giờ sáng nay'];

export default function Assistant() {
  const { c } = useTheme();
  const cams = useMN((s) => s.cameras);
  const appLock = useMN((s) => s.appLock);
  const events = useEvents((s) => s.events);
  const [q, setQ] = useState('');
  const [digest, setDigest] = useState<Digest | null>(null);
  const [creds, setCreds] = useState<Record<string, Credential | null>>({});

  useEffect(() => {
    const local = buildDigest(events, cams);
    setDigest(local);
    let on = true;
    polishDigest(local, cams).then((d) => on && setDigest(d));
    return () => {
      on = false;
    };
    // Chỉ tính lại khi số sự kiện đổi, không mỗi lần render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events.length, cams.length]);

  useEffect(() => {
    let on = true;
    Promise.all(cams.map(async (x) => [x.id, await getCredential(x.id)] as const)).then((list) => {
      if (on) setCreds(Object.fromEntries(list));
    });
    return () => {
      on = false;
    };
  }, [cams]);

  const filter = useMemo(() => (q.trim() ? parseAsk(q, cams) : null), [q, cams]);
  const results = useMemo(() => (filter ? applyAsk(events, filter).slice(0, 50) : []), [filter, events]);
  const report = useMemo(() => securityReport({ cams, creds, events, appLock }), [cams, creds, events, appLock]);
  const tones = useTones();
  const name = (id: string) => cams.find((x) => x.id === id)?.name ?? 'Camera đã xoá';

  return (
    <Screen scroll>
      <T v="title" accessibilityRole="header" style={{ paddingTop: 8 }}>
        Trợ lý AI
      </T>
      <SearchField value={q} onChangeText={setQ} placeholder="Hôm nay có ai đến nhà không?" />
      {!q ? (
        <Row wrap>
          {EXAMPLES.map((e) => (
            <Button key={e} title={e} size="sm" variant="secondary" onPress={() => setQ(e)} />
          ))}
        </Row>
      ) : null}
      {filter ? (
        <Card>
          <T v="caption" muted>
            {filter.summary}
          </T>
          <T v="headline">{results.length ? `${results.length} sự kiện` : 'Không có sự kiện nào khớp'}</T>
          {results.slice(0, 20).map((e) => (
            <ListItem
              key={e.id}
              title={`${KIND_LABEL[e.kind]} · ${name(e.camId)}`}
              subtitle={`${new Date(e.at).toLocaleDateString('vi-VN')} ${hhmm(new Date(e.at))}${e.label ? ` · ${e.label}` : ''}`}
              onPress={() => router.push({ pathname: '/(tabs)/playback', params: { cam: e.camId } })}
              chevron
            />
          ))}
        </Card>
      ) : null}

      {digest && cams.length ? (
        <HeroCard>
          <Row between>
            <T v="headline">Tóm tắt đêm qua</T>
            <T v="caption" style={{ color: tones.heroSub }}>
              {hhmm(new Date(digest.from))} – {hhmm(new Date(digest.to))}
            </T>
          </Row>
          <T>{digest.text}</T>
          <Row>
            {(['person', 'vehicle', 'package', 'tamper'] as const).map((k) => (
              <View
                key={k}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  paddingVertical: 8,
                  borderRadius: 12,
                  backgroundColor: tones.heroInset,
                }}
              >
                <T v="title" style={{ fontSize: 18, lineHeight: 24 }}>
                  {digest.counts[k] ?? 0}
                </T>
                <T v="micro" style={{ color: tones.heroSub }}>
                  {KIND_LABEL[k]}
                </T>
              </View>
            ))}
          </Row>
          {digest.highlights[0] ? (
            <Button
              title="Xem lại sự kiện chính"
              icon="play"
              full
              onPress={() => router.push({ pathname: '/(tabs)/playback', params: { cam: digest.highlights[0].camId } })}
            />
          ) : null}
          {digest.ai ? <Badge label="Viết bằng AI" tone="accent" /> : null}
        </HeroCard>
      ) : null}

      {cams.length ? (
        <Card onPress={() => router.push('/security')} accessibilityLabel={`Điểm an ninh ${report.score} trên 100`}>
          <Row>
            <View
              style={{
                width: 56,
                height: 56,
                borderRadius: 28,
                borderWidth: 5,
                borderColor: report.score >= 80 ? c.positive : report.score >= 50 ? c.warning : c.negative,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <T v="headline">{report.score}</T>
            </View>
            <View style={{ flex: 1 }}>
              <T v="headline">Điểm an ninh nhà bạn</T>
              <T v="caption" muted numberOfLines={2}>
                {report.issues.length
                  ? report.issues
                      .slice(0, 2)
                      .map((i) => i.title)
                      .join(' · ')
                  : 'Không có việc gì cần làm'}
              </T>
            </View>
            <Icon name="chevron-right" />
          </Row>
        </Card>
      ) : null}

      <SectionHeader title="Tính năng thông minh" />
      <Grid min={2}>
        <Feature
          icon="smartphone"
          title="Chế độ Hub"
          body="Điện thoại cũ ở nhà theo dõi camera 24/7"
          onPress={() => router.push('/hub')}
        />
        <Feature
          icon="users"
          title="Chia sẻ gia đình"
          body="Cả nhà cùng xem, mã hoá đầu-cuối"
          onPress={() => router.push('/sites')}
        />
        <Feature
          icon="shield"
          title="Chế độ an ninh"
          body="Ở nhà, vắng nhà, đi ngủ: báo khác nhau"
          onPress={() => router.push('/(tabs)/settings')}
        />
        <Feature
          icon="image"
          title="Ảnh và video đã lưu"
          body="Ảnh chụp, video ghi từ camera"
          onPress={() => router.push('/library')}
        />
      </Grid>
    </Screen>
  );
}

function Feature({
  icon,
  title,
  body,
  onPress,
}: {
  icon: React.ComponentProps<typeof Icon>['name'];
  title: string;
  body: string;
  onPress: () => void;
}) {
  return (
    <Card onPress={onPress} accessibilityLabel={title}>
      <IconTile icon={icon} size={36} />
      <T v="headline">{title}</T>
      <T v="caption" muted>
        {body}
      </T>
    </Card>
  );
}
