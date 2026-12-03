/** Thành phần giao diện riêng của Bundoori: chữ song ngữ, câu tiếng Nhật có furigana, nút nghe, màn có banner. */
import React, { memo, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  AdBanner,
  Icon,
  IconButton,
  Screen,
  T,
  useLayout,
  useTheme,
  useToast,
  type IconName,
  type TypeVariant,
} from '@nam/ui';
import { action, label, STR, text, type Key, type Lang, type Pair } from './i18n';
import { parseRuby } from './ruby';
import { speak } from './audio';
import type { MaskedSeg } from './recall';
import { useLang } from './store';

/** Hàm chữ theo ngôn ngữ hiện tại. */
export function useT() {
  const lang = useLang();
  return {
    lang,
    L: (k: Key) => label(lang, k),
    A: (k: Key) => action(lang, k),
    X: (k: Key) => text(lang, k),
  };
}

/**
 * Nhãn ở chỗ hẹp. Song ngữ: hiện tiếng Anh gạch chân chấm, chạm để xem tiếng Việt.
 * Nhận khoá có sẵn hoặc một cặp chữ tự do.
 */
export function Lbl({ k, pair, v = 'caption', muted }: { k?: Key; pair?: Pair; v?: TypeVariant; muted?: boolean }) {
  const lang = useLang();
  const toast = useToast();
  const p = pair ?? (k ? STR[k] : { vi: '', en: '' });
  if (lang !== 'bi')
    return (
      <T v={v} muted={muted}>
        {lang === 'vi' ? p.vi : p.en}
      </T>
    );
  return (
    <Pressable onPress={() => toast(p.vi)} accessibilityRole="button" accessibilityHint={p.vi} hitSlop={8}>
      <T v={v} muted={muted} style={{ textDecorationLine: 'underline', textDecorationStyle: 'dotted' }}>
        {p.en}
      </T>
    </Pressable>
  );
}

/** Tiêu đề hoặc đoạn chữ: song ngữ thì dòng tiếng Việt nhỏ bên dưới. */
export function Txt({ k, pair, v = 'body' }: { k?: Key; pair?: Pair; v?: TypeVariant }) {
  const lang = useLang();
  const t = k ? text(lang, k) : pair ? text2(lang, pair) : { main: '' };
  return (
    <View>
      <T v={v}>{t.main}</T>
      {t.sub ? (
        <T v="caption" muted>
          {t.sub}
        </T>
      ) : null}
    </View>
  );
}
const text2 = (lang: Lang, p: Pair) =>
  lang === 'vi' ? { main: p.vi } : lang === 'en' ? { main: p.en } : { main: p.en, sub: p.vi };

/** Nghĩa câu hoặc từ: tiếng Việt trước, tiếng Anh sau (song ngữ). */
export function Meaning({ pair, v = 'body' }: { pair: Pair; v?: TypeVariant }) {
  const lang = useLang();
  return (
    <View style={{ gap: 2 }}>
      <T v={v}>{lang === 'en' ? pair.en : pair.vi}</T>
      {lang === 'bi' ? (
        <T v="caption" muted>
          {pair.en}
        </T>
      ) : null}
    </View>
  );
}

/**
 * Câu tiếng Nhật có furigana. Chữ Nhật dùng phông hệ thống (Android có sẵn Noto CJK, iOS có Hiragino):
 * không đóng gói phông Nhật vào APK. Kana tách từng chữ để xuống dòng được giữa câu.
 */
export const JpText = memo(function JpText({
  ruby,
  size = 22,
  furigana = true,
  masked,
}: {
  ruby: string;
  size?: number;
  furigana?: boolean;
  masked?: MaskedSeg[];
}) {
  const { c } = useTheme();
  const segs = masked ?? parseRuby(ruby).map((s) => ({ ...s, hidden: false }));
  const rt = Math.round(size * 0.45);
  const cells: { key: string; t: string; r?: string; hidden: boolean }[] = [];
  segs.forEach((s, i) => {
    if (s.r || s.hidden) cells.push({ key: `${i}`, t: s.t, r: s.r, hidden: s.hidden });
    else Array.from(s.t).forEach((ch, j) => cells.push({ key: `${i}-${j}`, t: ch, hidden: false }));
  });
  return (
    <View
      style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end' }}
      accessible
      accessibilityLabel={segs.map((s) => s.t).join('')}
    >
      {cells.map((cell) => (
        <View key={cell.key} style={{ alignItems: 'center' }}>
          {furigana ? (
            <Text style={{ fontSize: rt, lineHeight: rt + 3, color: c.inkMuted }}>
              {cell.r && !cell.hidden ? cell.r : ' '}
            </Text>
          ) : null}
          {cell.hidden ? (
            <View
              style={{
                minWidth: size * Math.max(1, Array.from(cell.t).length),
                height: size * 1.3,
                borderBottomWidth: 3,
                borderColor: c.a,
                marginHorizontal: 2,
              }}
            />
          ) : (
            <Text style={{ fontSize: size, lineHeight: size * 1.35, color: c.ink }}>{cell.t}</Text>
          )}
        </View>
      ))}
    </View>
  );
});

/**
 * Nút hành động. Khác Button chung: chữ được xuống 2 dòng chứ không bị cắt, vì ở chế độ song ngữ
 * nút luôn hiện đủ hai thứ tiếng ("Bắt đầu học · Start learning").
 */
export const Btn = memo(function Btn({
  title,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  full,
  disabled,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'text';
  size?: 'lg' | 'md' | 'sm';
  icon?: IconName;
  full?: boolean;
  disabled?: boolean;
}) {
  const { c } = useTheme();
  const bg = variant === 'primary' ? c.a : variant === 'secondary' ? c.surface2 : 'transparent';
  const fg = variant === 'primary' ? c.onAccent : variant === 'danger' ? c.negative : variant === 'text' ? c.a : c.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({
        minHeight: size === 'lg' ? 52 : size === 'md' ? 44 : 36,
        paddingHorizontal: size === 'sm' ? 12 : 16,
        paddingVertical: 6,
        borderRadius: size === 'sm' ? 8 : 14,
        backgroundColor: bg,
        borderWidth: variant === 'danger' ? 1.5 : 0,
        borderColor: c.negative,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        alignSelf: full ? 'stretch' : 'flex-start',
        flexGrow: full ? 1 : 0,
        opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
      })}
    >
      {icon ? <Icon name={icon} size={size === 'sm' ? 16 : 20} color={fg} /> : null}
      <T
        v="headline"
        color={fg}
        numberOfLines={2}
        center
        style={[{ flexShrink: 1 }, size === 'sm' ? { fontSize: 13, lineHeight: 17 } : null]}
      >
        {title}
      </T>
    </Pressable>
  );
});

/** Nút nghe giọng mẫu. Chưa có giọng đọc thì báo bằng toast, không im lặng. */
export function SpeakButton({
  path,
  reading,
  rate = 1,
  label: a11y,
}: {
  path: string;
  reading: string;
  rate?: number;
  label?: string;
}) {
  const toast = useToast();
  const { L } = useT();
  return (
    <IconButton
      icon="volume-2"
      label={a11y ?? (rate < 1 ? `${L('listen')} 0.7×` : L('listen'))}
      onPress={() => {
        if (!speak(path, reading, rate)) toast(L('noAudio'));
      }}
    />
  );
}

/**
 * Màn học không có menu dưới: banner quảng cáo cố định ở đáy màn hình, dưới các nút hành động.
 * (Quy tắc banner: không cuộn theo nội dung; có menu dưới thì ngay trên menu, không có thì sát đáy.)
 */
export function StudyScreen({
  children,
  actions,
  scroll = true,
}: {
  children: ReactNode;
  actions?: ReactNode;
  scroll?: boolean;
}) {
  return (
    <Screen
      scroll={scroll}
      footer={
        <View style={{ gap: 8 }}>
          {actions}
          <AdBanner />
        </View>
      }
    >
      {children}
    </Screen>
  );
}

/** Màn trong tab: banner nằm trên menu dưới (tabBar trong (tabs)/_layout). Màn rộng có thanh bên thì đặt ở đáy. */
export function TabScreen({ children }: { children: ReactNode }) {
  const layout = useLayout();
  return (
    <Screen scroll footer={layout.rail ? <AdBanner /> : undefined}>
      {children}
    </Screen>
  );
}
