/**
 * Tranh động: cảnh nền + nhân vật tách lớp, mỗi lớp cử động riêng trên luồng native (Animated, useNativeDriver).
 * Chạm vào nhân vật → nhân vật nhảy lên và gọi onTapActor (đọc câu của trang). Tôn trọng "giảm chuyển động".
 */
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, View } from 'react-native';
import type { Scene } from '../content/types';
import { BackdropArt, Critter, PropArt } from './art';

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduced)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

/** Vòng lặp nhún lên xuống, lệch pha theo vị trí. */
function useLoop(still: boolean, ms: number, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (still) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration: ms / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: ms / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [still, ms, delay, v]);
  return v;
}

function Actor({
  children,
  index,
  still,
  onTap,
  label,
}: {
  children: React.ReactNode;
  index: number;
  still: boolean;
  onTap?: () => void;
  label: string;
}) {
  const bob = useLoop(still, 2000 + index * 300, index * 250);
  const jump = useRef(new Animated.Value(0)).current;
  const tap = () => {
    if (!still) {
      Animated.sequence([
        Animated.timing(jump, { toValue: -26, duration: 160, useNativeDriver: true }),
        Animated.spring(jump, { toValue: 0, friction: 4, useNativeDriver: true }),
      ]).start();
    }
    onTap?.();
  };
  const translateY = Animated.add(bob.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }), jump);
  return (
    <Pressable onPress={tap} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}>
      <Animated.View style={{ transform: [{ translateY }] }}>{children}</Animated.View>
    </Pressable>
  );
}

export function SceneView({
  scene,
  width,
  height,
  onTapActor,
}: {
  scene: Scene;
  width: number;
  height: number;
  onTapActor?: (index: number) => void;
}) {
  const still = useReducedMotion();
  const float = useLoop(still, 3000, 400);
  const drift = useLoop(still, 12000);
  const n = scene.actors.length;
  const size = Math.min(width / (n + (scene.prop ? 0.8 : 0.3)), height * 0.55);
  const outdoor = scene.backdrop !== 'room' && scene.backdrop !== 'school';
  let kidIndex = 0;
  return (
    <View style={{ width, height, overflow: 'hidden' }}>
      <BackdropArt kind={scene.backdrop} width={width} height={height} />
      {outdoor ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: height * 0.12,
            left: width * 0.15,
            width: 90,
            height: 30,
            borderRadius: 15,
            backgroundColor: scene.backdrop === 'night' ? 'rgba(255,255,255,0.15)' : '#FFFFFF',
            transform: [{ translateX: drift.interpolate({ inputRange: [0, 1], outputRange: [-30, 50] }) }],
          }}
        />
      ) : null}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: height * 0.06,
          flexDirection: 'row',
          alignItems: 'flex-end',
          justifyContent: 'space-evenly',
        }}
      >
        {scene.actors.map((a, i) => {
          const variant = a.who === 'kid' ? kidIndex++ : 0;
          return (
            <Actor key={`${a.who}-${i}`} index={i} still={still} onTap={() => onTapActor?.(i)} label={a.who}>
              <Critter who={a.who} mood={a.mood} size={size} variant={variant} />
            </Actor>
          );
        })}
        {scene.prop ? (
          <Animated.View
            style={{ transform: [{ translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) }] }}
          >
            <PropArt prop={scene.prop} size={size * 0.5} />
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

/** Nhún nhẹ một khối bất kỳ (linh vật, sticker…). */
export function Bob({ children, ms = 1800 }: { children: React.ReactNode; ms?: number }) {
  const still = useReducedMotion();
  const v = useLoop(still, ms);
  return (
    <Animated.View
      style={{ transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) }] }}
    >
      {children}
    </Animated.View>
  );
}
