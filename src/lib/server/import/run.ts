import { and, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '../db';
import { item, user, wishlist } from '../db/schema';
import { saveImageFromUrl } from '../images';
import { createItem } from '../items';
import { coOwnedLists, isListOwner } from '../owners';
import { scrapeProduct } from '../scrape';
import { listWishlists } from '../wishlists';
import { CURRENCIES } from '#lib/price.ts';
import { fetchWishlistr, WishlistrError } from './wishlistr';

export { WishlistrError };

const MAX_ITEMS = 150;

/** Runs `fn` over `items` with at most `limit` in flight. */
async function pool<T, R>(items: T[], limit: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
	const out: R[] = new Array(items.length);
	let next = 0;
	await Promise.all(
		Array.from({ length: Math.min(limit, items.length) }, async () => {
			while (next < items.length) {
				const i = next++;
				out[i] = await fn(items[i], i);
			}
		})
	);
	return out;
}

/** Lists the user can import into: their own and the ones they co-own. */
export function importTargets(userId: string) {
	return [
		...listWishlists(userId).map((w) => ({ id: w.id, title: w.title, isDefault: w.isDefault, shared: false })),
		...coOwnedLists(userId).map((c) => ({ id: c.wishlist.id, title: c.wishlist.title, isDefault: false, shared: true }))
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
		items: list.items.slice(0, MAX_ITEMS).map((it) => ({
			...it,
			alreadyImported: (!!it.url && urls.has(it.url)) || titles.has(it.title.trim().toLowerCase())
		})),
		truncated: list.items.length > MAX_ITEMS
	};
}

export async function importWishlistr(
	userId: string,
	opts: { input: string; indices: number[]; listId: string; fetchPrices: boolean; useAvatar: boolean }
) {
	const target = db.select().from(wishlist).where(eq(wishlist.id, opts.listId)).get();
	if (!target || !isListOwner(userId, target)) throw new WishlistrError('errors.chooseOwnList');

	// Read the list again here instead of trusting what the browser sends back.
	const list = await fetchWishlistr(opts.input);
	const wanted = new Set(opts.indices);
	const chosen = list.items.slice(0, MAX_ITEMS).filter((_, i) => wanted.has(i));
	if (!chosen.length) throw new WishlistrError('errors.chooseAtLeastOne');

	const prepared = await pool(chosen, 4, async (it) => {
		const imagePath = it.imageUrl ? await saveImageFromUrl(it.imageUrl).catch(() => null) : null;
		let price: { priceMin: number | null; priceMax: number | null; currency: string } = {
			priceMin: null,
			priceMax: null,
			currency: 'NOK'
		};
		if (opts.fetchPrices && it.url) {
			// Same extraction as "Fill in from the link" in the wish form.
			const scraped = await scrapeProduct(it.url).catch(() => null);
			if (scraped?.priceMin != null) {
				price = {
					priceMin: scraped.priceMin,
					priceMax: scraped.priceMax,
					currency: scraped.currency && (CURRENCIES as readonly string[]).includes(scraped.currency) ? scraped.currency : 'NOK'
				};
			}
		}
		return { it, imagePath, price };
	});

	// Insert in wishlistr's order once everything has been fetched.
	for (const { it, imagePath, price } of prepared) {
		createItem(target, {
			title: it.title.slice(0, 200),
			description: it.description?.slice(0, 2000) ?? null,
			url: it.url,
			imagePath,
			...price,
			quantity: 1,
			tierId: null
		});
	}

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
		listId: target.id
	};
}
