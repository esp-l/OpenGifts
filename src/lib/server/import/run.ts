import { and, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '../db';
import { item, user, wishlist } from '../db/schema';
import { saveImageFromUrl } from '../images';
import { pool } from '../pool';
import { createItem } from '../items';
import { addImportedReservation } from '../reservations';
import { coOwnedLists, isListOwner } from '../owners';
import { scrapeProduct } from '../scrape';
import { listWishlists } from '../wishlists';
import { localizeDefaultName } from '../defaultNames';
import { CURRENCIES } from '#lib/price.ts';
import { fetchWishlistr, WishlistrError } from './wishlistr';

export { WishlistrError };

const MAX_ITEMS = 150;

/** Lists the user can import into: their own and the ones they co-own. */
export function importTargets(userId: string) {
	return [
		...listWishlists(userId).map((w) => ({ id: w.id, title: localizeDefaultName(w.title), isDefault: w.isDefault, shared: false })),
		...coOwnedLists(userId).map((c) => ({ id: c.wishlist.id, title: localizeDefaultName(c.wishlist.title), isDefault: false, shared: true }))
	];
}

/** Wishes the user already has (by link or name), so re-imports don't create duplicates. */
function existingKeys(userId: string) {
	const ids = importTargets(userId).map((t) => t.id);
	if (!ids.length) return { urls: new Set<string>(), titles: new Set<string>() };
	const rows = db
		.select({ url: item.url, title: item.title })
		.from(item)
		.where(and(inArray(item.wishlistId, ids), isNull(item.archivedAt)))
		.all();
	return {
		urls: new Set(rows.map((r) => r.url).filter((u): u is string => !!u)),
		titles: new Set(rows.map((r) => r.title.trim().toLowerCase()))
	};
}

export async function previewWishlistr(userId: string, input: string) {
	const list = await fetchWishlistr(input);
	const { urls, titles } = existingKeys(userId);
	return {
		...list,
		// The person importing owns the list, so reservations are left out on purpose.
		items: list.items.slice(0, MAX_ITEMS).map(({ reservation: _, ...it }) => ({
			...it,
			alreadyImported: (!!it.url && urls.has(it.url)) || titles.has(it.title.trim().toLowerCase())
		})),
		truncated: list.items.length > MAX_ITEMS
	};
}

type Price = { priceMin: number | null; priceMax: number | null; currency: string };
const NO_PRICE: Price = { priceMin: null, priceMax: null, currency: 'NOK' };

/** Same extraction as "Fill in from the link" in the wish form. */
async function priceFromLink(url: string): Promise<Price> {
	const scraped = await scrapeProduct(url).catch(() => null);
	if (scraped?.priceMin == null) return NO_PRICE;
	return {
		priceMin: scraped.priceMin,
		priceMax: scraped.priceMax,
		currency: scraped.currency && (CURRENCIES as readonly string[]).includes(scraped.currency) ? scraped.currency : 'NOK'
	};
}

/**
 * Fills in prices after the import has returned, for imports nobody is waiting on (an invite).
 * Leaves a wish alone if its owner already typed a price in the meantime.
 */
function fillPricesLater(items: { id: string; url: string | null }[]) {
	const withLinks = items.filter((i): i is { id: string; url: string } => !!i.url);
	void pool(withLinks, 2, async ({ id, url }) => {
		const price = await priceFromLink(url);
		if (price.priceMin == null) return;
		db.update(item)
			.set({ ...price, priceAutoUpdate: true })
			.where(and(eq(item.id, id), isNull(item.priceMin)))
			.run();
	}).catch((e) => console.error('price fill after import failed', e));
}

export async function importWishlistr(
	userId: string,
	opts: {
		input: string;
		/** Which of the list's items to import, or all of them. */
		indices: number[] | 'all';
		listId: string;
		/** `later`: import now and fill in prices in the background. */
		fetchPrices: boolean | 'later';
		useAvatar: boolean;
	}
) {
	const target = db.select().from(wishlist).where(eq(wishlist.id, opts.listId)).get();
	if (!target || !isListOwner(userId, target)) throw new WishlistrError('errors.chooseOwnList');

	// Read the list again here instead of trusting what the browser sends back.
	const list = await fetchWishlistr(opts.input);
	const wanted = opts.indices === 'all' ? null : new Set(opts.indices);
	const chosen = list.items.slice(0, MAX_ITEMS).filter((_, i) => !wanted || wanted.has(i));
	if (!chosen.length) throw new WishlistrError('errors.chooseAtLeastOne');

	const prepared = await pool(chosen, 4, async (it) => {
		const imagePath = it.imageUrl ? await saveImageFromUrl(it.imageUrl).catch(() => null) : null;
		const price = opts.fetchPrices === true && it.url ? await priceFromLink(it.url) : NO_PRICE;
		return { it, imagePath, price };
	});

	// Insert in wishlistr's order once everything has been fetched.
	const created: { id: string; url: string | null }[] = [];
	for (const { it, imagePath, price } of prepared) {
		const row = createItem(target, {
			title: it.title.slice(0, 200),
			description: it.description?.slice(0, 2000) ?? null,
			url: it.url,
			imagePath,
			...price,
			// A price read from the shop keeps itself up to date, like one filled in from the link.
			priceAutoUpdate: price.priceMin != null,
			quantity: 1,
			tierId: null
		});
		// Carried over silently: the family sees them, the owner never hears about them.
		if (it.reservation) addImportedReservation(row.id, { source: 'wishlistr', ...it.reservation });
		created.push({ id: row.id, url: row.url });
	}
	if (opts.fetchPrices === 'later') fillPricesLater(created);

	let avatar = false;
	if (opts.useAvatar && list.avatarUrl) {
		const me = db.select({ image: user.image }).from(user).where(eq(user.id, userId)).get();
		if (!me?.image) {
			const path = await saveImageFromUrl(list.avatarUrl, 320).catch(() => null);
			if (path) {
				db.update(user).set({ image: path }).where(eq(user.id, userId)).run();
				avatar = true;
			}
		}
	}

	return {
		imported: prepared.length,
		withImage: prepared.filter((p) => p.imagePath).length,
		withPrice: prepared.filter((p) => p.price.priceMin != null).length,
		avatar,
		listId: target.id,
		/** How many wishes Wishlistr says the list has, to spot ones that didn't come over. */
		expected: list.expectedCount
	};
}
