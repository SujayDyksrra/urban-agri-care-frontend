import { useEffect, useState } from 'react';
import { Animated, Easing, Image, ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import { plantNamesMs } from '../data/plantNamesMs';
import { lang, t } from '../i18n';
import { L } from '../services/insight/text';
import type { OtherPlant, PlantPhoto } from '../services/api/client';
import { font, lineHeight, statusColors, theme, themed, type } from '../theme';
import { useReducedMotion } from './Motion';
import { Icon } from './Ui';

/** The plant's everyday name in the app language, when the app knows a Malay one. */
export const plantName = (plant: { commonName: string; scientificName: string }) => (lang === 'ms' ? plantNamesMs[plant.scientificName] ?? plant.commonName : plant.commonName);
const percent = (score?: number) => (score === undefined ? '' : `${Math.round(score * 100)}%`);

/** How sure Pl@ntNet is, as a bar that fills up. */
function MatchBar({ score, colour }: { score: number; colour: string }) {
  const reduced = useReducedMotion();
  const [grow] = useState(() => new Animated.Value(0));
  const [width, setWidth] = useState(0);
  useEffect(() => { Animated.timing(grow, { toValue: score, duration: reduced ? 0 : 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [grow, score, reduced]);
  return <View style={s.track} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
    <Animated.View style={[s.fill, { backgroundColor: colour, transform: [{ translateX: grow.interpolate({ inputRange: [0, 1], outputRange: [-width, 0] }) }] }]} />
  </View>;
}

function Photo({ photo, size, name }: { photo?: PlantPhoto; size: number; name: string }) {
  const [failed, setFailed] = useState(false);
  if (!photo || failed) return <View style={[s.photo, s.noPhoto, { width: size, height: size }]}><Icon name="leaf-outline" size={size / 3} color={theme.sage} /></View>;
  return <Image accessibilityLabel={name} source={{ uri: photo.url }} onError={() => setFailed(true)} style={[s.photo, { width: size, height: size }]} />;
}

/**
 * A plant named by Pl@ntNet: name, how sure, example photos to compare with, and the next guesses when it is not sure.
 * Tapping another guess shows that plant instead.
 */
export default function PlantNameCard({ plant }: { plant: OtherPlant }) {
  const all = [{ ...plant }, ...plant.alternatives];
  const [picked, setPicked] = useState(0);
  const shown = all[picked] ?? all[0];
  const sure = picked === 0 ? plant.confidence : 'low';
  const colour = statusColors(sure === 'high' ? 'Healthy' : 'Uncertain').main;
  const name = plantName(shown);
  const credit = [...new Set(shown.photos.map((p) => p.author).filter(Boolean))].slice(0, 3).join(', ');
  return <View>
    <View style={s.head}>
      <View style={{ flex: 1 }}>
        <Text style={s.kicker}>{sure === 'high' ? L('This is', 'Ini ialah') : L('This looks most like', 'Ini paling menyerupai')}</Text>
        <Text style={s.name} accessibilityRole="header">{name}</Text>
        {shown.scientificName ? <Text style={s.sci}>{shown.scientificName}{picked === 0 && plant.family ? ` · ${plant.family}` : ''}</Text> : null}
      </View>
      {shown.score !== undefined ? <View style={s.score}><Text style={[s.scoreText, { color: colour }]}>{percent(shown.score)}</Text><Text style={s.scoreLabel}>{L('match', 'padanan')}</Text></View> : null}
    </View>
    {shown.score !== undefined ? <MatchBar key={picked} score={shown.score} colour={colour} /> : null}
    {shown.photos.length ? <>
      <Text style={s.label}>{L('Compare with these photos', 'Bandingkan dengan gambar ini')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{shown.photos.map((photo) => <Photo key={photo.url} photo={photo} size={96} name={name} />)}</ScrollView>
      <Text style={s.credit}>{L('Photos', 'Gambar')}: {credit ? `${credit}, ` : ''}Pl@ntNet{shown.photos[0].license ? ` (${shown.photos[0].license.toUpperCase()})` : ''}</Text>
    </> : null}
    {plant.confidence !== 'high' && all.length > 1 ? <>
      <Text style={s.label}>{L('It could also be. Tap to compare.', 'Mungkin juga. Ketik untuk bandingkan.')}</Text>
      {all.map((item, i) => i === picked ? null : <Pressable key={item.scientificName || item.commonName} accessibilityRole="button" onPress={() => setPicked(i)} style={({ pressed }) => [s.alt, pressed && { opacity: 0.7 }]}>
        <Photo photo={item.photos[0]} size={44} name={plantName(item)} />
        <View style={{ flex: 1 }}><Text style={s.altName}>{plantName(item)}</Text>{item.scientificName ? <Text style={s.altSci}>{item.scientificName}</Text> : null}</View>
        <Text style={s.altPct}>{percent(item.score)}</Text>
      </Pressable>)}
    </> : null}
    <Text style={s.credit}>{t('Named by Pl@ntNet')}</Text>
  </View>;
}

const s = themed(() => StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  kicker: { fontFamily: font.semibold, fontSize: type.small, color: theme.muted },
  name: { fontFamily: font.bold, fontSize: 26, lineHeight: 32, letterSpacing: -0.4, color: theme.text },
  sci: { fontFamily: font.regular, fontStyle: 'italic', fontSize: type.body, color: theme.muted, marginTop: 1 },
  score: { alignItems: 'flex-end' },
  scoreText: { fontFamily: font.bold, fontSize: 26, lineHeight: 32 },
  scoreLabel: { fontFamily: font.medium, fontSize: type.caption, color: theme.muted },
  track: { height: 8, borderRadius: 4, backgroundColor: theme.surfaceAlt, overflow: 'hidden', marginTop: 10 },
  fill: { width: '100%', height: 8, borderRadius: 4 },
  label: { fontFamily: font.semibold, fontSize: type.small, color: theme.text, marginTop: 14, marginBottom: 8 },
  photo: { borderRadius: 14, backgroundColor: theme.primarySoft },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  credit: { fontFamily: font.regular, fontSize: type.caption, lineHeight: lineHeight(type.caption), color: theme.muted, marginTop: 6 },
  alt: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  altName: { fontFamily: font.semibold, fontSize: type.body, color: theme.text },
  altSci: { fontFamily: font.regular, fontStyle: 'italic', fontSize: type.small, color: theme.muted },
  altPct: { fontFamily: font.semibold, fontSize: type.body, color: theme.muted },
}));
