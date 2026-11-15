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
			url: 'https://www.netonnet.no/art/pi/1051927.11137/',
			reservation: null
		});
		expect(page.items[1].url).toBe('https://wooting.io/wooting-60he');
		expect(JSON.stringify(page.items)).not.toMatch(/2399kr|\$37|wishlistr\.com\/dp/);
	});

	it('marks /dp/ links without a direct URL for resolving', () => {
		expect(page.items[2].url).toBeNull();
		expect(page.pendingLinks.get(2)).toBe('https://www.wishlistr.com/dp/333/');
	});
});

describe('reservations on wishlistr', () => {
	// Shape of reserved items on a list with reserving switched on (Oct 2026).
	const html = `<ul class="wishlist reserve-mode list-view" id="wishlist">
<li><div class="image"></div><div class="info"><h3>Ny tannbørste</h3><p>Den nye varianten</p></div><div class="reserved" data-id="1" data-token="x"><div class="reserved-marker"><a href="/reserve/kari/view/1/" class="checked"><i class="material-icons check">check</i> <span>Reserved</span></a></div><div class="note"><h5>Reserved on Oct 19, 2026 by <strong>Elise</strong></h5><p class="comment">Reserverer for min mor 🥰</p></div></div></li>
<li><div class="image"></div><div class="info"><h3>Skotørker</h3></div><div class="reserve" data-id="2"><a href="/reserve/kari/item/2/" title="Click to reserve this item"><i class="material-icons">task_alt</i> Reserve <em>&nbsp;this&nbsp;</em> item</a></div></li>
<li><div class="info"><h3>Bok</h3></div><div class="reserved" data-id="3"><div class="reserved-marker"><span>Reserved</span></div><div class="note"><h5>Reserved on Nov 2, 2026</h5></div></div></li>
</ul>`;
	const page = parseWishlistrPage(html, 'kari');

	it('reads who reserved it, their comment and when', () => {
		expect(page.items[0]).toMatchObject({ title: 'Ny tannbørste', description: 'Den nye varianten' });
		expect(page.items[0].reservation).toEqual({ name: 'Elise', comment: 'Reserverer for min mor 🥰', reservedAt: new Date('2026-10-19T12:00:00Z') });
	});

	it('leaves free items unreserved and copes with a missing name', () => {
		expect(page.items[1].reservation).toBeNull();
		expect(page.items[2].reservation).toEqual({ name: null, comment: null, reservedAt: new Date('2026-11-02T12:00:00Z') });
	});

	it('does not mistake the reserve links for item links', () => {
		expect(page.items.map((i) => i.url)).toEqual([null, null, null]);
		expect(page.pendingLinks.size).toBe(0);
	});
});
