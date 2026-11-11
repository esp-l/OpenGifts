import { describe, expect, it } from 'vitest';
import { formatPrice, parseMachinePrice, parsePrice, toInputValue } from './price';

describe('parsePrice', () => {
	it.each([
		['2 399,-', 239900],
		['2.399,00 kr', 239900],
		['kr 2399', 239900],
		['NOK 1 499', 149900],
		['1 299,-', 129900],
		['$1,299.99', 129999],
		['12,50', 1250],
		['12.5', 1250],
		['1.299', 129900],
		['2399', 239900],
		['Fra 499 kr', 49900]
	])('%s → %d', (input, expected) => {
		expect(parsePrice(input)).toBe(expected);
	});

	it('returns null without digits', () => {
		expect(parsePrice('gratis')).toBeNull();
		expect(parsePrice('')).toBeNull();
	});
});

describe('parseMachinePrice', () => {
	it('treats dots as decimals', () => {
		expect(parseMachinePrice('2399.00')).toBe(239900);
		expect(parseMachinePrice(1299.5)).toBe(129950);
	});
});

describe('formatPrice', () => {
	it('formats NOK without decimals', () => {
		expect(formatPrice(239900, null, 'NOK')?.replace(/\s/g, ' ')).toBe('2 399 kr');
	});
	it('formats ranges', () => {
		const s = formatPrice(50000, 80000, 'NOK')!;
		expect(s).toMatch(/500/);
		expect(s).toMatch(/800/);
	});
	it('returns null when there is no price', () => {
		expect(formatPrice(null, null)).toBeNull();
	});
	it('round-trips through toInputValue', () => {
		expect(toInputValue(239900)).toBe('2399');
		expect(parsePrice(toInputValue(1250))).toBe(1250);
	});
});
