import type { Diagnosis, Plant } from '../../types/models';
import { L } from '../insight/text';

/** The plants the disease model knows, by the names the backend uses. */
export const scanCrops = ['Tomato', 'Chilli', 'Pepper,_bell', 'Potato', 'Rice'] as const;
export type ScanCrop = typeof scanCrops[number];
/** What the user answered to "Which plant is this?". */
export type CropAnswer = ScanCrop | 'unknown';
export const isScanCrop = (value: unknown): value is ScanCrop => scanCrops.includes(value as ScanCrop);
/** The crop's name in the app's data ("Bell pepper"), and in `t()`. */
export const cropName = (crop: ScanCrop) => (crop === 'Pepper,_bell' ? 'Bell pepper' : crop);

/** Names people type for each plant, in English and Malay. */
const names: Record<ScanCrop, string[]> = {
  Tomato: ['tomato', 'tomatoes', 'tomatos', 'tomat', 'cherry tomato', 'pokok tomato', 'tomato ceri'],
  Chilli: ['chilli', 'chillies', 'chili', 'chilies', 'chile', 'chilli pepper', 'chili pepper', 'hot pepper', 'birds eye chilli', 'cili', 'cili padi', 'cili api', 'cili merah', 'cili hijau', 'cabai', 'cabe', 'lada merah', 'pokok cili'],
  'Pepper,_bell': ['bell pepper', 'bell peppers', 'sweet pepper', 'lada benggala', 'lada bengala', 'lada manis', 'paprika', 'pokok lada benggala', 'cili benggala'],
  Potato: ['potato', 'potatoes', 'kentang', 'ubi kentang', 'pokok kentang'],
  Rice: ['rice', 'paddy', 'padi', 'rice plant', 'rice paddy', 'pokok padi', 'beras', 'padi sawah'],
};
/** Words that fit two of our plants. */
const unclear: Record<string, ScanCrop[]> = {
  pepper: ['Chilli', 'Pepper,_bell'], peppers: ['Chilli', 'Pepper,_bell'], capsicum: ['Pepper,_bell', 'Chilli'], lada: ['Chilli', 'Pepper,_bell'],
};
/** Other plants whose names look like ours, so a typing-mistake match never turns them into one of our crops. */
const others = ['sweet potato', 'ubi keledek', 'keledek', 'black pepper', 'lada hitam', 'ubi', 'ubi kayu', 'tomatillo', 'chives', 'pandan', 'peppermint'];

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ'’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** True when one typing mistake (a letter added, missing, changed or two swapped) separates the words. */
function oneSlip(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(i + 1) === short.slice(i);
}

export type TypedPlant = { kind: 'crop'; crop: ScanCrop } | { kind: 'choose'; crops: ScanCrop[] } | { kind: 'other'; name: string } | { kind: 'empty' };

/** What a typed plant name means: one of our crops, a word that fits two of them, or a plant the disease model does not know. */
export function readPlantName(typed: string): TypedPlant {
  const name = plain(typed).replace(/ (leaf|leaves|plant|tree)$/, '').replace(/^(daun|pokok) /, '');
  if (!name) return { kind: 'empty' };
  if (unclear[name]) return { kind: 'choose', crops: unclear[name] };
  const exact = scanCrops.find((crop) => names[crop].includes(name));
  if (exact) return { kind: 'crop', crop: exact };
  if (!others.includes(name)) {
    const close = scanCrops.find((crop) => names[crop].some((known) => known.length >= 5 && oneSlip(name, known)));
    if (close) return { kind: 'crop', crop: close };
  }
  return { kind: 'other', name: typed.trim() };
}

/** Our crops that a half-typed name could become, shown while typing. */
export function suggestCrops(typed: string): ScanCrop[] {
  const name = plain(typed);
  if (name.length < 2) return [];
  const read = readPlantName(typed);
  if (read.kind === 'crop') return [read.crop];
  if (read.kind === 'choose') return read.crops;
  if (others.includes(name)) return [];
  return scanCrops.filter((crop) => names[crop].some((known) => known.startsWith(name)));
}

/** The crop of a saved plant, when the disease model knows it: a scan of that plant needs no question. */
export function savedCrop(plant: Pick<Plant, 'crop'> | undefined): ScanCrop | undefined {
  const read = readPlantName(plant?.crop ?? '');
  return read.kind === 'crop' ? read.crop : undefined;
}

/** The plants scanned before, newest first, so the one the user grows is the first to tap. */
export function recentCrops(diagnoses: Pick<Diagnosis, 'crop' | 'createdAt' | 'isMock'>[]): ScanCrop[] {
  const crops = diagnoses.filter((item) => !item.isMock).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(savedCrop);
  return [...new Set(crops.filter((crop): crop is ScanCrop => !!crop))];
}

/** Shown for a typed plant outside the five crops: honest, and says what the app can still do. */
export const otherPlantText = (name: string) => L(
  `We can't check ${name} for diseases. The AI only learned tomato, chilli, bell pepper, potato and rice leaves, so any disease it named here would be a guess.`,
  `Kami tidak dapat memeriksa penyakit ${name}. AI hanya belajar daun tomato, cili, lada benggala, kentang dan padi, jadi apa-apa penyakit yang dinamakan di sini hanyalah tekaan.`);
