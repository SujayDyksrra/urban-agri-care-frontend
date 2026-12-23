import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraGate, CameraStage, HintCard, Shutter, useLeafCamera } from '../components/LeafCamera';
import { useReducedMotion } from '../components/Motion';
import PlantNameCard from '../components/PlantNameCard';
import { Button, Icon, goBack, type IconName } from '../components/Ui';
import { apiMode, errorText } from '../services/api/client';
import { MAX_PLANT_PHOTOS, identifyPlant, type Identified, type Organ } from '../services/api/diagnose';
import { cameraHint, problemHint } from '../services/insight/camera';
import { L } from '../services/insight/text';
import { forgetFrame, keepPhoto } from '../services/storage/photos';
import { buzz } from '../services/haptics';
import { t } from '../i18n';
import { font, lineHeight, theme, themed, type } from '../theme';
import { useThemeVersion } from '../useThemeVersion';

/** Good frames in a row before the plant is named by itself. They are sent together, which is surer than one photo. */
const READY_FRAMES = 2;
const demoPlant: Identified = { status: 'named', supported: false, plant: { commonName: 'Mango', scientificName: 'Mangifera indica', family: 'Anacardiaceae', confidence: 'high', score: 0.91, alternatives: [], photos: [] } };

type Answer = Identified | { status: 'error'; text: string };

/**
 * "What plant is this?": point the camera at a plant and Pl@ntNet names it. It never diagnoses; a plant the disease
 * model knows gets a "Check for disease" button into the normal scan. Frames are judged on our own server, so
 * Pl@ntNet's free daily quota is only used once per plant.
 */
export default function PlantFinder() {
  useThemeVersion();
  return <CameraGate why={L('The camera is used to see the plant. Photos are sent to Pl@ntNet to find its name, and are not saved in the app.', 'Kamera digunakan untuk melihat pokok. Gambar dihantar ke Pl@ntNet untuk mencari namanya, dan tidak disimpan dalam aplikasi.')} onBack={goBack}><Finder /></CameraGate>;
}

function Finder() {
  const insets = useSafeAreaInsets();
  const [organ, setOrgan] = useState<Organ>('leaf');
  const [phase, setPhase] = useState<'looking' | 'naming' | 'answer'>('looking');
  const [answer, setAnswer] = useState<Answer | null>(null);
  /** The photo shown behind the answer. */
  const [still, setStill] = useState<string | null>(null);
  /** Photos already used for this plant; another angle is added to them. */
  const shots = useRef<string[]>([]);
  const [angles, setAngles] = useState(0);
  const good = useRef<string[]>([]);
  const request = useRef<AbortController | null>(null);
  const naming = useRef(false);
  const start = useRef<() => void>(() => undefined);

  const control = useLeafCamera(phase === 'looking', (uri) => {
    if (organ !== 'leaf' || naming.current) return false;
    good.current.push(uri);
    if (good.current.length >= READY_FRAMES) start.current();
    return true;
  });
  const { frame, shoot } = control;
  // A bad frame breaks the row: the plant is only named from a view that stayed good.
  useEffect(() => { if (frame && frame.status !== 'ready' && !naming.current) { good.current.forEach(forgetFrame); good.current = []; } }, [frame]);
  useEffect(() => { if (frame?.status === 'ready') buzz('lock'); }, [frame?.status]);
  useEffect(() => () => { request.current?.abort(); [...shots.current, ...good.current].forEach(forgetFrame); }, []);

  const name = useCallback(async () => {
    if (naming.current) return;
    naming.current = true;
    setPhase('naming');
    const controller = new AbortController(); request.current = controller;
    const sharp = await shoot();
    if (controller.signal.aborted) return;
    if (sharp?.uri) setStill(sharp.uri);
    // The newest full-quality photo first, then the good frames before it, then earlier angles.
    const photos = [...(sharp?.uri ? [sharp.uri] : []), ...good.current.reverse(), ...shots.current].slice(0, MAX_PLANT_PHOTOS);
    good.current = []; shots.current = photos; setAngles(photos.length);
    let next: Answer;
    try {
      if (!photos.length) next = { status: 'error', text: L('The camera did not give a picture. Try again.', 'Kamera tidak memberi gambar. Cuba lagi.') };
      else if (apiMode !== 'live') { await new Promise((resolve) => setTimeout(resolve, 1500)); next = demoPlant; }
      else next = await identifyPlant(photos, organ, controller.signal);
    } catch (cause) { next = { status: 'error', text: errorText(cause) }; }
    if (controller.signal.aborted) return;
    naming.current = false;
    buzz(next.status === 'named' ? 'match' : 'warn');
    setAnswer(next); setPhase('answer');
  }, [organ, shoot]);
  useEffect(() => { start.current = () => void name(); }, [name]);

  const look = (keepShots: boolean) => {
    if (!keepShots) { shots.current.forEach(forgetFrame); shots.current = []; }
    setAnswer(null); setStill(null); setPhase('looking');
  };
  const checkDisease = async () => {
    if (!still || answer?.status !== 'named') return;
    const photo = await keepPhoto(still).catch(() => still);
    router.replace({ pathname: '/scan', params: { photo, ...(answer.crop ? { crop: answer.crop } : {}) } });
  };

  const ready = frame?.status === 'ready' && organ === 'leaf';
  return <CameraStage control={control} onBack={goBack} outline={phase === 'answer' ? null : phase === 'naming' ? 'working' : ready ? 'locked' : 'looking'}
    badge={<Text style={s.badge}>{L('What plant is this?', 'Ini pokok apa?')}</Text>}>
    {phase === 'answer' && still ? <Image source={{ uri: still }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
    {phase === 'looking' ? <View style={[s.bottom, { paddingBottom: insets.bottom + 18 }]}>
      <View style={s.organs}>{([['leaf', L('Leaf', 'Daun'), 'leaf-outline'], ['flower', L('Flower', 'Bunga'), 'flower-outline'], ['fruit', L('Fruit', 'Buah'), 'nutrition-outline']] as [Organ, string, IconName][]).map(([key, label, icon]) => {
        const on = organ === key;
        return <Pressable key={key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setOrgan(key)} style={[s.organ, on && s.organOn]}><Icon name={icon} size={17} color={on ? '#1F2A20' : '#fff'} /><Text style={[s.organText, on && { color: '#1F2A20' }]}>{label}</Text></Pressable>;
      })}</View>
      <HintCard hint={cameraHint({ frame, failed: control.failed, waitingMs: control.waitingMs, use: 'name', organ })} />
      <Shutter label={L('Name this plant', 'Namakan pokok ini')} good={ready} busy={false} onPress={() => void name()} />
    </View> : null}
    {phase === 'naming' ? <View style={[s.bottom, { paddingBottom: insets.bottom + 40 }]}>
      <HintCard hint={{ tone: 'good', title: L('Finding its name…', 'Mencari namanya…'), body: L('Comparing with Pl@ntNet\'s photos of plants from around the world.', 'Membandingkan dengan gambar tumbuhan Pl@ntNet dari seluruh dunia.') }} />
    </View> : null}
    {phase === 'answer' && answer ? <AnswerSheet>
      {answer.status === 'named' ? <>
        <PlantNameCard plant={answer.plant} />
        <View style={{ height: 12 }} />
        {answer.supported ? <><Text style={s.note}>{L('Your app can also check this plant for diseases.', 'Aplikasi anda juga boleh memeriksa penyakit pokok ini.')}</Text><Button label={L('Check for disease', 'Periksa penyakit')} icon="medkit-outline" onPress={() => void checkDisease()} /></> : null}
        {answer.plant.confidence !== 'high' && angles < MAX_PLANT_PHOTOS ? <Button label={L('Add another angle for a surer name', 'Tambah sudut lain untuk nama yang lebih pasti')} icon="camera-reverse-outline" onPress={() => look(true)} outline={answer.supported} /> : null}
        <Button label={L('Scan another plant', 'Imbas pokok lain')} icon="scan-outline" onPress={() => look(false)} outline={answer.supported || (answer.plant.confidence !== 'high' && angles < MAX_PLANT_PHOTOS)} />
      </> : <>
        <NoName answer={answer} />
        <Button label={L('Try again', 'Cuba lagi')} icon="refresh" onPress={() => look(false)} />
      </>}
    </AnswerSheet> : null}
  </CameraStage>;
}

/** Why there is no name, in plain words. */
function NoName({ answer }: { answer: Exclude<Answer, { status: 'named' }> }) {
  const fault = answer.status === 'unknown' && answer.problem ? problemHint(answer.problem) : null;
  const words: { icon: IconName; title: string; body: string } = answer.status === 'not_leaf'
    ? { icon: 'close-circle-outline', title: L('This is not a leaf or a plant', 'Ini bukan daun atau tumbuhan'), body: L('Fill the outline with one leaf, flower or fruit.', 'Penuhkan bingkai dengan satu daun, bunga atau buah.') }
    : answer.status === 'unavailable'
      ? { icon: 'time-outline', title: L('Plant naming is not available right now', 'Penamaan pokok tidak tersedia sekarang'), body: L('The free daily limit may be used up. It starts again at 8 in the morning, Malaysian time.', 'Had harian percuma mungkin sudah habis. Ia bermula semula pada pukul 8 pagi waktu Malaysia.') }
      : answer.status === 'error'
        ? { icon: 'cloud-offline-outline', title: L('No answer this time', 'Tiada jawapan kali ini'), body: answer.text }
        : { icon: 'help-circle-outline', title: fault ? fault.title : L('A plant, but we can\'t tell which one', 'Tumbuhan, tetapi kami tidak pasti yang mana'), body: fault ? fault.body : L('Try one leaf on a plain background, or its flower or fruit.', 'Cuba satu daun dengan latar kosong, atau bunga atau buahnya.') };
  return <View style={s.none}><Icon name={words.icon} size={40} color={theme.warning} /><Text style={s.noneTitle}>{words.title}</Text><Text style={s.noneBody}>{t(words.body)}</Text></View>;
}

/** The answer slides up over the frozen photo. */
function AnswerSheet({ children }: { children: React.ReactNode }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [up] = useState(() => new Animated.Value(0));
  useEffect(() => { Animated.timing(up, { toValue: 1, duration: reduced ? 0 : 420, easing: Easing.out(Easing.back(1.1)), useNativeDriver: true }).start(); }, [up, reduced]);
  return <Animated.View accessibilityLiveRegion="polite" style={[s.sheet, { maxHeight: height * 0.7, transform: [{ translateY: up.interpolate({ inputRange: [0, 1], outputRange: [height * 0.7, 0] }) }] }]}>
    <View style={s.handle} />
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 34 }}>{children}</ScrollView>
  </Animated.View>;
}

const s = themed(() => StyleSheet.create({
  badge: { color: '#fff', fontFamily: font.semibold, fontSize: type.small },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, alignItems: 'center', gap: 14 },
  organs: { flexDirection: 'row', gap: 8 },
  organ: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(11,16,11,0.6)' },
  organOn: { backgroundColor: '#7BE08A' },
  organText: { color: '#fff', fontFamily: font.semibold, fontSize: type.small },
  // The extra 24 px below hides the gap when the sheet overshoots a little at the end of its slide.
  sheet: { position: 'absolute', left: 0, right: 0, bottom: -24, backgroundColor: theme.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: theme.border, marginTop: 10, marginBottom: 12 },
  note: { fontFamily: font.regular, fontSize: type.body, lineHeight: lineHeight(type.body), color: theme.muted, marginBottom: 4 },
  none: { alignItems: 'center', gap: 8, paddingVertical: 8, marginBottom: 10 },
  noneTitle: { fontFamily: font.bold, fontSize: type.display, color: theme.text, textAlign: 'center' },
  noneBody: { fontFamily: font.regular, fontSize: type.body, lineHeight: lineHeight(type.body), color: theme.muted, textAlign: 'center' },
}));
