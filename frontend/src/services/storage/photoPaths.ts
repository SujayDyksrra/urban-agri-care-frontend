import type { LocalData } from '../../types/models';

const FOLDER = '/plant-photos/';

/**
 * iPhone can give the app a new folder after an update or reinstall. The photos move with it, but the saved addresses
 * still point at the old folder, so every picture would look missing. This points them at today's folder. Photos that
 * are not kept in the app's photo folder are left alone, and the same object comes back when nothing changed.
 */
export function withCurrentPhotoFolder(data: LocalData, documents: string): LocalData {
  const root = documents.replace(/\/+$/, '');
  let changed = false;
  const fix = (uri: string) => {
    const at = uri.lastIndexOf(FOLDER);
    if (!uri.startsWith('file:') || at < 0) return uri;
    const next = `${root}${uri.slice(at)}`;
    if (next !== uri) changed = true;
    return next;
  };
  const diagnoses = data.diagnoses.map((item) => item.photoUri ? { ...item, photoUri: fix(item.photoUri) } : item);
  const journal = data.journal.map((entry) => ({
    ...entry,
    ...(entry.photoUri ? { photoUri: fix(entry.photoUri) } : {}),
    ...(entry.photos ? { photos: entry.photos.map(fix) } : {}),
  }));
  return changed ? { ...data, diagnoses, journal } : data;
}
