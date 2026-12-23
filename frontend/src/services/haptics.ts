import * as Haptics from 'expo-haptics';

/** A small tap you can feel: `lock` when the camera has a good view, `match` for an answer, `warn` when something needs fixing. */
export function buzz(kind: 'lock' | 'match' | 'warn'): void {
  if (typeof document !== 'undefined') return;
  const feel = kind === 'lock' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    : Haptics.notificationAsync(kind === 'match' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning);
  void feel.catch(() => undefined);
}
