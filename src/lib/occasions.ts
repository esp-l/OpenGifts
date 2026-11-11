/**
 * Occasions: birthdays, Christmas Eve and list dates. Pure date logic shared by client and
 * server. Dates are local calendar dates (`YYYY-MM-DD`) in the server's TZ. Occasions carry
 * facts only (kind, person, age); text is produced in the viewer's language by occasionLabel.
 */
import { LOCALES, translator, type Lang } from './i18n';

export type OccasionKind = 'birthday' | 'christmas' | 'event';

export interface Occasion {
	kind: OccasionKind;
	/** Next occurrence, `YYYY-MM-DD`. */
	date: string;
	days: number;
	/** The list's title for events; empty for birthdays and Christmas. */
	title: string;
	emoji: string;
	href: string | null;
	person: { name: string; username: string; image: string | null } | null;
	/** Age they turn, for birthdays with a known year. */
	turning: number | null;
	/** The viewer's own birthday, or an event on the viewer's own list. */
	isYou?: boolean;
}

export interface OccasionGroup {
	date: string;
	days: number;
	items: Occasion[];
}

const pad = (n: number) => String(n).padStart(2, '0');
export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

function parseISO(iso: string | null | undefined) {
	const m = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
	return m ? { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) } : null;
}

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Next date (today included) that falls on month/day. 29 Feb is celebrated on 28 Feb in other years. */
export function nextAnnual(month: number, day: number, today = new Date()): Date {
	const start = startOfDay(today);
	for (const year of [start.getFullYear(), start.getFullYear() + 1]) {
		const d = month === 2 && day === 29 && !isLeap(year) ? 28 : day;
		const candidate = new Date(year, month - 1, d);
		if (candidate >= start) return candidate;
	}
	throw new Error('unreachable');
}

export function daysBetween(from: Date, to: Date): number {
	return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000);
}

export function christmasOccasion(today = new Date()): Occasion {
	const date = nextAnnual(12, 24, today);
	return {
		kind: 'christmas',
		date: toISO(date),
		days: daysBetween(today, date),
		title: '',
		emoji: '🎄',
		href: null,
		person: null,
		turning: null
	};
}

export function birthdayOccasion(
	person: { name: string; username: string; image: string | null; birthday: string | null },
	today = new Date(),
	href: string | null = null
): Occasion | null {
	const b = parseISO(person.birthday);
	if (!b) return null;
	const date = nextAnnual(b.month, b.day, today);
	const turning = b.year > 1900 ? date.getFullYear() - b.year : null;
	return {
		kind: 'birthday',
		date: toISO(date),
		days: daysBetween(today, date),
		title: '',
		emoji: '🎂',
		href,
		person: { name: person.name, username: person.username, image: person.image },
		turning: turning && turning > 0 ? turning : null
	};
}

/** A one-off list date; null once it has passed. */
export function eventOccasion(
	list: { title: string; eventDate: string | null },
	owner: { name: string; username: string; image: string | null } | null,
	today = new Date(),
	href: string | null = null
): Occasion | null {
	const e = parseISO(list.eventDate);
	if (!e) return null;
	const date = new Date(e.year, e.month - 1, e.day);
	const days = daysBetween(today, date);
	if (days < 0) return null;
	return { kind: 'event', date: toISO(date), days, title: list.title, emoji: '📅', href, person: owner, turning: null };
}

/** Groups by date (soonest first); everything on the same day ends up together. */
export function groupByDate(occasions: (Occasion | null)[]): OccasionGroup[] {
	const map = new Map<string, OccasionGroup>();
	for (const o of occasions) {
		if (!o) continue;
		const g = map.get(o.date) ?? { date: o.date, days: o.days, items: [] };
		g.items.push(o);
		map.set(o.date, g);
	}
	const order: Record<OccasionKind, number> = { christmas: 0, birthday: 1, event: 2 };
	return [...map.values()]
		.sort((a, b) => a.days - b.days)
		.map((g) => ({ ...g, items: g.items.sort((a, b) => order[a.kind] - order[b.kind] || (a.person?.name ?? a.title).localeCompare(b.person?.name ?? b.title)) }));
}

export function countdownText(days: number, lang: Lang): string {
	const t = translator(lang);
	if (days === 0) return t('time.today');
	if (days === 1) return t('time.tomorrow');
	if (days < 14 || days >= 60) return t('time.inDays', { n: days });
	return t('time.inDaysWeeks', { n: days, w: Math.round(days / 7) });
}

export function formatDayMonth(iso: string, lang: Lang, withYear = false): string {
	const p = parseISO(iso);
	if (!p) return iso;
	return new Date(p.year, p.month - 1, p.day).toLocaleDateString(LOCALES[lang], {
		weekday: 'long',
		day: 'numeric',
		month: 'long',
		...(withYear ? { year: 'numeric' } : {})
	});
}

/** Short label for one occasion, e.g. "Kari turns 30", "Christmas Eve", "Wedding (Kari and Ola)". */
export function occasionLabel(o: Occasion, lang: Lang): string {
	const t = translator(lang);
	if (o.kind === 'christmas') return t('occasion.christmas');
	if (o.kind === 'birthday') {
		if (o.isYou) return o.turning ? t('occasion.youTurn', { age: o.turning }) : t('occasion.yourBirthday');
		return o.turning ? t('occasion.turns', { name: o.person!.name, age: o.turning }) : t('occasion.birthday', { name: o.person!.name });
	}
	if (o.person && !o.isYou) return t('occasion.eventOf', { title: o.title, names: o.person.name });
	return o.title;
}
