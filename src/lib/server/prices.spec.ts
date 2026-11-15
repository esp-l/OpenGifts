import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from './db';
import { item, siteSetting, user } from './db/schema';
import { newId } from './id';
import { createItem } from './items';
import { maybeRefreshPrices, plausiblePrice, refreshPrices } from './prices';
import { createDefaultWishlist } from './wishlists';

function listOf() {
	const u = db.insert(user).values({ id: newId(), name: 'P', email: `${newId()}@example.com`, username: 'p' + newId(6).toLowerCase() }).returning().get();
	return createDefaultWishlist(u.id);
}
const base = { description: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null };
const get = (id: string) => db.select().from(item).where(eq(item.id, id)).get()!;

const noScrape = async () => ({ priceMin: null, priceMax: null, currency: null });

describe('nightly price updates', () => {
	it('updates only tracked prices, and keeps the old one when the shop has none', async () => {
		const list = listOf();
		const tracked = createItem(list, { ...base, title: 'A', url: 'https://shop.test/a', priceMin: 10000, priceAutoUpdate: true });
		const typed = createItem(list, { ...base, title: 'B', url: 'https://shop.test/b', priceMin: 10000 });
		const gone = createItem(list, { ...base, title: 'C', url: 'https://shop.test/c', priceMin: 5000, priceAutoUpdate: true });
		const prices: Record<string, number | null> = { 'https://shop.test/a': 8990, 'https://shop.test/b': 1, 'https://shop.test/c': null };
		const seen: string[] = [];
		const scrape = async (url: string) => {
			seen.push(url);
			if (!(url in prices)) throw new Error('not ours');
			return { priceMin: prices[url], priceMax: null, currency: 'NOK' };
		};

		await refreshPrices(scrape, new Date('2026-11-16T03:00:00Z'));
		expect(seen).not.toContain('https://shop.test/b');
		expect(get(tracked.id)).toMatchObject({ priceMin: 8990, priceAutoUpdate: true });
		expect(get(tracked.id).priceCheckedAt).toEqual(new Date('2026-11-16T03:00:00Z'));
		expect(get(typed.id).priceMin).toBe(10000);
		expect(get(gone.id).priceMin).toBe(5000);
	});

	it('ignores prices in currencies the site does not support', async () => {
		const list = listOf();
		const a = createItem(list, { ...base, title: 'A', url: 'https://shop.test/x', priceMin: 10000, priceAutoUpdate: true });
		await refreshPrices(async () => ({ priceMin: 1, priceMax: null, currency: 'XYZ' }));
		expect(get(a.id).priceMin).toBe(10000);
	});

	it('keeps the last good price when a reading looks wrong', async () => {
		const list = listOf();
		const mk = (title: string, priceMin: number) =>
			createItem(list, { ...base, title, url: `https://shop.test/${title}`, priceMin, priceAutoUpdate: true });
		const sale = mk('sale', 100000); // 30% off: believable
		const crash = mk('crash', 100000); // 99 kr for a 1000 kr thing: an accessory or a placeholder
		const jump = mk('jump', 10000); // 100 → 900 kr: some other product
		const dollars = mk('dollars', 10000); // suddenly in USD
		const readings: Record<string, { priceMin: number; currency: string }> = {
			sale: { priceMin: 70000, currency: 'NOK' },
			crash: { priceMin: 9900, currency: 'NOK' },
			jump: { priceMin: 90000, currency: 'NOK' },
			dollars: { priceMin: 1000, currency: 'USD' }
		};
		const res = await refreshPrices(async (url) => ({ ...readings[url.split('/').pop()!], priceMax: null }));
		expect(get(sale.id).priceMin).toBe(70000);
		expect(get(crash.id).priceMin).toBe(100000);
		expect(get(jump.id).priceMin).toBe(10000);
		expect(get(dollars.id)).toMatchObject({ priceMin: 10000, currency: 'NOK' });
		expect(res).toMatchObject({ changed: 1, rejected: 3 });
		// The flag stays on, so a sane price later on is still picked up.
		expect(get(crash.id).priceAutoUpdate).toBe(true);
	});

	it('judges readings against the last good price', () => {
		expect(plausiblePrice({ priceMin: null, currency: 'NOK' }, { priceMin: 5, currency: 'NOK' })).toBe(true);
		expect(plausiblePrice({ priceMin: 1000, currency: 'NOK' }, { priceMin: 400, currency: 'NOK' })).toBe(true);
		expect(plausiblePrice({ priceMin: 1000, currency: 'NOK' }, { priceMin: 399, currency: 'NOK' })).toBe(false);
		expect(plausiblePrice({ priceMin: 1000, currency: 'NOK' }, { priceMin: 2500, currency: 'NOK' })).toBe(true);
		expect(plausiblePrice({ priceMin: 1000, currency: 'NOK' }, { priceMin: 2501, currency: 'NOK' })).toBe(false);
		expect(plausiblePrice({ priceMin: 1000, currency: 'NOK' }, { priceMin: 0, currency: 'NOK' })).toBe(false);
	});

	it('runs at most once a night, between 03:00 and 06:00', async () => {
		db.delete(siteSetting).where(eq(siteSetting.key, 'prices_refreshed_on')).run();
		expect(await maybeRefreshPrices(new Date(2026, 10, 16, 2, 59), noScrape)).toBeNull();
		expect(await maybeRefreshPrices(new Date(2026, 10, 15, 14, 0), noScrape)).toBeNull();
		expect(await maybeRefreshPrices(new Date(2026, 10, 16, 3, 0), noScrape)).not.toBeNull();
		expect(await maybeRefreshPrices(new Date(2026, 10, 16, 5, 45), noScrape)).toBeNull();
		expect(await maybeRefreshPrices(new Date(2026, 10, 17, 3, 15), noScrape)).not.toBeNull();
	});
});
