/**
 * Nightly price updates for wishes whose price was read from the shop's page.
 *
 * Only items with `priceAutoUpdate` are touched. The flag is set when a price is filled in
 * from the link (or by an import) and cleared as soon as the owner types a price themselves,
 * so a price someone chose is never overwritten.
 *
 * A failed check keeps the price as it is. So does a reading that looks wrong (a price in
 * another currency, or one that fell or jumped far beyond a normal sale or price rise): shops
 * sometimes show the price of an accessory, a monthly instalment or a placeholder, and the
 * last price that made sense is better than that.
 */
import { and, eq, isNotNull, isNull } from 'drizzle-orm';
import { CURRENCIES } from '#lib/price.ts';
import { db } from './db';
import { item } from './db/schema';
import { pool } from './pool';
import { scrapeProduct } from './scrape';

type Scrape = (url: string) => Promise<{ priceMin: number | null; priceMax: number | null; currency: string | null }>;

/** How far a price may move in one night before it's treated as a bad reading. */
const MAX_DROP = 0.4; // to 40% of the old price, i.e. a 60% sale
const MAX_RISE = 2.5;

/** Whether a new reading is believable next to the last good one. */
export function plausiblePrice(old: { priceMin: number | null; currency: string }, next: { priceMin: number; currency: string }) {
	if (old.priceMin == null || old.priceMin <= 0) return true; // nothing to compare with
	if (next.currency !== old.currency) return false;
	if (next.priceMin <= 0) return false;
	const ratio = next.priceMin / old.priceMin;
	return ratio >= MAX_DROP && ratio <= MAX_RISE;
}

/** Checks every tracked item once. Returns how many prices changed. */
export async function refreshPrices(scrape: Scrape = scrapeProduct, now = new Date()) {
	const rows = db
		.select({ id: item.id, url: item.url, priceMin: item.priceMin, priceMax: item.priceMax, currency: item.currency })
		.from(item)
		.where(and(eq(item.priceAutoUpdate, true), isNotNull(item.url), isNull(item.archivedAt), isNull(item.receivedAt)))
		.all();
	let changed = 0;
	let rejected = 0;
	// Gently: two at a time, so shops (and a Raspberry Pi) don't notice.
	await pool(rows, 2, async (row) => {
		const found = await scrape(row.url!).catch(() => null);
		const currency = found?.currency ?? row.currency;
		let usable = found?.priceMin != null && (CURRENCIES as readonly string[]).includes(currency);
		if (usable && !plausiblePrice(row, { priceMin: found!.priceMin!, currency })) {
			usable = false;
			rejected++;
		}
		const price = usable ? { priceMin: found!.priceMin, priceMax: found!.priceMax, currency } : {};
		if (usable && (found!.priceMin !== row.priceMin || found!.priceMax !== row.priceMax || currency !== row.currency)) changed++;
		// Re-check the flag: the owner may have typed a price while the page was loading.
		db.update(item)
			.set({ ...price, priceCheckedAt: now })
			.where(and(eq(item.id, row.id), eq(item.priceAutoUpdate, true)))
			.run();
	});
	return { checked: rows.length, changed, rejected };
}
