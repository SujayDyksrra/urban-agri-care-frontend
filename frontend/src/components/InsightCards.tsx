import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { dateLocale } from '../i18n';
import { router } from 'expo-router';
import type { Candidate } from '../types/models';
import { Icon } from './Ui';
import { font, lineHeight, shadow, statusColors, theme, type, themed } from '../theme';
import { conditionName } from '../services/insight/explain';
import { nextPhotoTip, secondOpinionIntro } from '../services/insight/secondOpinion';
import { isHealthyLabel } from '../data/labels';
import { formatWhen } from '../utils/dates';
import type { Recovery } from '../services/insight/health';
import { L } from '../services/insight/text';
import { guideImage } from '../data/guideImages';

/** "Why the AI thinks so": the plain-language reasons for a scan. */
export function ExplainCard({ reasons, colour }: { reasons: string[]; colour: string }) {
  if (!reasons.length) return null;
  return <View style={s.card}>
    <View style={s.head}><View style={[s.headIcon, { backgroundColor: colour }]}><Icon name="bulb-outline" size={17} color="#fff" /></View><Text style={s.title}>{L('Why the AI thinks so', 'Kenapa AI fikir begini')}</Text></View>
    {reasons.map((reason, i) => <View key={i} style={s.reason}><View style={[s.dot, { backgroundColor: colour }]} /><Text style={s.text}>{reason}</Text></View>)}
    <Text style={s.note}>{L('Based on where the model looked on your photo (Grad-CAM) and the colours of the leaf. It is a guide, not a lab test.', 'Berdasarkan kawasan yang dilihat model pada gambar anda (Grad-CAM) dan warna daun. Ia panduan, bukan ujian makmal.')}</Text>
  </View>;
}

/** Second opinion: the model's top two guesses side by side, and which photo to take next. */
export function SecondOpinionCard({ guesses, onPick, onRetake, saved, fromGallery = false }: { guesses: [Candidate, Candidate]; onPick?: (label: string, index: 0 | 1) => void; onRetake: () => void; saved: boolean; /** Gallery photo: it can't be retaken, so offer another photo instead of camera tips. */ fromGallery?: boolean }) {
  // A saved result already shows the best guess, so only the runner-up can replace it. Unsaved: either guess can be chosen.
  const canPick = (i: number) => !!onPick && (!saved || i > 0);
  return <View style={[s.card, { borderColor: statusColors('Uncertain').main, borderWidth: 1.5 }]}>
    <View style={s.head}><View style={[s.headIcon, { backgroundColor: statusColors('Uncertain').main }]}><Icon name="git-compare-outline" size={17} color="#fff" /></View><Text style={s.title}>{L('The two closest matches', 'Dua padanan paling hampir')}</Text></View>
    <Text style={s.text}>{secondOpinionIntro(guesses, saved)}</Text>
    <View style={s.pair}>{guesses.map((g, i) => {
      const tone = statusColors(isHealthyLabel(g.label) ? 'Healthy' : 'Unhealthy');
      const pickable = canPick(i);
      return <Pressable key={g.label} disabled={!pickable} accessibilityRole={pickable ? 'button' : undefined} onPress={() => onPick?.(g.label, i as 0 | 1)} style={[s.guess, { backgroundColor: tone.soft }, pickable && !saved && { borderWidth: 1.5, borderColor: tone.main }]}>
        <Text style={s.rank}>{i === 0 ? L('Closest match', 'Paling hampir') : L('Also possible', 'Mungkin juga')}</Text>
        {guideImage(g.label) ? <Image source={guideImage(g.label)} style={s.guessPhoto} accessibilityLabel={L(`Example of ${conditionName(g.label)}`, `Contoh ${conditionName(g.label)}`)} /> : null}
        <Text style={s.guessName} numberOfLines={3}>{conditionName(g.label)}</Text>
        <View style={s.bar}><View style={[s.barFill, { width: `${Math.round(g.confidence * 100)}%`, backgroundColor: tone.main }]} /></View>
        <Text style={[s.pct, { color: tone.main }]}>{Math.round(g.confidence * 100)}%</Text>
        {pickable ? <Text style={s.pick}>{saved ? L('It is this one', 'Yang ini betul') : L('This is it, save it', 'Ini dia, simpan')}</Text> : null}
      </Pressable>;
    })}</View>
    {fromGallery ? null : <View style={s.tip}><Icon name="camera-outline" size={18} color={theme.primary} /><View style={{ flex: 1 }}><Text style={s.tipTitle}>{L('Photo to take next', 'Gambar seterusnya')}</Text><Text style={s.text}>{nextPhotoTip(guesses[0].label, guesses[1].label)}</Text></View></View>}
    <Pressable accessibilityRole="button" onPress={onRetake} style={s.retake}><Icon name={fromGallery ? 'images-outline' : 'scan-outline'} size={16} color="#fff" /><Text style={s.retakeText}>{fromGallery ? L('Choose another photo', 'Pilih gambar lain') : L('Try another photo', 'Cuba gambar lain')}</Text></Pressable>
  </View>;
}

/** Recovery timeline: each rescan as a bar (taller = healthier), oldest left, with the verdict on top. */
export function RecoveryCard({ recovery }: { recovery: Recovery }) {
  if (!recovery.points.length) return null;
  const verdict = { healing: ['trending-up', statusColors('Healthy').main], worsening: ['trending-down', statusColors('Unhealthy').main], steady: ['remove-outline', statusColors('Uncertain').main], new: ['time-outline', theme.muted] } as const;
  const [icon, colour] = verdict[recovery.trend];
  const points = recovery.points.slice(-8);
  return <View style={s.card}>
    <View style={s.head}><View style={[s.headIcon, { backgroundColor: colour }]}><Icon name={icon} size={17} color="#fff" /></View><Text style={s.title}>{L('Recovery timeline', 'Garis masa pemulihan')}</Text></View>
    <Text style={[s.text, { marginBottom: 12 }]}>{recovery.summary}</Text>
    <View style={s.chart}>{points.map((p, i) => {
      const prev = points[i - 1];
      const tone = statusColors(p.status);
      const arrow = prev ? (p.score - prev.score >= 8 ? '▲' : p.score - prev.score <= -8 ? '▼' : '') : '';
      return <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${formatWhen(p.createdAt)}: ${p.score}`} onPress={() => router.push({ pathname: '/result', params: { id: p.id, view: '1' } })} style={s.col}>
        <Text style={[s.colScore, { color: tone.main }]}>{arrow}{p.score}</Text>
        <View style={s.track}><View style={[s.fill, { height: `${Math.max(6, p.score)}%`, backgroundColor: tone.main }]} /></View>
        <Text style={s.colDate} numberOfLines={1}>{new Date(p.createdAt).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' })}</Text>
      </Pressable>;
    })}</View>
    <Text style={s.note}>{L('Leaf score per scan: 100 = healthy, lower = more of the leaf affected. Tap a bar to open that scan.', 'Skor daun bagi setiap imbasan: 100 = sihat, lebih rendah = lebih banyak daun terjejas. Ketik bar untuk membuka imbasan itu.')}</Text>
  </View>;
}

const s = themed(() => StyleSheet.create({
  card: { backgroundColor: theme.surface, borderRadius: 20, padding: 14, marginBottom: 14, ...shadow },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  headIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: font.bold, fontSize: type.body, color: theme.text },
  reason: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  num: { width: 20, height: 20, borderRadius: 10, overflow: 'hidden', textAlign: 'center', backgroundColor: theme.primarySoft, color: theme.primary, fontFamily: font.bold, fontSize: type.caption, lineHeight: 20 },
  dot: { width: 7, height: 7, borderRadius: 4, marginTop: 8 },
  text: { flex: 1, fontFamily: font.regular, fontSize: type.small, color: theme.text, lineHeight: lineHeight(type.small) },
  note: { fontFamily: font.regular, fontSize: type.caption, color: theme.muted, marginTop: 6 },
  pair: { flexDirection: 'row', gap: 10, marginVertical: 12 },
  guess: { flex: 1, borderRadius: 14, padding: 10, gap: 4 },
  rank: { fontFamily: font.semibold, fontSize: type.caption, color: theme.muted },
  guessPhoto: { width: '100%', height: 84, borderRadius: 10, marginTop: 2 },
  guessName: { fontFamily: font.bold, fontSize: type.small, color: theme.text, minHeight: 36 },
  bar: { height: 6, borderRadius: 3, backgroundColor: theme.surface, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },
  pct: { fontFamily: font.bold, fontSize: type.body },
  pick: { fontFamily: font.semibold, fontSize: type.caption, color: theme.primary, textDecorationLine: 'underline' },
  tip: { flexDirection: 'row', gap: 10, backgroundColor: theme.primarySoft, borderRadius: 14, padding: 10, marginBottom: 10 },
  tipTitle: { fontFamily: font.semibold, fontSize: type.small, color: theme.text, marginBottom: 2 },
  retake: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: theme.primary, borderRadius: 999, paddingVertical: 10 },
  retakeText: { fontFamily: font.semibold, fontSize: type.small, color: '#fff' },
  chart: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 130 },
  col: { flex: 1, alignItems: 'center', gap: 4, height: '100%' },
  colScore: { fontFamily: font.bold, fontSize: type.caption },
  track: { flex: 1, width: '70%', maxWidth: 28, borderRadius: 8, backgroundColor: theme.surfaceAlt, justifyContent: 'flex-end', overflow: 'hidden' },
  fill: { width: '100%', borderRadius: 8 },
  colDate: { fontFamily: font.regular, fontSize: type.caption, color: theme.muted },
}));
