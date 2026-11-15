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
import { item, siteSetting } from './db/schema';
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
		.where(and(eq(item.priceAutoUpdate, true), isNotNull(item.url), isNull(item.archivedAt)))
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

const LAST_RUN = 'prices_refreshed_on';
/** Local hours (TZ) in which the night's run may start: 03:00 to 06:00. */
const RUN_FROM_HOUR = 3;
const RUN_UNTIL_HOUR = 6;

function localDay(d: Date) {
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Runs the refresh once a night, between 03:00 and 06:00 local time. Safe to call often. */
export async function maybeRefreshPrices(now = new Date(), scrape: Scrape = scrapeProduct) {
	if (now.getHours() < RUN_FROM_HOUR || now.getHours() >= RUN_UNTIL_HOUR) return null;
	const today = localDay(now);
	const last = db.select().from(siteSetting).where(eq(siteSetting.key, LAST_RUN)).get()?.value;
	if (last === today) return null;
	// Claimed before running, so a restart mid-run doesn't start a second pass the same night.
	db.insert(siteSetting)
		.values({ key: LAST_RUN, value: today })
		.onConflictDoUpdate({ target: siteSetting.key, set: { value: today } })
		.run();
	return refreshPrices(scrape, now);
}

let timer: ReturnType<typeof setInterval> | null = null;

/** Started once from hooks.server.ts. Wakes every 15 minutes to see whether tonight's run is due. */
export function startNightlyPriceRefresh() {
	if (timer) return;
	const tick = () =>
		maybeRefreshPrices()
			.then((r) => r && console.log(`price refresh: ${r.checked} checked, ${r.changed} changed, ${r.rejected} odd readings ignored`))
			.catch((e) => console.error('price refresh failed', e));
	timer = setInterval(tick, 15 * 60 * 1000);
	timer.unref?.();
	void tick();
}
