import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { extractProduct, shortenTitle } from './extract';
import { isBlockedAddress } from './fetch';

const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');

describe('extractProduct', () => {
	it('reads JSON-LD products nested in @graph', () => {
		const p = extractProduct(fixture('jsonld.html'), 'https://www.komplett.no/product/123');
		expect(p.title).toBe('Raspberry Pi 5 8GB');
		expect(p.shortTitle).toBe('Raspberry Pi 5 8GB');
		expect(p.priceMin).toBe(239900);
		expect(p.priceMax).toBeNull();
		expect(p.currency).toBe('NOK');
		expect(p.images[0]).toBe('https://cdn.example.com/rpi5-1.jpg');
		expect(p.images).toContain('https://www.komplett.no/img/og.jpg');
		expect(p.description).toBe('Kraftig enkortsdatamaskin med ældre tilbehør.');
	});

	it('falls back to OpenGraph product tags', () => {
		const p = extractProduct(fixture('og-only.html'), 'https://www.elkjop.no/product/cirqa');
		expect(p.shortTitle).toBe('Garmin Cirqa');
		expect(p.priceMin).toBe(349000);
		expect(p.currency).toBe('NOK');
		expect(p.siteName).toBe('Elkjøp');
		expect(p.images).toEqual(['https://www.elkjop.no/image/cirqa.jpg']);
	});

	it('falls back to markup and Norwegian price strings', () => {
		const p = extractProduct(fixture('markup.html'), 'https://wooting.io/60he');
		expect(p.title).toBe('Wooting 60HE v2 - ISO Nordic');
		expect(p.priceMin).toBe(279900);
		expect(p.images).toEqual(['https://wooting.io/products/60he.jpg']);
	});
});

describe('shortenTitle', () => {
	it('keeps hyphenated product names', () => {
		expect(shortenTitle('Kjøp Wooting 60HE v2 - ISO Nordic | wooting.io', null, 'wooting.io')).toBe(
			'Wooting 60HE v2 - ISO Nordic'
		);
	});
	it('cuts long titles at a word boundary', () => {
		const s = shortenTitle('A'.repeat(10) + ' word '.repeat(20), null, 'x.no')!;
		expect(s.length).toBeLessThanOrEqual(60);
	});
});

describe('isBlockedAddress', () => {
	it.each(['127.0.0.1', '10.1.2.3', '192.168.1.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1'])(
		'blocks %s',
		(ip) => expect(isBlockedAddress(ip)).toBe(true)
	);
	it('allows public addresses', () => {
		expect(isBlockedAddress('93.184.216.34')).toBe(false);
		expect(isBlockedAddress('2606:4700::1111')).toBe(false);
	});
});
