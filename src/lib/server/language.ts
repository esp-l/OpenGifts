import type { Lang } from '#lib/i18n/index.ts';

/**
 * Picks a language for a visitor who hasn't chosen one: Norwegian for anyone in Norway, and
 * for anyone whose browser prefers Norwegian over English; English for everyone else.
 * Nothing is looked up elsewhere: "in Norway" comes from a country header a proxy may add
 * (Cloudflare, CloudFront, nginx GeoIP) or the browser's time zone, which the page sends once
 * in the `tz` cookie.
 */
export function detectLanguage(opts: { acceptLanguage: string | null; country: string | null; timeZone: string | null; fallback: Lang }): Lang {
	if (opts.country?.trim().toUpperCase() === 'NO') return 'nb';
	if (opts.timeZone && NORWEGIAN_ZONES.has(opts.timeZone)) return 'nb';
	const prefs = parseAcceptLanguage(opts.acceptLanguage);
	if (!prefs.length) return opts.fallback;
	const best = (match: (tag: string) => boolean) => Math.max(0, ...prefs.filter((p) => match(p.tag)).map((p) => p.q));
	const norwegian = best((t) => /^(nb|nn|no)(-|$)/.test(t));
	return norwegian > 0 && norwegian >= best((t) => /^en(-|$)/.test(t)) ? 'nb' : 'en';
}

const NORWEGIAN_ZONES = new Set(['Europe/Oslo', 'Arctic/Longyearbyen']);

/** Headers that hosting proxies use for the visitor's country (ISO 3166 code). */
export const COUNTRY_HEADERS = ['cf-ipcountry', 'cloudfront-viewer-country', 'x-country-code'];

/** `nb-NO,nb;q=0.9,en;q=0.8` → [{tag:'nb-no',q:1}, …]. Earlier entries win ties, so q drops a hair per position. */
function parseAcceptLanguage(header: string | null): { tag: string; q: number }[] {
	if (!header) return [];
	return header
		.split(',')
		.map((part, i) => {
			const [tag, ...params] = part.trim().toLowerCase().split(';');
			const qParam = params.find((p) => p.trim().startsWith('q='));
			const q = qParam ? Number(qParam.trim().slice(2)) : 1;
			return { tag: tag.trim(), q: (Number.isFinite(q) ? q : 0) - i * 1e-6 };
		})
		.filter((p) => p.tag && p.tag !== '*' && p.q > 0);
}
