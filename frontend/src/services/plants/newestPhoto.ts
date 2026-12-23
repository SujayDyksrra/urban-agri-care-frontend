import type { LocalData } from '../../types/models';

/** The plant's newest photo, from its journal or its scans. */
export function newestPhoto(data: Pick<LocalData, 'journal' | 'diagnoses'>, plantId: string): string | undefined {
  return [...data.journal, ...data.diagnoses]
    .filter((item) => item.plantId === plantId && item.photoUri)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]?.photoUri;
}
