import type { FrameCheck, Organ, PhotoProblem } from '../api/diagnose';
import { L } from './text';

export type CameraHint = { tone: 'good' | 'fix' | 'wait' | 'offline'; title: string; body?: string };

/** What to do about each fault, in the order a person can act on it while holding the phone. */
export function problemHint(problem: PhotoProblem): { title: string; body: string } {
  return {
    too_dark: { title: L('Too dark', 'Terlalu gelap'), body: L('Move to daylight or next to a window.', 'Pergi ke cahaya siang atau dekat tingkap.') },
    too_bright: { title: L('Too bright', 'Terlalu terang'), body: L('Shade the leaf with your body or hand.', 'Teduhkan daun dengan badan atau tangan anda.') },
    blurry: { title: L('Blurry', 'Kabur'), body: L('Hold still for a second, a hand-width from the leaf.', 'Pegang diam seketika, kira-kira sejengkal dari daun.') },
    leaf_too_small: { title: L('Move closer', 'Dekatkan lagi'), body: L('One leaf should fill most of the outline.', 'Satu daun patut memenuhi kebanyakan bingkai.') },
  }[problem];
}

/** After this long without a first answer, the camera says the server is waking up. */
const SLOW_MS = 5000;

/** The one line of guidance under the camera, for what the last frame showed. Never blank. */
export function cameraHint(state: { frame: FrameCheck | null; failed: boolean; waitingMs: number; use: 'photo' | 'name'; organ?: Organ }): CameraHint {
  const { frame, failed, waitingMs, use, organ = 'leaf' } = state;
  const naming = use === 'name';
  if (failed) return { tone: 'offline', title: L('Live tips are off', 'Tip langsung tidak aktif'), body: naming ? L('No connection to the server. Check your internet.', 'Tiada sambungan ke pelayan. Semak internet anda.') : L('No connection to the server right now. You can still take the photo.', 'Tiada sambungan ke pelayan sekarang. Anda masih boleh ambil gambar.') };
  if (naming && organ !== 'leaf' && (!frame || frame.status !== 'problem' || frame.problem === 'leaf_too_small')) {
    return { tone: 'wait', title: organ === 'flower' ? L('Fill the outline with one flower', 'Penuhkan bingkai dengan satu bunga') : L('Fill the outline with one fruit', 'Penuhkan bingkai dengan satu buah'), body: L('Then tap the button.', 'Kemudian ketik butang.') };
  }
  if (!frame) return waitingMs > SLOW_MS
    ? { tone: 'wait', title: L('Waking up the server…', 'Menghidupkan pelayan…'), body: L('The first check can take up to a minute.', 'Semakan pertama boleh mengambil masa hingga seminit.') }
    : { tone: 'wait', title: L('Put one leaf in the outline', 'Letakkan satu daun dalam bingkai') };
  if (frame.status === 'problem') return { tone: 'fix', ...problemHint(frame.problem) };
  if (frame.status === 'not_leaf') return { tone: 'fix', title: L('This is not a leaf', 'Ini bukan daun'), body: L('Point the camera at one leaf.', 'Halakan kamera pada satu daun.') };
  return naming ? { tone: 'good', title: L('Got it, hold still…', 'Dapat, pegang diam…') } : { tone: 'good', title: L('Looks good. Take the photo now.', 'Nampak baik. Ambil gambar sekarang.') };
}
