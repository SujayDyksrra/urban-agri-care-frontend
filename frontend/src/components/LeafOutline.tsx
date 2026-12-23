import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useReducedMotion } from './Motion';

export type OutlineState = 'looking' | 'locked' | 'working';
const GREEN = '#7BE08A';
const WHITE = '#FFFFFF';
/** Side veins, as fractions of the leaf's length from the stem. */
const VEINS = [0.24, 0.4, 0.56, 0.72];

/**
 * A leaf drawn over the camera. It breathes while looking, snaps green with its veins when the view is good, and a band
 * of light sweeps through it while the photo is being read. Only opacity and movement are animated, so it stays smooth.
 */
export default function LeafOutline({ size, state }: { size: number; state: OutlineState }) {
  const reduced = useReducedMotion();
  const [breath] = useState(() => new Animated.Value(0));
  const [lock] = useState(() => new Animated.Value(0));
  const [sweep] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (state !== 'looking' || reduced) { breath.stopAnimation(); breath.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breath, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(breath, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [state, reduced, breath]);

  useEffect(() => {
    const to = state === 'looking' ? 0 : 1;
    if (reduced) { lock.setValue(to); return; }
    Animated.spring(lock, { toValue: to, friction: 5, tension: 90, useNativeDriver: true }).start();
  }, [state, reduced, lock]);

  useEffect(() => {
    if (state !== 'working' || reduced) { sweep.stopAnimation(); sweep.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [state, reduced, sweep]);

  // A square with two round corners, turned 45 degrees, is a leaf with its tip up. Its diagonal is the leaf's length.
  const side = size / Math.SQRT2;
  const shape = { width: side, height: side, borderTopRightRadius: side * 0.68, borderBottomLeftRadius: side * 0.68, borderTopLeftRadius: side * 0.06, borderBottomRightRadius: side * 0.06 };
  const scale = Animated.multiply(breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }), lock.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }));
  const white = lock.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0], extrapolate: 'clamp' });
  const green = lock.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });

  const lines = (colour: string) => <View style={[StyleSheet.absoluteFill, st.centre]}>
    <View style={{ position: 'absolute', width: 2, height: size * 0.8, borderRadius: 1, backgroundColor: colour, opacity: 0.7 }} />
    {VEINS.map((at) => {
      const reach = size * 0.26 * (1 - Math.abs(at - 0.42) * 1.1);
      return [-1, 1].map((dir) => <View key={`${at}${dir}`} style={{ position: 'absolute', width: reach, height: 1.5, borderRadius: 1, backgroundColor: colour, opacity: 0.55, top: size / 2 + size * 0.36 - at * size * 0.8, transform: [{ translateX: dir * reach * 0.44 }, { rotate: `${dir * -32}deg` }] }} />);
    })}
  </View>;

  return <Animated.View pointerEvents="none" accessible={false} style={[st.centre, { width: size, height: size, transform: [{ scale }] }]}>
    <Animated.View style={[st.centre, StyleSheet.absoluteFill, { opacity: white }]}>
      <View style={[shape, { borderWidth: 2.5, borderColor: WHITE, transform: [{ rotate: '45deg' }] }]} />
    </Animated.View>
    <Animated.View style={[st.centre, StyleSheet.absoluteFill, { opacity: green }]}>
      <View style={[shape, st.centre, { overflow: 'hidden', borderWidth: 3.5, borderColor: GREEN, backgroundColor: 'rgba(123,224,138,0.10)', transform: [{ rotate: '45deg' }] }]}>
        {state === 'working' ? <View style={[st.centre, { width: size, height: size, transform: [{ rotate: '-45deg' }] }]}>
          <Animated.View style={{ position: 'absolute', width: size, height: size * 0.16, transform: [{ translateY: sweep.interpolate({ inputRange: [0, 1], outputRange: [size * 0.6, -size * 0.6] }) }] }}>
            {[0.08, 0.2, 0.45, 0.2, 0.08].map((opacity, i) => <View key={i} style={{ flex: 1, backgroundColor: GREEN, opacity }} />)}
          </Animated.View>
        </View> : null}
      </View>
      {lines(GREEN)}
    </Animated.View>
  </Animated.View>;
}

const st = StyleSheet.create({ centre: { alignItems: 'center', justifyContent: 'center' } });
