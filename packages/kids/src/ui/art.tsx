/**
 * Tranh vẽ bằng vector (react-native-svg): linh vật, nhân vật, đồ vật, cảnh nền.
 * Không có file ảnh nào → APK không nặng thêm; tranh động = các lớp này cử động bằng Animated (luồng native).
 */
import React, { memo } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { Backdrop, Character, Mood, Prop } from '../content/types';

const INK = '#2A2140';

export const Mascot = memo(function Mascot({ kind, size = 76 }: { kind: 'pip' | 'momo'; size?: number }) {
  if (kind === 'momo') {
    return (
      <Svg width={size} height={size} viewBox="0 0 80 80" accessibilityLabel="Momo">
        <Path d="M14 30L18 6l18 16z" fill="#F48FB1" />
        <Path d="M66 30L62 6 44 22z" fill="#F48FB1" />
        <Circle cx={40} cy={44} r={30} fill="#F48FB1" />
        <Path d="M20 12l3 10 7-4z" fill="#FFD6E3" />
        <Path d="M60 12l-3 10-7-4z" fill="#FFD6E3" />
        <Path d="M26 40q5-6 10 0M44 40q5-6 10 0" stroke={INK} strokeWidth={3.2} fill="none" strokeLinecap="round" />
        <Circle cx={24} cy={52} r={5} fill="#FF9AB8" />
        <Circle cx={56} cy={52} r={5} fill="#FF9AB8" />
        <Path d="M35 52q5 5 10 0" stroke={INK} strokeWidth={2.6} fill="none" strokeLinecap="round" />
        <Circle cx={40} cy={20} r={5} fill="#FFC83D" />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 80 80" accessibilityLabel="Pip">
      <Ellipse cx={40} cy={46} rx={30} ry={28} fill="#4A90F2" />
      <Ellipse cx={40} cy={55} rx={17} ry={13} fill="#D6E8FF" />
      <Ellipse cx={12} cy={50} rx={7} ry={11} fill="#2F74D8" />
      <Ellipse cx={68} cy={50} rx={7} ry={11} fill="#2F74D8" />
      <Circle cx={31} cy={39} r={7} fill="#fff" />
      <Circle cx={32} cy={40} r={3.5} fill={INK} />
      <Circle cx={49} cy={39} r={7} fill="#fff" />
      <Circle cx={48} cy={40} r={3.5} fill={INK} />
      <Path d="M35 47h10l-5 7z" fill="#FFB020" />
      <Path d="M38 19q5-10 12-4-7 1-7 8z" fill="#4A90F2" />
    </Svg>
  );
});

const BODY: Record<Character, { head: string; ear?: string; belly?: string }> = {
  bear: { head: '#B9783F', ear: '#E8C39A', belly: '#E8C39A' },
  bunny: { head: '#F3EDE6', ear: '#F7B6C9', belly: '#FFFFFF' },
  fox: { head: '#E8833A', ear: '#2A2140', belly: '#FFF7E8' },
  cat: { head: '#F2B04F', ear: '#F7B6C9', belly: '#FFF1D6' },
  frog: { head: '#5BB24E', belly: '#C9EBB8' },
  owl: { head: '#8A6A4A', ear: '#6B4F35', belly: '#E8D3B5' },
  dog: { head: '#D99A5B', ear: '#8A5A34', belly: '#FFF1D6' },
  chick: { head: '#FFD23F', belly: '#FFE98A' },
  pig: { head: '#F7A8B8', ear: '#E57C93', belly: '#FBD0DA' },
  kid: { head: '#F2C9A0', ear: '#4A3426', belly: '#4A90F2' },
};
const KID_HAIR = ['#4A3426', '#1F1A17', '#8A5A34'];
const KID_SHIRT = ['#4A90F2', '#F2614C', '#2F9E5B'];

/** Nhân vật đơn giản: đầu + thân, tai/mỏ theo loài, mặt theo tâm trạng. viewBox 100×110. */
export const Critter = memo(function Critter({
  who,
  mood = 'happy',
  size = 120,
  variant = 0,
}: {
  who: Character;
  mood?: Mood;
  size?: number;
  variant?: number;
}) {
  const b = BODY[who];
  const shirt = who === 'kid' ? KID_SHIRT[variant % 3] : b.head;
  const hair = KID_HAIR[variant % 3];
  const bigEyes = who === 'frog' || who === 'owl';
  const eyeY = who === 'frog' ? 26 : 48;
  return (
    <Svg width={size} height={size * 1.1} viewBox="0 0 100 110">
      <Ellipse cx={50} cy={106} rx={30} ry={4} fill="rgba(42,33,64,0.12)" />
      {/* thân */}
      <Ellipse cx={50} cy={86} rx={27} ry={20} fill={shirt} />
      <Ellipse cx={50} cy={90} rx={15} ry={12} fill={who === 'kid' ? shirt : (b.belly ?? b.head)} />
      {/* tai, phía sau đầu */}
      {who === 'bear' ? (
        <G>
          <Circle cx={28} cy={26} r={11} fill={b.head} />
          <Circle cx={72} cy={26} r={11} fill={b.head} />
          <Circle cx={28} cy={26} r={5} fill={b.ear} />
          <Circle cx={72} cy={26} r={5} fill={b.ear} />
        </G>
      ) : null}
      {who === 'bunny' ? (
        <G>
          <Ellipse cx={39} cy={14} rx={7} ry={20} fill={b.head} />
          <Ellipse cx={61} cy={14} rx={7} ry={20} fill={b.head} />
          <Ellipse cx={39} cy={14} rx={3} ry={14} fill={b.ear} />
          <Ellipse cx={61} cy={14} rx={3} ry={14} fill={b.ear} />
        </G>
      ) : null}
      {who === 'fox' || who === 'cat' || who === 'pig' ? (
        <G>
          <Path d="M24 36L28 8l20 18z" fill={b.head} />
          <Path d="M76 36L72 8 52 26z" fill={b.head} />
          <Path d="M30 30l2-14 9 9z" fill={b.ear} />
          <Path d="M70 30l-2-14-9 9z" fill={b.ear} />
        </G>
      ) : null}
      {who === 'owl' ? (
        <G>
          <Path d="M26 30l2-18 12 12z" fill={b.ear} />
          <Path d="M74 30l-2-18-12 12z" fill={b.ear} />
        </G>
      ) : null}
      {who === 'dog' ? (
        <G>
          <Ellipse cx={24} cy={48} rx={9} ry={18} fill={b.ear} />
          <Ellipse cx={76} cy={48} rx={9} ry={18} fill={b.ear} />
        </G>
      ) : null}
      {/* đầu */}
      <Circle cx={50} cy={48} r={28} fill={b.head} />
      {who === 'kid' ? <Path d="M22 46q2-28 28-28t28 28q-8-14-28-14t-28 14z" fill={hair} /> : null}
      {who === 'chick' ? <Path d="M46 20q4-10 8 0" stroke="#E0A21B" strokeWidth={3} fill="none" /> : null}
      {who === 'fox' ? <Path d="M30 54q20 18 40 0q-6 16-20 16t-20-16z" fill={b.belly} /> : null}
      {who === 'pig' ? <Ellipse cx={50} cy={58} rx={10} ry={7} fill={b.ear} /> : null}
      {who === 'bear' || who === 'dog' ? <Ellipse cx={50} cy={58} rx={10} ry={7} fill={b.belly} /> : null}
      {/* mắt */}
      {bigEyes ? (
        <G>
          <Circle cx={38} cy={eyeY} r={10} fill="#fff" />
          <Circle cx={62} cy={eyeY} r={10} fill="#fff" />
          <Circle cx={39} cy={eyeY + 1} r={4.5} fill={INK} />
          <Circle cx={61} cy={eyeY + 1} r={4.5} fill={INK} />
        </G>
      ) : (
        <G>
          <Circle cx={40} cy={46} r={3.6} fill={INK} />
          <Circle cx={60} cy={46} r={3.6} fill={INK} />
        </G>
      )}
      {mood === 'sad' ? <Path d="M33 38l9 3M67 38l-9 3" stroke={INK} strokeWidth={2.2} strokeLinecap="round" /> : null}
      {/* mũi, mỏ */}
      {who === 'chick' || who === 'owl' ? (
        <Path d="M45 54h10l-5 7z" fill="#FFB020" />
      ) : who === 'pig' ? (
        <G>
          <Circle cx={47} cy={58} r={2} fill={INK} />
          <Circle cx={53} cy={58} r={2} fill={INK} />
        </G>
      ) : who !== 'frog' && who !== 'kid' ? (
        <Ellipse cx={50} cy={55} rx={4} ry={3} fill={INK} />
      ) : null}
      {/* miệng */}
      {mood === 'happy' ? (
        <Path d="M42 63q8 8 16 0" stroke={INK} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      ) : mood === 'sad' ? (
        <Path d="M42 67q8-7 16 0" stroke={INK} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      ) : (
        <Path d="M44 65h12" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
      )}
      {mood === 'happy' && who !== 'frog' ? (
        <G>
          <Circle cx={32} cy={56} r={4} fill="#FF9AB8" opacity={0.7} />
          <Circle cx={68} cy={56} r={4} fill="#FF9AB8" opacity={0.7} />
        </G>
      ) : null}
    </Svg>
  );
});

export const PropArt = memo(function PropArt({ prop, size = 56 }: { prop: Prop; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 60 60">
      {prop === 'apple' ? (
        <G>
          <Circle cx={30} cy={34} r={20} fill="#E8463A" />
          <Path d="M30 15q2-9 10-9" stroke="#6B4226" strokeWidth={3.5} fill="none" strokeLinecap="round" />
          <Ellipse cx={38} cy={10} rx={8} ry={4} fill="#3E8E41" />
        </G>
      ) : null}
      {prop === 'kite' ? (
        <G>
          <Path d="M30 4L50 24 30 44 10 24z" fill="#F2614C" />
          <Path d="M30 4v40M10 24h40" stroke="#FFF7E8" strokeWidth={2} />
          <Path d="M30 44q-6 6 0 10t0 6" stroke="#2A2140" strokeWidth={2} fill="none" />
        </G>
      ) : null}
      {prop === 'ball' ? (
        <G>
          <Circle cx={30} cy={32} r={22} fill="#4A90F2" />
          <Path d="M8 32h44M30 10q12 22 0 44M30 10q-12 22 0 44" stroke="#fff" strokeWidth={3} fill="none" />
        </G>
      ) : null}
      {prop === 'book' ? (
        <G>
          <Rect x={8} y={14} width={44} height={34} rx={4} fill="#E8463A" />
          <Rect x={12} y={18} width={36} height={26} rx={2} fill="#FFF7E8" />
          <Path d="M30 18v26" stroke="#E8463A" strokeWidth={2} />
        </G>
      ) : null}
      {prop === 'cake' ? (
        <G>
          <Rect x={10} y={28} width={40} height={22} rx={4} fill="#F7A8B8" />
          <Path d="M10 34q10 6 20 0t20 0" stroke="#fff" strokeWidth={4} fill="none" />
          <Rect x={28} y={14} width={4} height={14} fill="#4A90F2" />
          <Path d="M30 6q4 5 0 8q-4-3 0-8z" fill="#FFC83D" />
        </G>
      ) : null}
      {prop === 'shoe' ? (
        <G>
          <Path d="M8 40V26q8-4 14 2l22 6q10 3 10 10v4H8z" fill="#4A90F2" />
          <Path d="M20 30l4 6M26 32l4 6" stroke="#fff" strokeWidth={2.5} />
        </G>
      ) : null}
      {prop === 'flower' ? (
        <G>
          <Path d="M30 30v26" stroke="#3E8E41" strokeWidth={4} />
          {[0, 72, 144, 216, 288].map((a) => (
            <Circle
              key={a}
              cx={30 + 11 * Math.cos((a * Math.PI) / 180)}
              cy={22 + 11 * Math.sin((a * Math.PI) / 180)}
              r={8}
              fill="#F29BA8"
            />
          ))}
          <Circle cx={30} cy={22} r={7} fill="#FFC83D" />
        </G>
      ) : null}
      {prop === 'umbrella' ? (
        <G>
          <Path d="M4 30q26-30 52 0z" fill="#C2386B" />
          <Path d="M30 30v20q0 6-6 6" stroke="#2A2140" strokeWidth={3} fill="none" strokeLinecap="round" />
        </G>
      ) : null}
      {prop === 'toy' ? (
        <G>
          <Rect x={6} y={30} width={20} height={20} rx={3} fill="#F2614C" />
          <Rect x={30} y={30} width={20} height={20} rx={3} fill="#4A90F2" />
          <Rect x={18} y={10} width={20} height={20} rx={3} fill="#FFC83D" />
        </G>
      ) : null}
      {prop === 'star' ? (
        <Path
          d="M30 4l7 15 16 2-12 11 3 16-14-8-14 8 3-16L7 21l16-2z"
          fill="#FFC83D"
          stroke="#E0A21B"
          strokeWidth={2}
        />
      ) : null}
    </Svg>
  );
});

/** Cảnh nền, phủ kín khung (slice). */
export const BackdropArt = memo(function BackdropArt({
  kind,
  width,
  height,
}: {
  kind: Backdrop;
  width: number;
  height: number;
}) {
  return (
    <Svg width={width} height={height} viewBox="0 0 390 300" preserveAspectRatio="xMidYMid slice">
      {kind === 'meadow' || kind === 'park' ? (
        <G>
          <Rect width={390} height={300} fill="#BFE3FF" />
          <Circle cx={330} cy={60} r={30} fill="#FFC83D" />
          <Path d="M0 200q100-60 200-20t190-26v146H0z" fill="#7BCB6A" />
          <Path d="M0 236q120-34 230 0t160-8v72H0z" fill="#5BB24E" />
          {kind === 'park' ? (
            <G>
              <Rect x={40} y={120} width={16} height={100} rx={6} fill="#8A5A34" />
              <Circle cx={48} cy={110} r={40} fill="#3E8E41" />
            </G>
          ) : (
            <G>
              <Circle cx={60} cy={250} r={6} fill="#FFC83D" />
              <Circle cx={340} cy={262} r={6} fill="#F29BA8" />
            </G>
          )}
        </G>
      ) : null}
      {kind === 'night' ? (
        <G>
          <Rect width={390} height={300} fill="#2F3A6B" />
          <Circle cx={320} cy={60} r={28} fill="#FFF1C2" />
          <Circle cx={308} cy={52} r={26} fill="#2F3A6B" />
          {[
            [40, 40],
            [120, 80],
            [200, 30],
            [260, 110],
            [80, 130],
          ].map(([x, y]) => (
            <Circle key={`${x}-${y}`} cx={x} cy={y} r={2.5} fill="#fff" />
          ))}
          <Path d="M0 210q110-50 220-10t170-20v120H0z" fill="#3E5A3E" />
          <Rect x={300} y={140} width={14} height={90} rx={5} fill="#5A3E2A" />
          <Circle cx={307} cy={130} r={34} fill="#2F4A35" />
        </G>
      ) : null}
      {kind === 'room' ? (
        <G>
          <Rect width={390} height={300} fill="#FFE9D6" />
          <Rect x={240} y={30} width={110} height={90} rx={8} fill="#BFE3FF" stroke="#F3EDE6" strokeWidth={8} />
          <Path d="M295 30v90M240 75h110" stroke="#F3EDE6" strokeWidth={6} />
          <Rect y={220} width={390} height={80} fill="#E6C9A8" />
          <Ellipse cx={195} cy={262} rx={150} ry={22} fill="#F2B04F" opacity={0.5} />
        </G>
      ) : null}
      {kind === 'school' ? (
        <G>
          <Rect width={390} height={300} fill="#E3E8FF" />
          <Rect x={70} y={30} width={250} height={110} rx={8} fill="#2F5E4E" stroke="#B9783F" strokeWidth={8} />
          <Path d="M100 70h80M100 95h140" stroke="#DFF3D8" strokeWidth={4} strokeLinecap="round" />
          <Rect y={220} width={390} height={80} fill="#D6C2A6" />
        </G>
      ) : null}
      {kind === 'beach' ? (
        <G>
          <Rect width={390} height={300} fill="#BFE3FF" />
          <Circle cx={60} cy={60} r={28} fill="#FFC83D" />
          <Rect y={140} width={390} height={90} fill="#5AB8E8" />
          <Path d="M0 160q30-10 60 0t60 0 60 0 60 0 60 0 60 0 30 0" stroke="#DDF3FF" strokeWidth={4} fill="none" />
          <Path d="M0 226q100-20 200 0t190-6v80H0z" fill="#F7D79B" />
        </G>
      ) : null}
    </Svg>
  );
});
