import { describe, expect, it } from 'vitest';
import { detectLanguage } from './language';

const detect = (acceptLanguage: string | null, extra: { country?: string; timeZone?: string } = {}) =>
	detectLanguage({ acceptLanguage, country: extra.country ?? null, timeZone: extra.timeZone ?? null, fallback: 'en' });

describe('language for visitors who have not picked one', () => {
	it('uses Norwegian for anyone in Norway, whatever their browser says', () => {
		expect(detect('en-US,en;q=0.9', { country: 'NO' })).toBe('nb');
		expect(detect('de-DE', { timeZone: 'Europe/Oslo' })).toBe('nb');
		expect(detect(null, { timeZone: 'Arctic/Longyearbyen' })).toBe('nb');
	});

	it('uses Norwegian abroad when the browser prefers it', () => {
		expect(detect('nb-NO,nb;q=0.9,en;q=0.8', { country: 'SE' })).toBe('nb');
		expect(detect('nn', { timeZone: 'Europe/London' })).toBe('nb');
		expect(detect('no,en')).toBe('nb');
		expect(detect('de-DE,nb;q=0.7')).toBe('nb');
	});

	it('uses English abroad otherwise', () => {
		expect(detect('en-GB,en;q=0.9,nb;q=0.8', { country: 'GB' })).toBe('en');
		expect(detect('sv-SE,sv;q=0.9', { timeZone: 'Europe/Stockholm' })).toBe('en');
		expect(detect('en,nb')).toBe('en');
	});

	it('falls back to the site default with nothing to go on', () => {
		expect(detectLanguage({ acceptLanguage: null, country: null, timeZone: null, fallback: 'nb' })).toBe('nb');
		expect(detectLanguage({ acceptLanguage: '*', country: 'XX', timeZone: null, fallback: 'en' })).toBe('en');
	});
});
