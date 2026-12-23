import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Banner, Button, Card, Icon, Page, goBack, type IconName } from '../components/Ui';
import { font, lineHeight, shadow, theme, type, themed } from '../theme';
import LeafCamera from '../components/LeafCamera';
import PersistedPhoto from '../components/PersistedPhoto';
import PlantGrowthLoader from '../components/PlantGrowthLoader';
import { PressScale } from '../components/Motion';
import PlantNameCard from '../components/PlantNameCard';
import PlantQuestion from '../components/PlantQuestion';
import { ApiError, apiMode, errorText, type OtherPlant } from '../services/api/client';
import { checkPhoto, diagnosePhoto, identifyPlant, toDiagnosis, type PhotoProblem } from '../services/api/diagnose';
import { problemHint } from '../services/insight/camera';
import { cropName, isScanCrop, recentCrops, savedCrop, type CropAnswer, type ScanCrop } from '../services/plants/crops';
import { uid } from '../services/plants/resolve';
import { choosePhoto, keepPhoto } from '../services/storage/photos';
import { useLocalStore } from '../services/storage/LocalStore';
import type { Diagnosis } from '../types/models';
import { useThemeVersion } from '../useThemeVersion';
import { t } from '../i18n';
import { L } from '../services/insight/text';

/** Three steps to a photo the model can read, in the order you do them. */
const tips: { icon: IconName; label: string; hint: string }[] = [
  { icon: 'leaf-outline', label: 'Pick one sick leaf', hint: 'The one with the clearest spots' },
  { icon: 'sunny-outline', label: 'Find good light', hint: 'Daylight, no shadow on the leaf' },
  { icon: 'expand-outline', label: 'Fill the frame', hint: 'Get close and hold still' },
];

/** A camera photo is sent back at most this many times. After that it always gets an answer. */
const MAX_RETAKES = 2;
/** The plant question appears after this long even when the photo check is still running (a sleeping server). */
const CHECK_WAIT_MS = 2500;

type Fault = PhotoProblem | 'not_leaf';
type Step =
  | { name: 'start' }
  | { name: 'camera' }
  | { name: 'checking' }
  | { name: 'fault'; fault: Fault }
  | { name: 'ask'; again?: boolean; likely?: ScanCrop[] }
  | { name: 'running'; label: string }
  /** Another plant altogether, named by Pl@ntNet. `crop`: what the user had answered. */
  | { name: 'other'; plant: OtherPlant; crop: CropAnswer }
  /** `crop`: the diagnosis for this answer failed, so Retry runs it again. */
  | { name: 'error'; text: string; retry?: () => void; crop?: CropAnswer };

export default function Scan() {
  useThemeVersion();
  return apiMode === 'live' ? <LiveScan /> : <DemoScan />;
}

/** Live: photo, a quick check of the photo itself, "Which plant is this?", then the diagnosis. */
function LiveScan() {
  const { data, update } = useLocalStore();
  // "Check for disease" on the plant scanner brings its photo and, when it is clear, the plant.
  const from = useLocalSearchParams<{ photo?: string; crop?: string; plantId?: string }>();
  // "Check this plant" on a saved plant: its crop is known, so the plant question is skipped and the result is kept with it.
  const [plantId, setPlantId] = useState(from.plantId ?? '');
  const saved = data.plants.find((item) => item.id === plantId);
  const known = savedCrop(saved);
  const [photo, setPhoto] = useState<string | null>(from.photo ?? null);
  const [source, setSource] = useState<'camera' | 'gallery'>('camera');
  const [step, setStep] = useState<Step>(from.photo ? { name: 'ask', likely: isScanCrop(from.crop) ? [from.crop] : [] } : { name: 'start' });
  /** Retakes already asked for in this scan. */
  const [retakes, setRetakes] = useState(0);
  const [lastFault, setLastFault] = useState<Fault | null>(null);
  // "Use this photo anyway" and "check it anyway": the server answers without judging the photo again.
  const force = useRef(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const newRequest = () => { request.current?.abort(); request.current = new AbortController(); return request.current; };

  const diagnose = useCallback(async (uri: string, taken: 'camera' | 'gallery', crop: CropAnswer) => {
    const controller = newRequest();
    setStep({ name: 'running', label: 'Analyzing leaf…' });
    try {
      const result = await diagnosePhoto(uri, { source: taken, crop, force: force.current }, controller.signal);
      const { diagnosis, guidance } = toDiagnosis(result, uid('scan'), uri);
      const kept: Diagnosis = { ...diagnosis, ...(taken === 'gallery' ? { fromGallery: true } : {}), ...(saved && crop === known ? { plantId: saved.id } : {}) };
      await update((data) => ({ ...data, diagnoses: [...data.diagnoses, kept], guidance: guidance ? [...data.guidance.filter((item) => item.id !== guidance.id), guidance] : data.guidance }));
      if (!controller.signal.aborted) router.replace({ pathname: '/result', params: { id: diagnosis.id } });
    } catch (cause) {
      if (controller.signal.aborted) return;
      if (cause instanceof ApiError && cause.plant) return setStep({ name: 'other', plant: cause.plant, crop });
      if (cause instanceof ApiError && cause.why?.kind === 'which_plant') return setStep({ name: 'ask', again: true, likely: cause.why.likely });
      if (cause instanceof ApiError && cause.why?.kind === 'not_leaf') return setStep({ name: 'fault', fault: 'not_leaf' });
      if (!(cause instanceof ApiError)) console.error('[scan] save/navigate failed:', cause);
      setStep({ name: 'error', text: cause instanceof ApiError ? errorText(cause) : t('Could not save. Try again.'), crop });
    }
  }, [update, saved, known]);

  /** The photo is fine: ask which plant it is, unless the scan started from a saved plant. */
  const proceed = useCallback((uri: string, taken: 'camera' | 'gallery') => {
    if (known) void diagnose(uri, taken, known); else setStep({ name: 'ask' });
  }, [diagnose, known]);

  /** Looks at the photo itself first, so nobody answers a question about a photo that can't be read. */
  const check = useCallback(async (uri: string, taken: 'camera' | 'gallery', asked: number) => {
    const controller = newRequest();
    force.current = false;
    // After the last retake a camera photo is treated like a gallery one: its light and focus are no longer judged,
    // only whether it shows a leaf at all.
    const judgedAs = taken === 'camera' && asked >= MAX_RETAKES ? 'gallery' : taken;
    setStep({ name: 'checking' });
    let answered = false;
    const slow = setTimeout(() => { if (!known && !controller.signal.aborted) setStep({ name: 'ask' }); }, CHECK_WAIT_MS);
    try {
      const result = await checkPhoto(uri, judgedAs, controller.signal);
      answered = true;
      if (controller.signal.aborted) return;
      if (result.status === 'ok') proceed(uri, taken);
      else setStep({ name: 'fault', fault: result.status === 'retake' ? result.problem : 'not_leaf' });
    } catch {
      // The check is a help, not a gate: without it the diagnosis itself decides.
      if (!controller.signal.aborted && !answered) proceed(uri, taken);
    } finally { clearTimeout(slow); }
  }, [known, proceed]);

  const fromGallery = async () => {
    try {
      const uri = await choosePhoto('library');
      if (!uri) return;
      setPhoto(uri); setSource('gallery'); setRetakes(0); setLastFault(null);
      void check(uri, 'gallery', 0);
    } catch (cause) { setStep({ name: 'error', text: cause instanceof Error ? t(cause.message) : t('Something went wrong. Try again.'), retry: () => void fromGallery() }); }
  };
  const fromCamera = async (shot: { uri: string; width?: number; height?: number }) => {
    const uri = await keepPhoto(shot.uri, { ...shot, mimeType: 'image/jpeg' }).catch(() => shot.uri);
    setPhoto(uri); setSource('camera');
    void check(uri, 'camera', retakes);
  };
  const openCamera = () => { request.current?.abort(); setRetakes(0); setLastFault(null); setStep({ name: 'camera' }); };
  const retake = (fault: Fault) => { setRetakes((n) => n + 1); setLastFault(fault); setStep({ name: 'camera' }); };
  const useAnyway = () => { force.current = true; if (photo) proceed(photo, source); };
  /** Names a plant the disease model does not know, from the same photo. */
  const nameIt = async () => {
    if (!photo) return;
    const controller = newRequest();
    setStep({ name: 'running', label: 'Naming the plant…' });
    try {
      const found = await identifyPlant([photo], 'leaf', controller.signal);
      if (controller.signal.aborted) return;
      if (found.status === 'named') setStep({ name: 'other', plant: found.plant, crop: 'unknown' });
      else setStep({ name: 'error', text: found.status === 'unavailable' ? t('Plant naming is not available right now. The daily limit may be used up. Please try again later.') : t('This looks like a plant, but we can\'t tell which one.'), retry: () => void nameIt() });
    } catch (cause) { if (!controller.signal.aborted) setStep({ name: 'error', text: errorText(cause), retry: () => void nameIt() }); }
  };
  const answer = (crop: CropAnswer) => {
    if (!photo) return;
    // Asked a second time, "best guess" means: answer anyway.
    if (step.name === 'ask' && step.again && crop === 'unknown') force.current = true;
    void diagnose(photo, source, crop);
  };

  if (step.name === 'camera') return <LeafCamera onPhoto={(shot) => void fromCamera(shot)} onGallery={() => void fromGallery()}
    retake={lastFault ? { problem: lastFault, count: retakes, max: MAX_RETAKES } : undefined}
    onBack={() => setStep(photo && lastFault ? { name: 'fault', fault: lastFault } : { name: 'start' })} />;

  const working = step.name === 'running' || step.name === 'checking';
  const startOver = <><Button label="Take Photo" icon="camera-outline" onPress={openCamera} outline={step.name !== 'start'} /><Button label="Choose from Gallery" icon="images-outline" onPress={() => void fromGallery()} outline /></>;
  return <Page title={working ? 'Analyzing Leaf' : 'Scan Leaf'} back>
    {photo && step.name !== 'start' ? <View style={{ marginBottom: 14 }}><PersistedPhoto uri={photo} height={step.name === 'ask' ? 150 : 220} cover /></View> : null}

    {step.name === 'start' ? <>
      {saved && known ? <View style={s.saved}>
        <Icon name="leaf" size={20} />
        <View style={{ flex: 1 }}><Text style={s.tipText}>{L(`Checking ${saved.name}`, `Memeriksa ${saved.name}`)}</Text><Text style={s.tipHint}>{L('The result is saved with this plant.', 'Hasilnya disimpan bersama pokok ini.')}</Text></View>
        <PressScale accessibilityRole="button" onPress={() => setPlantId('')} style={s.change}><Text style={s.changeText}>{L('Other plant', 'Pokok lain')}</Text></PressScale>
      </View> : null}
      <View style={s.tips}>{tips.map((tip, i) => <View key={tip.label} style={s.tip}>
        <View style={s.tipNum}><Text style={s.tipNumText}>{i + 1}</Text></View>
        <View style={s.tipIcon}><Icon name={tip.icon} size={22} /></View>
        <View style={{ flex: 1 }}><Text style={s.tipText}>{t(tip.label)}</Text><Text style={s.tipHint}>{t(tip.hint)}</Text></View>
      </View>)}</View>
      {startOver}
      <Text style={s.divider}>{L('Another plant, or not sure what it is?', 'Pokok lain, atau tidak pasti pokok apa?')}</Text>
      <Button label={L('What plant is this?', 'Ini pokok apa?')} icon="scan-outline" onPress={() => router.push('/live-scan')} outline />
    </> : null}

    {working ? <>
      <PlantGrowthLoader active stepMs={420} label={t(step.name === 'running' ? step.label : 'Checking the photo…')} />
      <Text style={s.working}>{t(step.name === 'running' ? step.label : 'Checking the photo…')}</Text>
      <Button label="Cancel" icon="close" onPress={() => { request.current?.abort(); goBack(); }} outline />
    </> : null}

    {step.name === 'fault' ? <FaultCard fault={step.fault} gallery={source === 'gallery'} left={MAX_RETAKES - retakes} onRetake={() => retake(step.fault)} onAnother={() => void fromGallery()} onAnyway={useAnyway} /> : null}

    {step.name === 'ask' ? <PlantQuestion key={step.again ? 'again' : 'first'} again={step.again} likely={step.likely} recent={recentCrops(data.diagnoses)} onAnswer={answer} onName={() => void nameIt()} /> : null}

    {step.name === 'other' ? <>
      <Card style={{ marginBottom: 14 }}>
        <PlantNameCard plant={step.plant} />
        <Text style={s.note}>{t('We can only name this plant. Disease checks, care tips and saving are for chilli, pepper, potato, rice and tomato leaves.')}</Text>
      </Card>
      <Button label={isScanCrop(step.crop) ? L(`It is ${t(cropName(step.crop)).toLowerCase()}. Check it anyway`, `Ia ${t(cropName(step.crop)).toLowerCase()}. Periksa juga`) : L('It is one of your 5 plants', 'Ia salah satu daripada 5 pokok anda')} icon="checkmark-circle-outline"
        onPress={() => { force.current = true; if (isScanCrop(step.crop)) answer(step.crop); else setStep({ name: 'ask' }); }} />
      {startOver}
    </> : null}

    {step.name === 'error' ? <><Banner tone="error" text={step.text} /><Button label="Retry" icon="refresh" onPress={() => { if (step.crop) answer(step.crop); else step.retry?.(); }} />{startOver}</> : null}
  </Page>;
}

/** One named fault, how to fix it, and a way on: nobody is ever stuck here. */
function FaultCard({ fault, gallery, left, onRetake, onAnother, onAnyway }: { fault: Fault; gallery: boolean; left: number; onRetake: () => void; onAnother: () => void; onAnyway: () => void }) {
  const notLeaf = fault === 'not_leaf';
  const words = notLeaf
    ? { title: L('This doesn\'t look like a leaf', 'Ini tidak kelihatan seperti daun'), body: gallery ? L('Choose a photo that shows one leaf, or check this one anyway.', 'Pilih gambar yang menunjukkan satu daun, atau periksa juga gambar ini.') : L('Fill the outline with one leaf and try again.', 'Penuhkan bingkai dengan satu daun dan cuba lagi.') }
    : problemHint(fault);
  return <Card style={{ marginBottom: 14 }}>
    <View style={s.faultHead}><View style={s.faultIcon}><Icon name={notLeaf ? 'leaf-outline' : fault === 'too_dark' ? 'moon-outline' : fault === 'too_bright' ? 'sunny-outline' : fault === 'blurry' ? 'aperture-outline' : 'expand-outline'} size={24} color={theme.warning} /></View>
      <View style={{ flex: 1 }}><Text style={s.faultTitle}>{words.title}</Text><Text style={s.faultBody}>{words.body}</Text></View></View>
    {gallery || left <= 0
      ? <Button label={L('Choose another photo', 'Pilih gambar lain')} icon="images-outline" onPress={onAnother} />
      : <Button label={left > 1 ? L('Take it again with live tips', 'Ambil semula dengan tip langsung') : L('Take it one last time', 'Ambil sekali lagi (kali terakhir)')} icon="camera-outline" onPress={onRetake} />}
    <Button label={notLeaf ? L('It is a leaf, check it anyway', 'Ia daun, periksa juga') : L('Use this photo anyway', 'Guna juga gambar ini')} icon="arrow-forward" onPress={onAnyway} outline />
  </Card>;
}

/** Mock mode: no network, a fixed sample diagnosis after one loader cycle. */
function DemoScan() {
  const { update } = useLocalStore();
  const [running, setRunning] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!running) return;
    let active = true;
    const timer = setTimeout(async () => {
      if (process.env.EXPO_PUBLIC_MOCK_SCAN_ERROR === '1') { if (active) { setRunning(false); setError('Demo analysis failed. Retry or return Home.'); } return; }
      const id = `demo-${Date.now()}`;
      const diagnosis: Diagnosis = { id, label: 'Tomato___Early_blight', crop: 'Tomato', condition: 'Early blight', status: 'Unhealthy', confidence: 0.92, createdAt: new Date().toISOString(), isMock: true };
      try { await update((data) => ({ ...data, diagnoses: [...data.diagnoses, diagnosis] })); if (active) router.replace({ pathname: '/result', params: { id } }); }
      catch { if (active) { setRunning(false); setError('Could not save demo diagnosis. Please retry.'); } }
    }, 3400); // one full growth cycle (8 × 420 ms) in demo mode
    return () => { active = false; clearTimeout(timer); };
  }, [running, update]);
  return <Page title="Analyzing Leaf" back>
    <PlantGrowthLoader active={running} stepMs={420} />
    {error ? <Banner tone="error" text={error} /> : null}
    <Button label={error ? 'Retry Demo' : 'Cancel'} icon={error ? 'refresh' : 'close'} onPress={() => error ? (setError(''), setRunning(true)) : goBack()} outline />
  </Page>;
}

const s = themed(() => StyleSheet.create({
  tips: { gap: 8, marginBottom: 16 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: theme.surface, ...shadow },
  tipNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: theme.primary, alignItems: 'center', justifyContent: 'center' },
  tipNumText: { fontFamily: font.bold, fontSize: type.small, color: '#fff' },
  tipIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: theme.primarySoft, alignItems: 'center', justifyContent: 'center' },
  tipText: { fontFamily: font.semibold, fontSize: type.body, color: theme.text },
  tipHint: { fontFamily: font.regular, fontSize: type.small, color: theme.muted, marginTop: 2 },
  saved: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, backgroundColor: theme.primarySoft, marginBottom: 12 },
  change: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  changeText: { fontFamily: font.semibold, fontSize: type.small, color: theme.primary },
  divider: { fontFamily: font.medium, fontSize: type.small, color: theme.muted, textAlign: 'center', marginTop: 16, marginBottom: 6 },
  working: { fontFamily: font.semibold, fontSize: type.body, color: theme.text, textAlign: 'center', marginBottom: 14 },
  note: { fontFamily: font.regular, fontSize: type.small, lineHeight: lineHeight(type.small), color: theme.muted, marginTop: 12 },
  faultHead: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  faultIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: theme.warningSoft, alignItems: 'center', justifyContent: 'center' },
  faultTitle: { fontFamily: font.bold, fontSize: type.title, color: theme.text },
  faultBody: { fontFamily: font.regular, fontSize: type.body, lineHeight: lineHeight(type.body), color: theme.muted, marginTop: 2 },
}));
