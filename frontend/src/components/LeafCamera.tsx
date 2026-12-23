import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { font, lineHeight, theme, type, themed } from '../theme';
import { apiMode } from '../services/api/client';
import { checkFrame, type FrameCheck, type PhotoProblem } from '../services/api/diagnose';
import { cameraHint, problemHint, type CameraHint } from '../services/insight/camera';
import { L } from '../services/insight/text';
import { forgetFrame } from '../services/storage/photos';
import { buzz } from '../services/haptics';
import LeafOutline, { type OutlineState } from './LeafOutline';
import { Button, Icon, Page } from './Ui';

/** Pause between checked frames, so the phone and the server are not flooded. */
const FRAME_GAP_MS = 700;
/** The first frame may wake a sleeping server (Render), so it gets longer than the usual 8 s. */
const FIRST_FRAME_TIMEOUT_MS = 60000;
/** A camera that takes longer than this to give a frame is reported, never waited on forever. */
const CAMERA_TIMEOUT_MS = 6000;

/** Rejects when the promise takes longer than `ms`, so one stuck step can't freeze the camera. */
function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The camera did not give a picture.')), ms);
    promise.then((value) => { clearTimeout(timer); resolve(value); }, (cause) => { clearTimeout(timer); reject(cause); });
  });
}

export type LeafCameraControl = {
  /** Give this to the CameraView as its ref. */
  attach: (view: CameraView | null) => void;
  ready: boolean;
  markReady: () => void;
  frame: FrameCheck | null;
  failed: boolean;
  waitingMs: number;
  /** Takes one full-quality photo, waiting for a frame that is being taken. */
  shoot: () => Promise<{ uri: string; width?: number; height?: number } | null>;
};

/**
 * Checks camera frames one after another while `active`. `onReady` gets the photo of each good frame and keeps it when
 * it returns true; every other frame is deleted.
 */
export function useLeafCamera(active: boolean, onReady?: (uri: string) => boolean): LeafCameraControl {
  const camera = useRef<CameraView | null>(null);
  const [ready, setReady] = useState(false);
  const [focused, setFocused] = useState(true);
  const [frame, setFrame] = useState<FrameCheck | null>(null);
  const [failed, setFailed] = useState(false);
  const [waitingMs, setWaitingMs] = useState(0);
  const busy = useRef(false);
  const answered = useRef(false);
  const keep = useRef(onReady);
  useEffect(() => { keep.current = onReady; });
  // The camera is used even if onCameraReady never fires (some Android phones): after 3 s we try anyway.
  useEffect(() => { const timer = setTimeout(() => setReady(true), 3000); return () => clearTimeout(timer); }, []);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const waiting = active && ready && !frame && !failed;
  useEffect(() => {
    if (!waiting) return;
    const started = Date.now();
    const timer = setInterval(() => setWaitingMs(Date.now() - started), 1000);
    return () => { clearInterval(timer); setWaitingMs(0); };
  }, [waiting]);

  useEffect(() => {
    if (!active || !ready || !focused) return;
    let running = true;
    const controller = new AbortController();
    const loop = async () => {
      let errors = 0;
      while (running) {
        if (!busy.current && camera.current) {
          let uri = '';
          let kept = false;
          try {
            busy.current = true;
            try { uri = (await within(camera.current.takePictureAsync({ quality: 0.6, shutterSound: false }), CAMERA_TIMEOUT_MS))?.uri ?? ''; } finally { busy.current = false; }
            if (!running) break;
            if (!uri) throw new Error('no frame');
            const next: FrameCheck = apiMode === 'live' ? await checkFrame(uri, controller.signal, answered.current ? undefined : FIRST_FRAME_TIMEOUT_MS) : { status: 'ready' };
            answered.current = true;
            if (!running) break;
            errors = 0;
            setFrame(next); setFailed(false);
            if (next.status === 'ready') kept = keep.current?.(uri) ?? false;
          } catch {
            if (!running) break;
            // One slow frame is nothing; two in a row means the live tips are not working.
            errors += 1;
            if (errors >= 2 || !answered.current) { setFrame(null); setFailed(true); }
          } finally { if (uri && !kept) forgetFrame(uri); }
        }
        await new Promise((resolve) => setTimeout(resolve, FRAME_GAP_MS * Math.min(1 + errors, 6)));
      }
    };
    void loop();
    return () => { running = false; controller.abort(); setFrame(null); };
  }, [active, ready, focused]);

  const shoot = useCallback(async () => {
    for (let waited = 0; busy.current && waited < CAMERA_TIMEOUT_MS; waited += 50) await new Promise((resolve) => setTimeout(resolve, 50));
    if (!camera.current) return null;
    busy.current = true;
    try { return await within(camera.current.takePictureAsync({ quality: 0.9, shutterSound: false }), CAMERA_TIMEOUT_MS) ?? null; }
    catch { return null; }
    finally { busy.current = false; }
  }, []);
  const markReady = useCallback(() => setReady(true), []);
  const attach = useCallback((view: CameraView | null) => { camera.current = view; }, []);
  return { attach, ready, markReady, frame, failed, waitingMs, shoot };
}

/** Asks for the camera first; shows `children` once it is allowed. */
export function CameraGate({ why, onBack, fallback, children }: { why: string; onBack: () => void; fallback?: ReactNode; children: ReactNode }) {
  const [permission, requestPermission] = useCameraPermissions();
  if (!permission) return <View style={s.screen} />;
  if (permission.granted) return children;
  return <Page title={L('Camera', 'Kamera')} back>
    <View style={s.permit}><Icon name="camera-outline" size={40} /><Text style={s.permitText}>{permission.canAskAgain ? why : L('The camera is turned off for this app. Turn it on in the phone\'s Settings > Urban Agri-Care > Camera.', 'Kamera dimatikan untuk aplikasi ini. Hidupkan di Tetapan telefon > Urban Agri-Care > Kamera.')}</Text></View>
    {permission.canAskAgain ? <Button label={L('Allow camera', 'Benarkan kamera')} icon="camera-outline" onPress={() => void requestPermission()} /> : null}
    {fallback}
    <Button label="Back" icon="chevron-back" onPress={onBack} outline />
  </Page>;
}

/** The camera picture with the leaf outline on it. `photo` freezes the screen on a taken photo. */
export function CameraStage({ control, outline, badge, onBack, right, children }: { control: LeafCameraControl; outline: OutlineState | null; badge: ReactNode; onBack: () => void; right?: ReactNode; children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { attach, markReady } = control;
  const size = Math.min(width * 0.86, height * 0.46);
  return <View style={s.screen}>
    <CameraView ref={attach} style={StyleSheet.absoluteFill} facing="back" onCameraReady={markReady} animateShutter={false} />
    {outline ? <View style={[s.outline, { top: insets.top + 64, height: height * 0.5 }]} pointerEvents="none"><LeafOutline size={size} state={outline} /></View> : null}
    {children}
    <View style={[s.top, { top: insets.top + 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={L('Back', 'Kembali')} onPress={onBack} hitSlop={8} style={s.round}><Icon name="chevron-back" size={22} color="#fff" /></Pressable>
      <View style={s.badge}>{badge}</View>
      {right ?? <View style={{ width: 40 }} />}
    </View>
  </View>;
}

/** The guidance line: an icon, what is wrong or right, and what to do. */
export function HintCard({ hint }: { hint: CameraHint }) {
  const icon = { good: 'checkmark-circle', fix: 'alert-circle', wait: 'scan-outline', offline: 'cloud-offline-outline' } as const;
  const colour = { good: '#7BE08A', fix: '#FFD166', wait: '#FFFFFF', offline: '#FFB4A8' }[hint.tone];
  return <View accessibilityLiveRegion="polite" style={s.hint}>
    <Icon name={icon[hint.tone]} size={24} color={colour} />
    <View style={{ flex: 1 }}><Text style={s.hintTitle}>{hint.title}</Text>{hint.body ? <Text style={s.hintBody}>{hint.body}</Text> : null}</View>
  </View>;
}

export function Shutter({ onPress, busy, good, label }: { onPress: () => void; busy: boolean; good: boolean; label: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ busy }} disabled={busy} onPress={onPress} style={({ pressed }) => [s.shutter, good && { borderColor: '#7BE08A' }, pressed && { transform: [{ scale: 0.93 }] }]}>
    <View style={[s.shutterIn, good && { backgroundColor: '#7BE08A' }]}>{busy ? <ActivityIndicator color="#1F2A20" /> : null}</View>
  </Pressable>;
}

/**
 * The camera for a disease scan. It says what to fix before the photo is taken, so a second photo is rarely needed;
 * the button always works, whatever the tips say. `retake` names what was wrong with the last photo.
 */
export default function LeafCamera({ retake, onPhoto, onBack, onGallery }: { retake?: { problem: PhotoProblem | 'not_leaf'; count: number; max: number }; onPhoto: (photo: { uri: string; width?: number; height?: number }) => void; onBack: () => void; onGallery: () => void }) {
  return <CameraGate why={L('The camera is used to photograph the leaf. Nothing is saved until you get a result.', 'Kamera digunakan untuk mengambil gambar daun. Tiada apa disimpan sehingga anda mendapat keputusan.')} onBack={onBack}
    fallback={<Button label="Choose from Gallery" icon="images-outline" onPress={onGallery} outline />}>
    <GuidedCamera retake={retake} onPhoto={onPhoto} onBack={onBack} />
  </CameraGate>;
}

function GuidedCamera({ retake, onPhoto, onBack }: Pick<Parameters<typeof LeafCamera>[0], 'retake' | 'onPhoto' | 'onBack'>) {
  const [taking, setTaking] = useState(false);
  const [trouble, setTrouble] = useState(false);
  const control = useLeafCamera(!taking);
  const insets = useSafeAreaInsets();
  const good = control.frame?.status === 'ready';
  useEffect(() => { if (good) buzz('lock'); }, [good]);
  const take = async () => {
    setTaking(true); setTrouble(false);
    const photo = await control.shoot();
    if (photo?.uri) return onPhoto(photo);
    setTaking(false); setTrouble(true);
  };
  const fault = retake ? (retake.problem === 'not_leaf' ? { title: L('That was not a leaf', 'Itu bukan daun'), body: L('Fill the outline with one leaf.', 'Penuhkan bingkai dengan satu daun.') } : problemHint(retake.problem)) : null;
  const hint: CameraHint = trouble ? { tone: 'fix', title: L('The camera did not give a picture', 'Kamera tidak memberi gambar'), body: L('Tap the button again.', 'Ketik butang sekali lagi.') } : cameraHint({ frame: control.frame, failed: control.failed, waitingMs: control.waitingMs, use: 'photo' });
  return <CameraStage control={control} outline={taking ? 'working' : good ? 'locked' : 'looking'} onBack={onBack}
    badge={<Text style={s.badgeText}>{retake ? L(`Retake ${retake.count} of ${retake.max}`, `Ambil semula ${retake.count} daripada ${retake.max}`) : L('Leaf photo', 'Gambar daun')}</Text>}>
    <View style={[s.bottom, { paddingBottom: insets.bottom + 18 }]}>
      {fault && !good ? <Text style={s.last}>{L('Last photo: ', 'Gambar tadi: ')}{fault.title.toLowerCase()}. {fault.body}</Text> : null}
      <HintCard hint={hint} />
      <Shutter label={L('Take photo', 'Ambil gambar')} good={good} busy={taking} onPress={() => void take()} />
    </View>
  </CameraStage>;
}

const s = themed(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B100B' },
  permit: { alignItems: 'center', gap: 12, padding: 20 },
  permitText: { fontFamily: font.regular, fontSize: type.body, color: theme.text, textAlign: 'center', lineHeight: lineHeight(type.body) },
  outline: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(11,16,11,0.55)', alignItems: 'center', justifyContent: 'center' },
  badge: { backgroundColor: 'rgba(11,16,11,0.55)', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999 },
  badgeText: { color: '#fff', fontFamily: font.semibold, fontSize: type.small },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, alignItems: 'center', gap: 14 },
  last: { alignSelf: 'stretch', color: '#FFE3A3', fontFamily: font.medium, fontSize: type.small, lineHeight: lineHeight(type.small), textAlign: 'center' },
  hint: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, backgroundColor: 'rgba(11,16,11,0.72)', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10 },
  hintTitle: { color: '#fff', fontFamily: font.bold, fontSize: type.title },
  hintBody: { color: 'rgba(255,255,255,0.85)', fontFamily: font.regular, fontSize: type.small, lineHeight: lineHeight(type.small), marginTop: 1 },
  shutter: { width: 76, height: 76, borderRadius: 38, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterIn: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
}));
