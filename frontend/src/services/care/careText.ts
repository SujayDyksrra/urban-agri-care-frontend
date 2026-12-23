import { lang } from '../../i18n';
import { ms } from '../../data/ms';
import { treatmentsEn } from '../../data/treatmentsEn';
import { treatmentsMs } from '../../data/treatmentsMs';
import { severitySteps } from './severity';

/** The app's own care lines in both languages, so steps saved in one language can be shown in the other. */
let pairs: { toMs: Map<string, string>; toEn: Map<string, string> } | undefined;
function lookup() {
  if (pairs) return pairs;
  const toMs = new Map<string, string>(); const toEn = new Map<string, string>();
  const add = (en: string, my?: string) => { if (my) { toMs.set(en, my); toEn.set(my, en); } };
  for (const [label, en] of Object.entries(treatmentsEn)) {
    const my = treatmentsMs[label];
    if (!my) continue;
    add(en.description, my.description);
    en.quick_fixes.forEach((line, i) => add(line, my.quick_fixes[i]));
    en.prevention.forEach((line, i) => add(line, my.prevention[i]));
  }
  for (const line of [...Object.values(severitySteps).flat(), 'Quick fixes', 'Prevention']) add(line, ms[line]);
  pairs = { toMs, toEn };
  return pairs;
}

/** One saved care step in the app language. A step the user typed or the AI wrote stays as it is. */
export function careText(text: string): string {
  const { toMs, toEn } = lookup();
  const key = text.trim();
  return (lang === 'ms' ? toMs : toEn).get(key) ?? text;
}

const HEADING_EN = '{level} infection (about {pct}% of the leaf)';
const levels = ['mild', 'moderate', 'severe'];
const pattern = (template: string) => new RegExp(`^${template.replace(/[()]/g, '\\$&').replace('{level}', '(\\p{L}+)').replace('{pct}', '(\\d+)')}$`, 'iu');

function heading(text: string): string {
  const template = ms[HEADING_EN];
  const from = template ? text.match(pattern(lang === 'ms' ? HEADING_EN : template)) : null;
  if (!from) return careText(text);
  const level = levels.find((item) => [item, ms[item]].some((word) => word?.toLowerCase() === from[1].toLowerCase()));
  if (!level) return text;
  return lang === 'ms'
    ? template.replace('{level}', ms[level] ?? level).replace('{pct}', from[2])
    : HEADING_EN.replace('{level}', level[0].toUpperCase() + level.slice(1)).replace('{pct}', from[2]);
}

/** Saved care guidance in the app language, line by line. */
export const careMarkdown = (markdown: string) => markdown.split('\n').map((line) => {
  const m = line.match(/^(\s*(?:#{1,6}|[-*•])\s+)?(.*)$/);
  return m ? `${m[1] ?? ''}${m[1]?.includes('#') ? heading(m[2]) : careText(m[2])}` : line;
}).join('\n');

/** The language a text written by the AI is in. */
export function writtenIn(text: string): 'en' | 'ms' {
  const count = (words: RegExp) => (text.match(words) ?? []).length;
  return count(/\b(dan|yang|daun|pokok|dengan|untuk|pada|jangan)\b/gi) > count(/\b(the|and|leaves|leaf|plant|with|for|on)\b/gi) ? 'ms' : 'en';
}
