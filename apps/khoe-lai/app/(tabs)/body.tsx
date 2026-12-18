import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import { Button, ListItem, Screen, Segmented, SectionHeader, T, radius, useTheme } from '@nam/ui';
import { BODY_ZONES, CONDITIONS } from '../../src/data/conditions';
import { TierBadge } from '../../src/components';
import { Title } from '../../src/look';

type Side = 'front' | 'back';

/** Chọn vùng đau trên hình người → danh sách bệnh của vùng đó. */
export default function Body() {
  const { c } = useTheme();
  const [side, setSide] = useState<Side>('back');
  const [zone, setZone] = useState('lung');
  const zones = BODY_ZONES.filter((z) => z.side === side);
  const cur = BODY_ZONES.find((z) => z.id === zone) ?? zones[0];
  const list = useMemo(() => CONDITIONS.filter((cd) => cur.groups.includes(cd.group)), [cur]);
  const H = 300;
  return (
    <Screen scroll>
      <View style={{ paddingTop: 12, gap: 4 }}>
        <Title size={28} accessibilityRole="header">
          Bạn đau ở đâu?
        </Title>
        <T v="body" muted>
          Chạm vào vùng đau trên hình người.
        </T>
      </View>
      <Segmented<Side>
        options={[
          { key: 'front', label: 'Mặt trước' },
          { key: 'back', label: 'Mặt sau' },
        ]}
        value={side}
        onChange={(s) => {
          setSide(s);
          setZone(s === 'back' ? 'lung' : 'goi');
        }}
      />
      <View
        style={{
          height: H,
          borderRadius: radius.lg,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.line,
          overflow: 'hidden',
        }}
      >
        <View style={{ position: 'absolute', left: 0, right: 0, top: 8, alignItems: 'center' }} pointerEvents="none">
          <Svg
            width={140}
            height={H - 16}
            viewBox="0 0 140 280"
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            <Circle cx={70} cy={26} r={20} fill={c.surface2} stroke={c.line} strokeWidth={1.5} />
            <Path
              d="M60 46h20l2 10 24 8 8 66-11 2-9-52v60l6 104h-15l-9-92-9 92H52l6-104V80l-9 52-11-2 8-66 24-8z"
              fill={c.surface2}
              stroke={c.line}
              strokeWidth={1.5}
            />
          </Svg>
        </View>
        {zones.map((z) => {
          const on = z.id === cur.id;
          return (
            <Pressable
              key={z.id}
              onPress={() => setZone(z.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`Vùng ${z.label}`}
              style={{
                position: 'absolute',
                left: `${z.x * 100}%`,
                top: z.y * H - 22,
                transform: [{ translateX: -38 }],
                minWidth: 76,
                height: 44,
                paddingHorizontal: 8,
                borderRadius: 22,
                borderWidth: on ? 2 : 1,
                borderColor: on ? '#b54708' : c.line,
                backgroundColor: on ? '#fef0c7' : c.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <T v="caption" weight="semibold" color={on ? '#7a2e0e' : c.ink}>
                {z.label}
              </T>
            </Pressable>
          );
        })}
      </View>
      <SectionHeader title={`Vùng ${cur.label.toLowerCase()} · ${list.length} bệnh`} />
      <View
        style={{
          backgroundColor: c.surface,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: c.line,
          paddingHorizontal: 14,
        }}
      >
        {list.map((cd, i) => (
          <ListItem
            key={cd.id}
            title={cd.name}
            subtitle={cd.group}
            right={<TierBadge tier={cd.tier} />}
            chevron
            divider={i < list.length - 1}
            onPress={() => router.push({ pathname: '/condition/[id]', params: { id: cd.id } })}
          />
        ))}
      </View>
      <Button
        title={`Xem toàn bộ danh mục ${CONDITIONS.length} bệnh`}
        variant="text"
        onPress={() => router.push('/catalog')}
      />
    </Screen>
  );
}
