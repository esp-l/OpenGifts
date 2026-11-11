import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WishlistrError, parseWishlistrInput, parseWishlistrPage, unwrapRedirect } from './wishlistr';

describe('parseWishlistrInput', () => {
	it.each([
		['kari', 'kari'],
		['@Kari', 'kari'],
		['https://www.wishlistr.com/kari/', 'kari'],
		['wishlistr.com/kari', 'kari'],
		['https://www.wishlistr.com/profile/kari/', 'kari'],
		['https://www.wishlistr.com/kari/tag/2399kr/', 'kari']
	])('%s → %s', (input, expected) => expect(parseWishlistrInput(input)).toBe(expected));

	it('rejects other sites and empty input', () => {
		expect(() => parseWishlistrInput('https://example.com/kari')).toThrow(WishlistrError);
		expect(() => parseWishlistrInput('  ')).toThrow(WishlistrError);
	});
});

describe('unwrapRedirect', () => {
	it('pulls the shop link out of affiliate wrappers', () => {
		expect(unwrapRedirect('https://go.skimresources.com/?id=1&url=https%3A%2F%2Fwww.netonnet.no%2Fart%2F1%2F&sref=')).toBe(
			'https://www.netonnet.no/art/1/'
		);
	});
	it('keeps direct links and drops wishlistr links', () => {
		expect(unwrapRedirect('https://wooting.io/a?b=1')).toBe('https://wooting.io/a?b=1');
		expect(unwrapRedirect('https://www.wishlistr.com/dp/1/')).toBeNull();
	});
});

describe('parseWishlistrPage', () => {
	const html = readFileSync(join(import.meta.dirname, 'fixtures', 'wishlistr.html'), 'utf8');
	const page = parseWishlistrPage(html, 'karinordmann');

	it('reads the profile', () => {
		expect(page).toMatchObject({ name: 'Kari', listTitle: 'My Wishlist', expectedCount: 3 });
		expect(page.avatarUrl).toBe('https://www.wishlistr.com/images/avatars/karinordmann.jpg');
	});

	it('reads items with direct links and without tags', () => {
		expect(page.items).toHaveLength(3);
		expect(page.items[0]).toEqual({
			title: 'Raspberry Pi 5 8GB',
			description: 'Gjerne med strømledning',
			imageUrl: 'https://wishlistr-item-img.s3.amazonaws.com/w/1/aaa.jpg',
			url: 'https://www.netonnet.no/art/pi/1051927.11137/'
		});
		expect(page.items[1].url).toBe('https://wooting.io/wooting-60he');
		expect(JSON.stringify(page.items)).not.toMatch(/2399kr|\$37|wishlistr\.com\/dp/);
	});

	it('marks /dp/ links without a direct URL for resolving', () => {
		expect(page.items[2].url).toBeNull();
		expect(page.pendingLinks.get(2)).toBe('https://www.wishlistr.com/dp/333/');
	});
});
