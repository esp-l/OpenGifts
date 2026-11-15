import { describe, expect, it } from 'vitest';
import { localizeDefaultName } from './defaultNames';

describe('default names follow the language', () => {
	it('translates untouched defaults either way', () => {
		expect(localizeDefaultName('Wishlist', 'nb')).toBe('Ønskeliste');
		expect(localizeDefaultName('Ønskeliste', 'en')).toBe('Wishlist');
		expect(localizeDefaultName('Dream gift', 'nb')).toBe('Drømmegave');
		expect(localizeDefaultName('Småtteri', 'en')).toBe('Stocking stuffers');
	});
	it('leaves names people chose alone', () => {
		expect(localizeDefaultName('Bursdag 2026', 'nb')).toBe('Bursdag 2026');
		expect(localizeDefaultName('wishlist', 'nb')).toBe('wishlist');
	});
});
