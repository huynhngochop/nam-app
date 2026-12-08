import React, { ReactNode, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, Switch, View } from 'react-native';
import { router } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { buy, PURCHASE_MESSAGES, restorePurchases, storePrice } from '@nam/core';
import { useKids } from '../config';
import { minutesLeftToday, useKid } from '../store';
import {
  AGE_BANDS,
  FREE_GAME_PLAYS,
  FREE_MIC_TURNS,
  FREE_PHRASES,
  FREE_STORIES_PER_VALUE,
  FREE_WORDS,
  PRICE_PRO_FALLBACK,
  VALUES,
} from '../logic/rules';
import { manageUrl } from '../billing';
import { useContent } from './home';
import { say } from '../speech';
import { Mascot } from '../ui/art';
import { Bob } from '../ui/scene';
import { BigButton, Card, KScreen, KText, TopBar } from '../ui/kit';

const PARENT_BG = '#F4F1EA';

/** Cổng phụ huynh: phép nhân bé chưa làm được. Mọi cài đặt và nút mua chỉ nằm sau cổng này. */
function ParentGate({ children }: { children: ReactNode }) {
  const { c } = useKids();
  const q = useMemo(() => {
    const a = 3 + Math.floor(Math.random() * 6);
    const b = 3 + Math.floor(Math.random() * 6);
    return { a, b, ans: String(a * b) };
  }, []);
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  if (open) return <>{children}</>;
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Xoá', '0', 'OK'];
  return (
    <KScreen bg={PARENT_BG}>
      <TopBar title="Dành cho bố mẹ" />
      <KText muted center>
        Trả lời để vào. Câu hỏi đổi mỗi lần.
      </KText>
      <Card style={{ alignItems: 'center' }}>
        <KText v="hero">
          {q.a} × {q.b} = {typed || '?'}
        </KText>
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {keys.map((k) => (
          <Pressable
            key={k}
            accessibilityRole="button"
            accessibilityLabel={k}
            onPress={() => {
              if (k === 'Xoá') setTyped('');
              else if (k === 'OK') {
                if (typed === q.ans) setOpen(true);
                else setTyped('');
              } else if (typed.length < 2) setTyped(typed + k);
            }}
            style={{
              width: '31%',
              minHeight: 60,
              borderRadius: 18,
              backgroundColor: k === 'OK' ? c.sun : '#fff',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <KText v="h2">{k}</KText>
          </Pressable>
        ))}
      </View>
      <KText v="small" muted center>
        App không có quảng cáo.
      </KText>
    </KScreen>
  );
}

function Row({ label, sub, right }: { label: string; sub?: string; right: ReactNode }) {
  return (
    <View
      style={{
        minHeight: 60,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#EEE8DC',
      }}
    >
      <View style={{ flex: 1 }}>
        <KText v="body">{label}</KText>
        {sub ? (
          <KText v="small" muted>
            {sub}
          </KText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

function Seg<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { v: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const { c } = useKids();
  return (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {options.map((o) => (
        <Pressable
          key={String(o.v)}
          onPress={() => onChange(o.v)}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === o.v }}
          style={{
            minHeight: 40,
            minWidth: 40,
            paddingHorizontal: 8,
            borderRadius: 10,
            backgroundColor: value === o.v ? c.ink : 'transparent',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <KText v="small" color={value === o.v ? '#fff' : c.muted}>
            {o.label}
          </KText>
        </Pressable>
      ))}
    </View>
  );
}

export function SettingsScreen() {
  return (
    <ParentGate>
      <Settings />
    </ParentGate>
  );
}

function Settings() {
  const cfg = useKids();
  const { c } = cfg;
  const s = useKid();
  const { stories } = useContent();
  return (
    <KScreen scroll bg={PARENT_BG}>
      <TopBar title="Góc bố mẹ" />
      <Card
        bg={c.night}
        style={{ borderBottomColor: 'transparent', flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <View style={{ flex: 1 }}>
          <KText v="body" color="#fff">
            Gói hiện tại: {s.isPro ? 'Pro' : 'Miễn phí'}
          </KText>
          <KText v="small" color="#D9D3EA">
            {s.isPro
              ? 'Gói năm · mở hết từ, câu, truyện · nói và chơi không giới hạn'
              : `${FREE_WORDS} từ · ${FREE_PHRASES} câu bố mẹ · ${FREE_STORIES_PER_VALUE} truyện mỗi chủ đề · ${FREE_MIC_TURNS} lượt nói · ${FREE_GAME_PLAYS} lượt chơi`}
          </KText>
        </View>
        {s.isPro ? null : <BigButton label="Xem Pro" tone="sun" small onPress={() => router.push('/pro')} />}
      </Card>
      <Card>
        <KText v="h2">Bé đã học</KText>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
          {[
            [s.wordsSeen.length, 'từ'],
            [s.storiesDone.length, `/${stories.length} truyện`],
            [s.micUsed, 'lần tự nói'],
          ].map(([n, l]) => (
            <View key={String(l)} style={{ flex: 1, backgroundColor: c.soft, borderRadius: 16, padding: 10 }}>
              <KText v="h1">{n}</KText>
              <KText v="small" muted>
                {l}
              </KText>
            </View>
          ))}
        </View>
        <KText v="small" muted style={{ marginTop: 8 }}>
          Giá trị đã nhận sticker:{' '}
          {s.stickers.length ? s.stickers.map((v) => VALUES.find((x) => x.id === v)?.vi).join(', ') : 'chưa có'}
        </KText>
      </Card>
      <Card style={{ gap: 0 }}>
        <Row
          label="Lứa tuổi nội dung"
          right={
            <Seg
              value={s.band}
              options={AGE_BANDS.map((b) => ({ v: b.id, label: b.range.replace(' tuổi', '') }))}
              onChange={(band) => s.set({ band })}
            />
          }
        />
        <Row
          label="Giờ chơi mỗi ngày"
          sub={
            Number.isFinite(minutesLeftToday(s))
              ? `Hôm nay còn ${Math.ceil(minutesLeftToday(s))} phút`
              : 'Không giới hạn'
          }
          right={
            <Seg
              value={s.limitMin}
              options={[
                { v: 15, label: "15'" },
                { v: 30, label: "30'" },
                { v: 45, label: "45'" },
                { v: 0, label: 'Tắt' },
              ]}
              onChange={(limitMin) => s.set({ limitMin })}
            />
          }
        />
        <Row
          label="Nghĩa tiếng Việt"
          right={<Switch value={s.showVi} onValueChange={(showVi) => s.set({ showVi })} />}
        />
        {cfg.lang === 'ja' ? (
          <Row label="Hiện romaji" right={<Switch value={s.romaji} onValueChange={(romaji) => s.set({ romaji })} />} />
        ) : null}
        <Row
          label="Tên bé"
          sub={s.childName || 'chưa đặt'}
          right={<BigButton label="Đổi" tone="white" small onPress={() => router.push('/welcome')} />}
        />
      </Card>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
        <Feather name="shield" size={20} color={c.green} />
        <KText v="small" muted style={{ flex: 1 }}>
          Không tài khoản, không thu thập dữ liệu của bé. Giọng bé chỉ lưu trong máy. App không có quảng cáo.
        </KText>
      </View>
    </KScreen>
  );
}

export function ProScreen() {
  return (
    <ParentGate>
      <Pro />
    </ParentGate>
  );
}

function Pro() {
  const cfg = useKids();
  const { c } = cfg;
  const isPro = useKid((s) => s.isPro);
  const set = useKid((s) => s.set);
  const [price, setPrice] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    storePrice(cfg.proProductId).then(setPrice);
  }, [cfg.proProductId]);
  const content = useContent();
  const words = content.topics.reduce((n, t) => n + t.words.length, 0);
  const phrases = content.phrases.reduce((n, p) => n + p.phrases.length, 0);
  const rows: [string, string, string][] = [
    ['Từ vựng', `${FREE_WORDS} từ`, `Đủ ${words} từ`],
    ['Bố mẹ cùng học', `${FREE_PHRASES} câu`, `Đủ ${phrases} câu`],
    ['Truyện tranh động', `${FREE_STORIES_PER_VALUE} / chủ đề`, 'Mở hết'],
    ['Mic Dũng Cảm', `${FREE_MIC_TURNS} lượt`, 'Không giới hạn'],
    ['Trò chơi', `${FREE_GAME_PLAYS} lượt`, 'Không giới hạn'],
    ...(cfg.lang === 'ja' ? ([['Bảng chữ, tập viết', 'Đầy đủ', 'Đầy đủ']] as [string, string, string][]) : []),
    ['Quảng cáo', 'Không có', 'Không có'],
  ];
  return (
    <KScreen scroll bg={PARENT_BG}>
      <TopBar title={`${cfg.mascot === 'pip' ? 'Pip' : 'Momo'} Pro`} />
      <KText v="small" muted>
        Dành cho bố mẹ · bé không thấy trang này
      </KText>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', backgroundColor: c.night, padding: 10 }}>
          <KText v="small" color="#fff" style={{ flex: 1.4 }}>
            {' '}
          </KText>
          <KText v="small" color="#fff" style={{ flex: 1 }} center>
            Miễn phí
          </KText>
          <KText v="small" color="#fff" style={{ flex: 1 }} center>
            Pro
          </KText>
        </View>
        {rows.map(([k, f, p]) => (
          <View key={k} style={{ flexDirection: 'row', padding: 10, borderTopWidth: 1, borderTopColor: '#EEE8DC' }}>
            <KText v="small" style={{ flex: 1.4 }}>
              {k}
            </KText>
            <KText v="small" muted style={{ flex: 1 }} center>
              {f}
            </KText>
            <KText v="small" color={c.accent} style={{ flex: 1 }} center>
              {p}
            </KText>
          </View>
        ))}
      </Card>
      {isPro ? (
        <>
          <Card bg="#DFF3D8">
            <KText v="h2">Đã mở Pro. Cảm ơn bố mẹ!</KText>
            <KText v="small" muted>
              Gói năm tự gia hạn qua Google Play. Bố mẹ huỷ hoặc đổi cách trả tiền trong Google Play.
            </KText>
          </Card>
          <BigButton
            label="Quản lý gói trên Google Play"
            tone="white"
            small
            onPress={() => Linking.openURL(manageUrl(cfg.proProductId, cfg.androidPackage))}
          />
        </>
      ) : (
        <>
          <Card style={{ alignItems: 'center', gap: 4 }}>
            <KText v="small" muted>
              Gói năm · tự gia hạn mỗi năm
            </KText>
            <KText v="hero">{price ? `${price} / năm` : PRICE_PRO_FALLBACK}</KText>
            <KText v="tiny" muted center>
              Huỷ bất cứ lúc nào trong Google Play, Pro vẫn dùng được đến hết năm đã trả.
            </KText>
          </Card>
          <BigButton
            label={busy ? 'Đang mở Google Play…' : 'Đăng ký qua Google Play'}
            disabled={busy}
            onPress={async () => {
              setBusy(true);
              const r = await buy(cfg.proProductId);
              setBusy(false);
              setMsg(PURCHASE_MESSAGES[r.status]);
              if (r.status === 'success') set({ isPro: true, proCheckedAt: Date.now() });
            }}
          />
          <BigButton
            label="Khôi phục giao dịch"
            tone="white"
            small
            onPress={async () => {
              const owned = await restorePurchases();
              if (owned.includes(cfg.proProductId)) {
                set({ isPro: true, proCheckedAt: Date.now() });
                setMsg('Đã khôi phục bản Pro.');
              } else setMsg('Chưa thấy gói Pro còn hạn trên tài khoản Google Play này.');
            }}
          />
        </>
      )}
      {msg ? <KText center>{msg}</KText> : null}
    </KScreen>
  );
}

/** Hết giờ chơi bố mẹ đặt: linh vật đi ngủ, bé chỉ có nút chúc ngủ ngon. */
export function TimeUpScreen() {
  const cfg = useKids();
  const grant = useKid((s) => s.grantBonus);
  const [gate, setGate] = useState(false);
  if (gate) {
    return (
      <ParentGate>
        <KScreen bg={PARENT_BG}>
          <TopBar title="Cho bé thêm giờ" onBack={() => setGate(false)} />
          {[10, 20].map((m) => (
            <BigButton
              key={m}
              label={`Thêm ${m} phút hôm nay`}
              onPress={() => {
                grant(m);
                router.replace('/(tabs)');
              }}
            />
          ))}
        </KScreen>
      </ParentGate>
    );
  }
  return (
    <KScreen bg="#1E2A52">
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <Bob ms={3000}>
          <Mascot kind={cfg.mascot} size={180} />
        </Bob>
        <KText v="h1" color="#fff" center>
          Hết giờ chơi rồi!
        </KText>
        <KText color="#D6E0FF" center>
          {cfg.mascot === 'pip' ? 'Pip' : 'Momo'} đi ngủ đây. Mai mình chơi tiếp nhé.{' '}
          {cfg.lang === 'en' ? 'Good night!' : 'おやすみ！'}
        </KText>
      </View>
      <BigButton
        label="Chúc ngủ ngon"
        tone="sun"
        onPress={() => say(cfg.lang === 'en' ? 'Good night!' : 'おやすみなさい', cfg.ttsLang)}
      />
      <Pressable
        onPress={() => setGate(true)}
        accessibilityRole="button"
        style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <KText v="small" color="#D6E0FF">
          Bố mẹ cho thêm giờ
        </KText>
      </Pressable>
    </KScreen>
  );
}
