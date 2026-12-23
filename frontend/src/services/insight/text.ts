import { lang, t } from '../../i18n';

/** English or Bahasa Melayu text, picked by the app language (for the longer sentences of the new features). */
export const L = (en: string, ms: string) => (lang === 'ms' ? ms : en);

const observations = ['Fewer visible symptoms', 'About the same', 'More visible symptoms'];
/**
 * A saved journal entry in the app language. The app's own words are translated; what the user typed stays as it is.
 * Older entries carry a note about who observed it, which the screen does not need.
 */
export function journalText(text: string): string {
  const short = text.replace(' (user observation, not a model conclusion)', '');
  const seen = observations.find((item) => short.startsWith(item));
  if (seen) return `${t(seen)}${short.slice(seen.length).replace(/^ — /, ': ')}`;
  if (short.startsWith('Completed: ')) return t('Completed: {task}', { task: short.slice(11) });
  return t(short);
}
