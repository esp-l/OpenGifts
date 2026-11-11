/** Birthday and time helpers. Birthdays are stored as `YYYY-MM-DD`. */
import { LOCALES, translator, type Lang } from './i18n';

export function parseBirthday(b: string | null | undefined) {
	const m = b ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(b) : null;
	if (!m) return null;
	return { year: Number(m[1]) || null, month: Number(m[2]), day: Number(m[3]) };
}

export function daysUntilBirthday(b: string | null | undefined, today = new Date()): number | null {
	const p = parseBirthday(b);
	if (!p) return null;
	const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
	let next = new Date(today.getFullYear(), p.month - 1, p.day);
	if (next < start) next = new Date(today.getFullYear() + 1, p.month - 1, p.day);
	return Math.round((next.getTime() - start.getTime()) / 86_400_000);
}

export function formatBirthday(b: string | null | undefined, lang: Lang): string | null {
	const p = parseBirthday(b);
	if (!p) return null;
	const d = new Date(p.year ?? 2000, p.month - 1, p.day);
	return d.toLocaleDateString(LOCALES[lang], { day: 'numeric', month: 'long', ...(p.year ? { year: 'numeric' } : {}) });
}

export function birthdayLabel(days: number | null, lang: Lang): string | null {
	if (days == null) return null;
	const t = translator(lang);
	if (days === 0) return t('time.birthdayToday');
	if (days === 1) return t('time.birthdayTomorrow');
	if (days < 60) return t('time.birthdayIn', { n: days });
	return null;
}

export function timeAgo(ms: number, lang: Lang, now = Date.now()): string {
	const rtf = new Intl.RelativeTimeFormat(LOCALES[lang], { numeric: 'auto' });
	const s = Math.round((ms - now) / 1000);
	const abs = Math.abs(s);
	if (abs < 60) return translator(lang)('time.justNow');
	if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
	if (abs < 86_400) return rtf.format(Math.round(s / 3600), 'hour');
	return rtf.format(Math.round(s / 86_400), 'day');
}

/** "Kari", "Kari and Ola", "Kari, Ola and Per" (or "og" in Norwegian). */
export function joinNames(names: string[], lang: Lang): string {
	if (names.length <= 1) return names[0] ?? '';
	return `${names.slice(0, -1).join(', ')} ${translator(lang)('time.and')} ${names.at(-1)}`;
}

/** Genitive: "Kari's"/"Jonas'" in English, "Karis"/"Jonas'" in Norwegian. */
export function possessive(name: string, lang: Lang): string {
	if (lang === 'en') return /s$/i.test(name) ? `${name}'` : `${name}'s`;
	return /[sxz]$/i.test(name) ? `${name}'` : `${name}s`;
}
