import { describe, expect, it } from 'vitest';
import { USERNAME_RE, normalizeUsername, userPath } from './username';
import { possessive } from './dates';

describe('usernames', () => {
	it('accepts Norwegian letters', () => {
		for (const name of ['Åshild', 'bjørn', 'ærlige.per', 'kari_92']) expect(USERNAME_RE.test(name)).toBe(true);
		for (const name of ['a', 'med mellomrom', 'slash/no', 'x'.repeat(31)]) expect(USERNAME_RE.test(name)).toBe(false);
	});
	it('normalises Mac-style å and case', () => {
		expect(normalizeUsername('Åshild')).toBe('åshild');
	});
	it('encodes paths for redirects', () => {
		expect(userPath('åshild', 'onskeliste')).toBe('/u/%C3%A5shild/onskeliste');
	});
	it('forms Norwegian possessives', () => {
		expect(possessive('Kari', 'nb')).toBe('Karis');
		expect(possessive('Jonas', 'nb')).toBe("Jonas'");
		expect(possessive('Kari', 'en')).toBe("Kari's");
		expect(possessive('Jonas', 'en')).toBe("Jonas'");
	});
});
