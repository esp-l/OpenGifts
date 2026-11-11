import { LOCALES, type Lang } from './i18n';

/** Price helpers shared by client and server. Amounts are integers in minor units (øre/cents). */

export const CURRENCIES = ['NOK', 'SEK', 'DKK', 'EUR', 'USD', 'GBP'] as const;
export const DEFAULT_CURRENCY = 'NOK';

/** Parses a machine-formatted amount like `2399`, `2399.00` or `"1299.5"`. */
export function parseMachinePrice(value: unknown): number | null {
	if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
	if (typeof value !== 'string') return null;
	const s = value.trim();
	if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s) * 100);
	return parsePrice(s);
}

/**
 * Parses a human-written price such as `2 399,-`, `2.399,00 kr`, `kr 2399`,
 * `$1,299.99` or `12,50`. Returns minor units, or null if no number is found.
 */
export function parsePrice(input: string | null | undefined): number | null {
	if (!input) return null;
	let s = input
		.replace(/[   ]/g, ' ')
		.replace(/[,.]\s*-+/g, '') // "2 399,-"
		.trim();
	const m = /\d(?:[\d.,' ]*\d)?/.exec(s);
	if (!m) return null;
	s = m[0].replace(/[ ']/g, '');

	const lastComma = s.lastIndexOf(',');
	const lastDot = s.lastIndexOf('.');
	if (lastComma >= 0 && lastDot >= 0) {
		const decimal = lastComma > lastDot ? ',' : '.';
		const thousands = decimal === ',' ? '.' : ',';
		s = s.split(thousands).join('').replace(decimal, '.');
	} else if (lastComma >= 0 || lastDot >= 0) {
		const sep = lastComma >= 0 ? ',' : '.';
		const parts = s.split(sep);
		const isThousands = parts.length > 2 || parts[parts.length - 1].length === 3;
		s = isThousands ? parts.join('') : parts.join('.');
	}
	const n = Number(s);
	return Number.isFinite(n) ? Math.round(n * 100) : null;
}

const formatters = new Map<string, Intl.NumberFormat>();
function formatter(currency: string, fraction: boolean, locale: string) {
	const key = `${currency}:${fraction}:${locale}`;
	let f = formatters.get(key);
	if (!f) {
		try {
			f = new Intl.NumberFormat(locale, {
				style: 'currency',
				currency,
				currencyDisplay: 'narrowSymbol',
				minimumFractionDigits: fraction ? 2 : 0,
				maximumFractionDigits: fraction ? 2 : 0
			});
		} catch {
			f = new Intl.NumberFormat(locale, { minimumFractionDigits: fraction ? 2 : 0 });
		}
		formatters.set(key, f);
	}
	return f;
}

/** Formats in the viewer's language (`2 399 kr` in Norwegian, `kr 2,399` in English). */
export function formatPrice(min: number | null, max: number | null, currency = DEFAULT_CURRENCY, lang: Lang = 'nb'): string | null {
	if (min == null && max == null) return null;
	const lo = min ?? max!;
	const hi = max != null && max !== lo ? max : null;
	const fraction = lo % 100 !== 0 || (hi != null && hi % 100 !== 0);
	const f = formatter(currency, fraction, LOCALES[lang]);
	if (hi == null) return f.format(lo / 100);
	return f.formatRange(Math.min(lo, hi) / 100, Math.max(lo, hi) / 100);
}

/** Converts minor units back to an editable string, e.g. 239900 → "2399". */
export function toInputValue(amount: number | null | undefined): string {
	if (amount == null) return '';
	return amount % 100 === 0 ? String(amount / 100) : (amount / 100).toFixed(2).replace('.', ',');
}

/** Lower bound used when grouping/sorting by price. */
export function priceSortKey(min: number | null, max: number | null): number | null {
	return min ?? max ?? null;
}
