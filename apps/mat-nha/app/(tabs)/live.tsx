import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import {
  Badge,
  Chip,
  Chips,
  EmptyState,
  Icon,
  IconButton,
  ListItem,
  Row,
  Screen,
  SectionHeader,
  Segmented,
  Sheet,
  T,
  useTheme,
} from '@nam/ui';
import { relativeTime } from '@nam/core';
import { brandOf } from '../../src/brands';
import { KIND_LABEL, useEvents } from '../../src/events';
import { columnsOf, liveTiles, pagesOf, qualityFor } from '../../src/grid';
import { useAppActive, useCellular, useDecoderBudget } from '../../src/hooks';
import { groupsOf, useMN, useSiteCameras, type GridSize } from '../../src/store';
import { CamTile } from '../../src/ui/CamTile';
import { HeroCard, IconTile, ModeSwitch, useTones } from '../../src/ui/kit';
import { eventsToday, homeStatus, offlineIds } from '../../src/lib/status';

const GRIDS: { key: `${GridSize}`; label: string }[] = [
  { key: '1', label: '1' },
  { key: '4', label: '4' },
  { key: '9', label: '9' },
  { key: '16', label: '16' },
];

const HOT_MS = 60_000;

export default function Live() {
  useKeepAwake();
  const { c } = useTheme();
  const grid = useMN((s) => s.grid);
  const setGrid = useMN((s) => s.setGrid);
  const sites = useMN((s) => s.sites);
  const siteId = useMN((s) => s.siteId);
  const setSite = useMN((s) => s.setSite);
  const group = useMN((s) => s.group);
  const setGroup = useMN((s) => s.setGroup);
  const saver = useMN((s) => s.dataSaver);
  const all = useSiteCameras();
  const events = useEvents((s) => s.events);
  const active = useAppActive();
  const cellular = useCellular();
  const budget = useDecoderBudget();
  const [page, setPage] = useState(0);
  const [pickSite, setPickSite] = useState(false);
  const mode = useMN((s) => s.mode);
  const setMode = useMN((s) => s.setMode);
  const tones = useTones();

  const cams = useMemo(() => (group ? all.filter((x) => x.group === group) : all), [all, group]);
  const groups = useMemo(() => groupsOf(all), [all]);
  const pages = pagesOf(cams.length, grid);
  const pg = Math.min(page, pages - 1);
  const now = Date.now();
  const hot = useMemo(() => {
    const ids = new Set(events.filter((e) => now - e.at < HOT_MS && e.kind !== 'online').map((e) => e.camId));
    return cams.map((x, i) => (ids.has(x.id) ? i : -1)).filter((i) => i >= 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, cams, Math.floor(now / 15_000)]);
  const live = liveTiles({ count: cams.length, grid, page: pg, budget, hot, paused: !active });
  const quality = qualityFor(grid, cellular, saver);
  const cols = columnsOf(grid);
  const onPage = cams.slice(pg * grid, pg * grid + grid);
  const rows: (typeof onPage)[] = [];
  for (let i = 0; i < onPage.length; i += cols) rows.push(onPage.slice(i, i + cols));
  const recent = events.slice(0, 3);
  const site = sites.find((s) => s.id === siteId);
  const offline = cams.length && !live.size && active;
  const status = useMemo(() => {
    const off = offlineIds(events);
    return homeStatus(all.length, all.filter((x) => off.has(x.id)).length, eventsToday(events), mode);
  }, [events, all, mode]);

  return (
    <Screen scroll>
      <Row between style={{ paddingTop: 8 }}>
        <Pressable
          onPress={() => setPickSite(true)}
          accessibilityRole="button"
          accessibilityLabel={`Địa điểm: ${site?.name ?? ''}. Chạm để đổi`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}
        >
          <IconTile icon="eye" solid size={38} />
          <View style={{ flex: 1 }}>
            <T v="title" accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26 }}>
              Mắt Nhà
            </T>
            <Row style={{ gap: 4, alignItems: 'center' }}>
              <T v="caption" muted numberOfLines={1}>
                {site?.name ?? 'Địa điểm'} · {all.length} camera
              </T>
              <Icon name="chevron-down" size={14} color={c.inkMuted} />
            </Row>
          </View>
        </Pressable>
        <Row gap={8}>
          <IconButton icon="search" label="Hỏi camera" onPress={() => router.push('/(tabs)/ai')} />
          <IconButton icon="plus" label="Thêm camera" onPress={() => router.push('/add')} />
        </Row>
      </Row>

      {all.length ? (
        <HeroCard>
          <Row style={{ alignItems: 'center', gap: 12 }}>
            <IconTile icon={status.ok ? 'shield' : 'alert-triangle'} tone={status.ok ? 'ok' : 'warn'} size={44} />
            <View style={{ flex: 1, gap: 2 }}>
              <T v="headline">{status.title}</T>
              <T v="caption" style={{ color: tones.heroSub }}>
                {status.sub}
              </T>
            </View>
          </Row>
          <ModeSwitch value={mode} onChange={setMode} />
        </HeroCard>
      ) : null}

      <Row between style={{ marginTop: 4 }}>
        <T v="headline">Camera</T>
        <View style={{ width: 172 }}>
          <Segmented
            options={GRIDS}
            value={`${grid}`}
            onChange={(k) => {
              setGrid(Number(k) as GridSize);
              setPage(0);
            }}
          />
        </View>
      </Row>
      {groups.length ? (
        <Chips scroll>
          <Chip label={`Tất cả · ${all.length}`} selected={!group} onPress={() => setGroup(null)} />
          {groups.map((g) => (
            <Chip
              key={g.name}
              label={`${g.name} · ${g.count}`}
              selected={group === g.name}
              onPress={() => setGroup(g.name)}
            />
          ))}
        </Chips>
      ) : null}

      {!cams.length ? (
        <EmptyState
          icon="video"
          title="Chưa có camera"
          body="Thêm camera của bất kỳ hãng nào: quét Wi‑Fi, nhập địa chỉ RTSP, đầu ghi NVR, tài khoản Ezviz/Imou."
          action="Thêm camera"
          onAction={() => router.push('/add')}
        />
      ) : (
        <View style={{ gap: 6 }}>
          {rows.map((row, ri) => (
            <View key={ri} style={{ flexDirection: 'row', gap: 6 }}>
              {row.map((cam, ci) => {
                const idx = pg * grid + ri * cols + ci;
                return (
                  <View key={cam.id} style={{ flex: 1 }}>
                    <CamTile
                      cam={cam}
                      live={live.has(idx)}
                      quality={quality}
                      hot={hot.includes(idx)}
                      compact={grid >= 9}
                      onPress={() => router.push(`/camera/${cam.id}`)}
                      onLongPress={() => router.push(`/edit/${cam.id}`)}
                    />
                  </View>
                );
              })}
              {Array.from({ length: cols - row.length }, (_, k) => (
                <View key={`pad${k}`} style={{ flex: 1 }} />
              ))}
            </View>
          ))}
          {pages > 1 ? (
            <Row between>
              <IconButton icon="chevron-left" label="Trang trước" onPress={() => setPage(Math.max(0, pg - 1))} />
              <T v="caption" muted>
                Trang {pg + 1}/{pages} · phát {live.size}/{onPage.length} ô
              </T>
              <IconButton icon="chevron-right" label="Trang sau" onPress={() => setPage(Math.min(pages - 1, pg + 1))} />
            </Row>
          ) : live.size < onPage.length && active ? (
            <T v="caption" muted center>
              Máy này phát tối đa {budget} ô cùng lúc; ô còn lại hiện ảnh chụp gần nhất.
            </T>
          ) : null}
          {offline ? (
            <T v="caption" muted center>
              Đang tạm dừng phát.
            </T>
          ) : null}
        </View>
      )}

      {recent.length ? (
        <>
          <SectionHeader title="Vừa xảy ra" action="Xem tất cả" onAction={() => router.push('/(tabs)/alerts')} />
          {recent.map((e) => {
            const cam = all.find((x) => x.id === e.camId);
            return (
              <ListItem
                key={e.id}
                title={`${KIND_LABEL[e.kind]} · ${cam?.name ?? 'Camera đã xoá'}`}
                subtitle={`${relativeTime(e.at)}${cam ? ` · ${brandOf(cam.brand).name}` : ''}${e.label ? ` · ${e.label}` : ''}`}
                right={!e.seen ? <Badge label="Mới" tone="warning" /> : undefined}
                onPress={() => cam && router.push(`/camera/${cam.id}`)}
              />
            );
          })}
        </>
      ) : null}

      <Sheet visible={pickSite} onClose={() => setPickSite(false)} title="Địa điểm">
        {sites.map((s) => (
          <ListItem
            key={s.id}
            title={s.name}
            subtitle={s.ownerName ? `Được ${s.ownerName} chia sẻ` : s.shared ? 'Đang chia sẻ cho gia đình' : undefined}
            right={s.id === siteId ? <Icon name="check" color={c.a} /> : undefined}
            onPress={() => {
              setSite(s.id);
              setPage(0);
              setPickSite(false);
            }}
          />
        ))}
        <ListItem
          title="Quản lý địa điểm"
          left={<Icon name="map-pin" />}
          chevron
          onPress={() => {
            setPickSite(false);
            router.push('/sites');
          }}
        />
      </Sheet>
    </Screen>
  );
}
