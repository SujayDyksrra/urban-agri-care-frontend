import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { setLangForTest } from '../src/i18n';
import { recentCrops, savedCrop } from '../src/services/plants/crops';
import { emptyData, type Diagnosis } from '../src/types/models';

const root = join(__dirname, '..');
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((item) => item.isDirectory() ? files(join(dir, item.name)) : /\.tsx?$/.test(item.name) ? [join(dir, item.name)] : []);

test('typed plant names: English, Malay, typing mistakes, and plants the AI does not know', async () => {
  const { readPlantName, suggestCrops } = await import('../src/services/plants/crops');
  const crop = (text: string) => { const r = readPlantName(text); return r.kind === 'crop' ? r.crop : r.kind; };
  assert.deepEqual(['Tomato', 'tomatto', 'pokok cili', 'Daun padi', 'kentang', 'lada benggala', 'chili leaves'].map(crop), ['Tomato', 'Tomato', 'Chilli', 'Rice', 'Potato', 'Pepper,_bell', 'Chilli']);
  assert.deepEqual(['mango', 'sweet potato', 'ubi keledek', 'black pepper', 'basil'].map(crop), ['other', 'other', 'other', 'other', 'other']);
  assert.deepEqual(readPlantName('pepper'), { kind: 'choose', crops: ['Chilli', 'Pepper,_bell'] });
  assert.equal(crop('  '), 'empty');
  assert.deepEqual(suggestCrops('to'), ['Tomato']);
});

test('server answers about a photo, a camera frame and a plant name', async () => {
  const { adaptPhotoCheck, adaptFrame, adaptIdentified } = await import('../src/services/api/diagnose');
  assert.deepEqual(adaptPhotoCheck({ status: 'retake', problem: 'blurry' }), { status: 'retake', problem: 'blurry' });
  assert.deepEqual(adaptPhotoCheck({ status: 'retake', problem: 'something new' }), { status: 'ok' }, 'an unknown fault never blocks the user');
  assert.deepEqual(adaptFrame({ status: 'not_leaf' }), { status: 'not_leaf' });
  assert.throws(() => adaptFrame({ status: 'weird' }));
  const named = adaptIdentified({ status: 'named', supported: true, crop: 'Tomato', plant: { scientific_name: 'Solanum lycopersicum', common_name: 'Tomato', family: 'Solanaceae', confidence: 'high', score: 0.9, alternatives: [], photos: [{ url: 'http://not-secure/x.jpg', author: 'a', license: 'b' }] } });
  assert.equal(named.status, 'named');
  assert.equal(named.status === 'named' && named.crop, 'Tomato');
  assert.equal(adaptIdentified({ status: 'named' }).status, 'unknown', 'no plant means no name');
});

test('the camera always says something, and names what is wrong', async () => {
  const { cameraHint } = await import('../src/services/insight/camera');
  setLangForTest('en');
  const base = { frame: null, failed: false, waitingMs: 0, use: 'photo' as const };
  assert.ok(cameraHint(base).title);
  assert.match(cameraHint({ ...base, waitingMs: 9000 }).title, /Waking up/);
  assert.match(cameraHint({ ...base, frame: { status: 'not_leaf' } }).title, /not a leaf/);
  assert.match(cameraHint({ ...base, frame: { status: 'problem', problem: 'too_dark' } }).title, /dark/i);
  assert.equal(cameraHint({ ...base, frame: { status: 'ready' } }).tone, 'good');
  assert.equal(cameraHint({ ...base, failed: true }).tone, 'offline');
});

test('several photos go up in one request, byte for byte', async () => {
  const { buildMultipart } = await import('../src/services/api/multipart');
  const part = (field: string, byte: number) => ({ field, bytes: new Uint8Array([byte, 0, 255]), filename: 'a.jpg', type: 'image/jpeg' });
  const { body, contentType } = buildMultipart([part('file', 1), part('more', 2)], 'B');
  assert.equal(contentType, 'multipart/form-data; boundary=B');
  const form = await new Response(body, { headers: { 'content-type': contentType } }).formData() as unknown as Map<string, File> & { getAll(name: string): File[] };
  assert.deepEqual([...new Uint8Array(await form.get('more')!.arrayBuffer())], [2, 0, 255]);
  assert.equal(form.getAll('file').length, 1);
});

test('photos follow the app folder after an update, and only the app\'s own photos', async () => {
  const { withCurrentPhotoFolder } = await import('../src/services/storage/photoPaths');
  const scan = { id: 's', createdAt: '2026-12-20', photoUri: 'file:///var/OLD/Documents/plant-photos/1.jpg' } as Diagnosis;
  const data = { ...emptyData(), diagnoses: [scan], journal: [{ id: 'j', plantId: 'p', kind: 'observation' as const, text: '', createdAt: '', photos: ['file:///var/OLD/Documents/plant-photos/2.jpg', 'file:///tmp/x.jpg'] }] };
  const next = withCurrentPhotoFolder(data, 'file:///var/NEW/Documents/');
  assert.equal(next.diagnoses[0].photoUri, 'file:///var/NEW/Documents/plant-photos/1.jpg');
  assert.deepEqual(next.journal[0].photos, ['file:///var/NEW/Documents/plant-photos/2.jpg', 'file:///tmp/x.jpg']);
  assert.equal(withCurrentPhotoFolder(next, 'file:///var/NEW/Documents'), next, 'nothing to repair: same object');
});

test('newest photo of a plant comes from its journal or its scans', async () => {
  const { newestPhoto } = await import('../src/services/plants/newestPhoto');
  const data = { diagnoses: [{ plantId: 'p', photoUri: 'a', createdAt: '2026-12-01' } as Diagnosis], journal: [{ id: 'j', plantId: 'p', kind: 'photo' as const, text: '', photoUri: 'b', createdAt: '2026-12-02' }] };
  assert.equal(newestPhoto(data, 'p'), 'b');
  assert.equal(newestPhoto(data, 'q'), undefined);
});

test('care steps saved in one language are shown in the other', async () => {
  const { careText, careMarkdown, writtenIn } = await import('../src/services/care/careText');
  const { treatmentMarkdown } = await import('../src/services/api/guidance');
  const { withSeverity } = await import('../src/services/care/severity');
  const { treatmentsEn } = await import('../src/data/treatmentsEn');
  const { treatmentsMs } = await import('../src/data/treatmentsMs');
  const label = 'Tomato___Early_blight';
  const severity = { level: 'severe' as const, affectedPercent: 31.4 };
  const write = (lang: 'en' | 'ms') => { setLangForTest(lang); return withSeverity(treatmentMarkdown((lang === 'ms' ? treatmentsMs : treatmentsEn)[label]).markdown, severity); };
  const en = write('en'); const my = write('ms');
  assert.notEqual(en, my);
  assert.equal(careMarkdown(en), my);
  assert.equal(careText('Bagi baja saya sendiri'), 'Bagi baja saya sendiri', 'what the user typed stays');
  setLangForTest('en');
  assert.equal(careMarkdown(my), en);
  assert.equal(writtenIn(my), 'ms'); assert.equal(writtenIn(en), 'en');
});

test('the English care copy is the backend\'s, and each record pairs line by line with the Malay one', async () => {
  const { treatmentsEn } = await import('../src/data/treatmentsEn');
  const { treatmentsMs } = await import('../src/data/treatmentsMs');
  const backend = JSON.parse(readFileSync(join(root, '../backend/treatments.json'), 'utf8')) as Record<string, { description: string; quick_fixes: string[]; prevention: string[] }>;
  assert.deepEqual(Object.keys(treatmentsEn).sort(), Object.keys(backend).sort());
  for (const [label, record] of Object.entries(backend)) {
    assert.deepEqual(treatmentsEn[label], { description: record.description, quick_fixes: record.quick_fixes, prevention: record.prevention }, label);
    assert.equal(treatmentsMs[label].quick_fixes.length, record.quick_fixes.length, label);
    assert.equal(treatmentsMs[label].prevention.length, record.prevention.length, label);
  }
});

test('journal entries saved by the app are shown in the app language', async () => {
  const { journalText } = await import('../src/services/insight/text');
  setLangForTest('ms');
  assert.doesNotMatch(journalText('Fewer visible symptoms — greener (user observation, not a model conclusion)'), /Fewer|observation/);
  assert.match(journalText('Fewer visible symptoms — greener'), /greener$/);
  setLangForTest('en');
});

test('every text the app asks to translate has a Malay translation', async () => {
  const { ms } = await import('../src/data/ms');
  const missing = new Set<string>();
  const quoted = /'((?:[^'\\\n]|\\.)+)'|"((?:[^"\\\n]|\\.)+)"/;
  const call = new RegExp(`(?<![\\w.])t\\(\\s*(?:[^'"\`(){},]*\\?\\s*(?:${quoted.source})\\s*:\\s*)?(?:${quoted.source})`, 'g');
  const prop = new RegExp(`<(?:Button|Banner|Chip|Choice|Pill|Dialog|Sheet|SectionTitle|Page|RoundButton|InputAction)\\b[^>]*?\\s(?:label|text|title|message|placeholder|action)=(?:${quoted.source})`, 'g');
  for (const file of files(join(root, 'src'))) {
    const code = readFileSync(file, 'utf8').split('\n').filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line)).join('\n');
    for (const pattern of [call, prop]) for (const match of code.matchAll(pattern)) {
      for (const text of match.slice(1)) if (text) { const key = text.replace(/\\(['"])/g, '$1'); if (/[a-z]{2}/i.test(key) && !(key in ms)) missing.add(key); }
    }
  }
  // Names and words that are the same in both languages.
  ['Urban Agri-Care'].forEach((same) => missing.delete(same));
  assert.deepEqual([...missing], []);
});

test('a saved plant skips the plant question, and the last plant scanned comes first', () => {
  assert.equal(savedCrop({ crop: 'Bell pepper' }), 'Pepper,_bell');
  assert.equal(savedCrop({ crop: 'Unknown' }), undefined);
  assert.equal(savedCrop(undefined), undefined);
  const scan = (crop: string, day: number, isMock = false) => ({ crop, createdAt: `2026-12-0${day}T08:00:00.000Z`, isMock });
  assert.deepEqual(recentCrops([scan('Tomato', 1), scan('Rice', 3), scan('Tomato', 4), scan('Potato', 5, true)]), ['Tomato', 'Rice']);
});
