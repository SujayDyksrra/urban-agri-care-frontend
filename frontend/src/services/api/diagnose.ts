import { isHealthyLabel, parseLabel } from '../../data/labels';
import type { Candidate, Diagnosis, DiagnosisStatus, Explanation, Guidance, Severity } from '../../types/models';
import { isScanCrop, type CropAnswer, type ScanCrop } from '../plants/crops';
import { ApiError, adaptCandidates, adaptPlant, requestJson, type OtherPlant, type RetakeTip } from './client';
import { buildMultipart } from './multipart';
import { readPhotoAsJpeg } from './nativePhoto';
import { quickGuidance, treatmentMarkdown } from './guidance';
import { adaptSeverity } from '../care/severity';

/** Below this confidence the result is shown as Uncertain instead of a firm answer. */
export const UNCERTAIN_BELOW = 0.6;

export type DiagnoseResult = { label: string; confidence: number; modelVersion?: string; treatment?: unknown; treatmentAvailable: boolean; heatmap?: string; severity?: Severity; alternatives?: Candidate[]; explanation?: Explanation };

const focusAreas = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'] as const;
const percent = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined);
/** The `explanation` facts of a /diagnose answer (explain.py), when they are well formed. */
export function adaptExplanation(value: unknown): Explanation | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const data = value as Record<string, unknown>;
  const area = focusAreas.find((item) => item === data.focus_area);
  const spread = data.focus_spread === 'focused' || data.focus_spread === 'medium' || data.focus_spread === 'wide' ? data.focus_spread : undefined;
  if (!area || !spread) return undefined;
  const colour = data.symptom_colour === 'yellow' || data.symptom_colour === 'brown' || data.symptom_colour === 'dark' ? data.symptom_colour : undefined;
  const onLeaf = percent(data.on_leaf_percent); const onSymptoms = percent(data.on_symptoms_percent);
  return { focusArea: area, focusSpread: spread, ...(onLeaf !== undefined ? { onLeafPercent: onLeaf } : {}), ...(onSymptoms !== undefined ? { onSymptomsPercent: onSymptoms } : {}), ...(colour ? { symptomColour: colour } : {}) };
}

/** The Grad-CAM picture of a /diagnose answer (`heatmap.image`), when it is a JPEG or PNG data URL. */
export function heatmapImage(value: unknown): string | undefined {
  const image = value && typeof value === 'object' ? (value as { image?: unknown }).image : undefined;
  return typeof image === 'string' && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(image) ? image : undefined;
}

/** POST /diagnose → { success, label, confidence (0..1), model_version, treatment, treatment_available, message }. */
export function adaptDiagnosis(value: unknown): DiagnoseResult {
  if (!value || typeof value !== 'object') throw new ApiError('format', 'Diagnosis response must be an object.');
  const data = value as Record<string, unknown>;
  if (typeof data.label !== 'string' || !data.label.trim()) throw new ApiError('format', 'Diagnosis response has no label.');
  if (typeof data.confidence !== 'number' || !Number.isFinite(data.confidence) || data.confidence < 0 || data.confidence > 1) throw new ApiError('format', 'Diagnosis confidence must be a number from 0 to 1.');
  return {
    label: data.label.trim(),
    confidence: data.confidence,
    modelVersion: typeof data.model_version === 'string' ? data.model_version : undefined,
    treatment: data.treatment ?? undefined,
    treatmentAvailable: data.treatment_available === true && !!data.treatment,
    heatmap: heatmapImage(data.heatmap),
    severity: adaptSeverity(data.severity),
    alternatives: adaptCandidates(data.top_predictions).filter((item) => item.label !== data.label),
    explanation: adaptExplanation(data.explanation),
  };
}

export function statusFor(label: string, confidence: number): DiagnosisStatus {
  if (confidence < UNCERTAIN_BELOW) return 'Uncertain';
  return isHealthyLabel(label) ? 'Healthy' : 'Unhealthy';
}

/** Builds the stored diagnosis, plus the quick guidance when the response already carried the treatment record. */
export function toDiagnosis(result: DiagnoseResult, id: string, photoUri: string, createdAt = new Date().toISOString()): { diagnosis: Diagnosis; guidance?: Guidance } {
  const { crop, condition } = parseLabel(result.label);
  const diagnosis: Diagnosis = { id, label: result.label, crop, condition, status: statusFor(result.label, result.confidence), confidence: result.confidence, createdAt, isMock: false, photoUri, ...(result.heatmap ? { heatmap: result.heatmap } : {}), ...(result.severity ? { severity: result.severity } : {}), ...(result.alternatives?.length ? { alternatives: result.alternatives } : {}), ...(result.explanation ? { explanation: result.explanation } : {}) };
  let guidance: Guidance | undefined;
  if (result.treatmentAvailable) {
    try { guidance = quickGuidance(diagnosis, treatmentMarkdown(result.treatment)); } catch { guidance = undefined; } // fall back to GET /treatments on the result screen
  }
  return { diagnosis, guidance };
}

const mimeTypes: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif' };
export const mimeFor = (uri: string) => mimeTypes[uri.split('?')[0].split('.').pop()?.toLowerCase() ?? ''] ?? 'image/jpeg';

const scanTimeout = Number(process.env.EXPO_PUBLIC_DIAGNOSE_TIMEOUT_MS) > 0 ? Number(process.env.EXPO_PUBLIC_DIAGNOSE_TIMEOUT_MS) : 60000;

/**
 * `source: 'gallery'`: the photo can't be retaken, so it always gets an answer. `crop`: what the user said the plant is
 * (or `unknown`), so only that plant's diseases are compared. `force`: answer even when the leaf or the plant is in doubt.
 */
export async function diagnosePhoto(uri: string, options: { source: PhotoSource; crop: CropAnswer; force?: boolean }, signal?: AbortSignal): Promise<DiagnoseResult> {
  const query = `source=${options.source}&crop=${encodeURIComponent(options.crop)}${options.force ? '&force=true' : ''}`;
  return adaptDiagnosis(await uploadPhotos(`/diagnose?${query}`, [uri], signal, scanTimeout));
}

export type PhotoSource = 'camera' | 'gallery';
/** Faults a person can fix with another photo. */
export type PhotoProblem = Extract<RetakeTip, 'too_dark' | 'too_bright' | 'blurry' | 'leaf_too_small'>;
const problems: PhotoProblem[] = ['too_dark', 'too_bright', 'blurry', 'leaf_too_small'];
const adaptProblem = (value: unknown) => problems.find((item) => item === value);
export type PhotoCheck = { status: 'ok' | 'not_leaf' } | { status: 'retake'; problem: PhotoProblem };

export function adaptPhotoCheck(value: unknown): PhotoCheck {
  const data = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const problem = adaptProblem(data.problem);
  if (data.status === 'retake' && problem) return { status: 'retake', problem };
  return { status: data.status === 'not_leaf' ? 'not_leaf' : 'ok' };
}

/** Light, blur and "is it a leaf" for a photo, before anyone is asked which plant it is. */
export async function checkPhoto(uri: string, source: PhotoSource, signal?: AbortSignal): Promise<PhotoCheck> {
  return adaptPhotoCheck(await uploadPhotos(`/photo-check?source=${source}`, [uri], signal, scanTimeout));
}

/** One live camera frame: `ready` (a clear leaf), `not_leaf`, or the one thing to fix. */
export type FrameCheck = { status: 'ready' | 'not_leaf' } | { status: 'problem'; problem: PhotoProblem };
export function adaptFrame(value: unknown): FrameCheck {
  const data = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const problem = adaptProblem(data.problem);
  if (problem) return { status: 'problem', problem };
  if (data.status === 'ready' || data.status === 'not_leaf') return { status: data.status };
  throw new ApiError('format', 'Server error. Try again.');
}
const FRAME_WIDTH = 640;
export async function checkFrame(uri: string, signal?: AbortSignal, timeout = 8000): Promise<FrameCheck> {
  return adaptFrame(await uploadPhotos('/frame-check', [uri], signal, timeout, FRAME_WIDTH));
}

/** What the photos of an unknown plant show: Pl@ntNet compares leaves with leaves and flowers with flowers. */
export const organs = ['leaf', 'flower', 'fruit'] as const;
export type Organ = typeof organs[number];
export type Identified =
  | { status: 'named'; plant: OtherPlant; /** One of the plants we can check for disease. */ supported: boolean; crop?: ScanCrop }
  | { status: 'not_leaf' | 'unknown' | 'unavailable'; problem?: PhotoProblem };

export function adaptIdentified(value: unknown): Identified {
  const data = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const plant = adaptPlant(data.plant);
  if (data.status === 'named' && plant) return { status: 'named', plant, supported: data.supported === true, ...(isScanCrop(data.crop) ? { crop: data.crop } : {}) };
  const problem = adaptProblem(data.problem);
  const status = data.status === 'not_leaf' || data.status === 'unavailable' ? data.status : 'unknown';
  return { status, ...(problem ? { problem } : {}) };
}

/** Pl@ntNet reads up to five photos of the same plant as one identification, which is surer than one photo. */
export const MAX_PLANT_PHOTOS = 5;
export async function identifyPlant(uris: string[], organ: Organ, signal?: AbortSignal): Promise<Identified> {
  return adaptIdentified(await uploadPhotos(`/identify?organ=${organ}`, uris.slice(0, MAX_PLANT_PHOTOS), signal, scanTimeout, PLANT_WIDTH));
}
/** Pl@ntNet is less accurate below 800 pixels, and shrinks anything above 1280 itself. */
const PLANT_WIDTH = 1280;

/** POSTs photos to `path` (the first as `file`, the rest as `more`) and returns the parsed JSON answer. */
async function uploadPhotos(path: string, uris: string[], signal: AbortSignal | undefined, timeout: number, width?: number): Promise<unknown> {
  const field = (i: number) => (i ? 'more' : 'file');
  if (typeof document === 'undefined') {
    // Android/iOS: re-encode to a plain JPEG, max 1024px wide (gallery photos can be HEIC/AVIF/WebP/PNG or huge).
    // Expo SDK 58's global fetch (expo/fetch) can't send React Native { uri } parts or RN Blobs, so read the JPEG's
    // bytes and build the multipart body ourselves: the backend gets exactly the image file.
    const files = await Promise.all(uris.map(async (uri, i) => ({ field: field(i), bytes: await readPhotoAsJpeg(uri, width).catch(() => new Uint8Array()), filename: `leaf${i}.jpg`, type: 'image/jpeg' })));
    if (!files[0]?.bytes.length) throw new ApiError('image', 'Cannot read this photo.');
    const { body, contentType } = buildMultipart(files.filter((file) => file.bytes.length));
    return requestJson(path, { method: 'POST', headers: { 'Content-Type': contentType }, body }, signal, timeout);
  }
  const form = new FormData();
  const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
  for (const [i, uri] of uris.entries()) {
    const raw = await (await fetch(uri)).blob();
    const detected = (raw.type || mimeFor(uri)).toLowerCase().split(';')[0];
    const type = allowed.has(detected) ? detected : 'image/jpeg';
    form.append(field(i), new Blob([raw], { type }), `leaf${i}.${type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg'}`);
  }
  return requestJson(path, { method: 'POST', body: form }, signal, timeout);
}
