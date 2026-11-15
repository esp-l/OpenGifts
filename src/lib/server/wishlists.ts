import { and, asc, desc, eq, isNull, max } from 'drizzle-orm';
import { translator, type Lang } from '#lib/i18n/index.ts';
import { normalizeUsername } from '#lib/username.ts';
import { generateKeyBetween } from 'fractional-indexing';
import { db } from './db';
import { item, tier, user, wishlist, type Wishlist } from './db/schema';

/** Starting tiers, named in the language of whoever switches the list to tiers. */
export function defaultTiers(lang: Lang) {
	const t = translator(lang);
	return [
		{ emoji: '🌟', name: t('catalog.defaults.tierDream') },
		{ emoji: '❤️', name: t('catalog.defaults.tierLove') },
		{ emoji: '👍', name: t('catalog.defaults.tierNice') },
		{ emoji: '🧦', name: t('catalog.defaults.tierSmall') }
	];
}

export function slugify(text: string): string {
	return (
		text
			.toLowerCase()
			.replace(/æ/g, 'ae')
			.replace(/ø/g, 'o')
			.replace(/å/g, 'a')
			.normalize('NFKD')
			.replace(/[̀-ͯ]/g, '')
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 48) || 'list'
	);
}

export function uniqueSlug(ownerId: string, title: string, excludeId?: string): string {
	const base = slugify(title);
	const taken = new Set(
		db
			.select({ slug: wishlist.slug, id: wishlist.id })
			.from(wishlist)
			.where(eq(wishlist.ownerId, ownerId))
			.all()
			.filter((w) => w.id !== excludeId)
			.map((w) => w.slug)
	);
	let slug = base;
	for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
	return slug;
}

export function createWishlist(
	ownerId: string,
	data: { title: string; description?: string | null; isDefault?: boolean; theme?: Wishlist['theme']; eventDate?: string | null; font?: string | null; themePackId?: string | null }
): Wishlist {
	const [{ maxPos }] = db
		.select({ maxPos: max(wishlist.position) })
		.from(wishlist)
		.where(eq(wishlist.ownerId, ownerId))
		.all();
	return db
		.insert(wishlist)
		.values({
			ownerId,
			title: data.title,
			slug: uniqueSlug(ownerId, data.title),
			description: data.description || null,
			isDefault: data.isDefault ?? false,
			theme: data.theme ?? 'enkel',
			eventDate: data.eventDate ?? null,
			font: data.font ?? null,
			themePackId: data.themePackId ?? null,
			position: (maxPos ?? -1) + 1
		})
		.returning()
		.get();
}

export function createDefaultWishlist(ownerId: string, lang: Lang = 'en') {
	return createWishlist(ownerId, { title: translator(lang)('catalog.defaults.listTitle'), isDefault: true });
}

export function updateWishlist(
	list: Wishlist,
	data: Partial<Pick<Wishlist, 'title' | 'description' | 'visibility' | 'theme' | 'eventDate' | 'font' | 'themePackId'>>
) {
	const values: Partial<Wishlist> = { ...data };
	if (data.title && data.title !== list.title) values.slug = uniqueSlug(list.ownerId, data.title, list.id);
	return db.update(wishlist).set(values).where(eq(wishlist.id, list.id)).returning().get();
}

export function makeDefault(list: Wishlist) {
	db.transaction((tx) => {
		tx.update(wishlist).set({ isDefault: false }).where(eq(wishlist.ownerId, list.ownerId)).run();
		tx.update(wishlist).set({ isDefault: true }).where(eq(wishlist.id, list.id)).run();
	});
}

export function listWishlists(ownerId: string) {
	return db
		.select()
		.from(wishlist)
		.where(eq(wishlist.ownerId, ownerId))
		.orderBy(desc(wishlist.isDefault), asc(wishlist.position))
		.all();
}

export function findUserByUsername(username: string) {
	return db.select().from(user).where(eq(user.username, normalizeUsername(username))).get();
}

export function getDefaultWishlist(ownerId: string) {
	return listWishlists(ownerId)[0];
}

export function getWishlist(ownerId: string, slug: string) {
	return db
		.select()
		.from(wishlist)
		.where(and(eq(wishlist.ownerId, ownerId), eq(wishlist.slug, slug)))
		.get();
}

export function getWishlistById(id: string) {
	return db.select().from(wishlist).where(eq(wishlist.id, id)).get();
}

/** Visible (non-archived) items in owner order. */
export function listItems(wishlistId: string) {
	return db
		.select()
		.from(item)
		.where(and(eq(item.wishlistId, wishlistId), isNull(item.archivedAt), isNull(item.receivedAt)))
		.orderBy(asc(item.position))
		.all();
}

export function listTiers(wishlistId: string) {
	return db.select().from(tier).where(eq(tier.wishlistId, wishlistId)).orderBy(asc(tier.position)).all();
}

export function ensureTiers(wishlistId: string, lang: Lang = 'en') {
	if (listTiers(wishlistId).length > 0) return;
	db.insert(tier)
		.values(defaultTiers(lang).map((t, i) => ({ ...t, wishlistId, position: i })))
		.run();
}

/** Position key that puts a new item at the end of the list. */
export function endPosition(wishlistId: string): string {
	const last = db
		.select({ position: item.position })
		.from(item)
		.where(eq(item.wishlistId, wishlistId))
		.orderBy(desc(item.position))
		.limit(1)
		.get();
	return generateKeyBetween(last?.position ?? null, null);
}

/**
 * When leaving the tier layout, rewrite positions so the flat order follows
 * the tiers top-to-bottom (untiered items last).
 */
export function flattenTierOrder(wishlistId: string) {
	const tiers = listTiers(wishlistId);
	const rank = new Map(tiers.map((t, i) => [t.id, i]));
	const items = listItems(wishlistId).sort((a, b) => {
		const ra = a.tierId ? (rank.get(a.tierId) ?? tiers.length) : tiers.length;
		const rb = b.tierId ? (rank.get(b.tierId) ?? tiers.length) : tiers.length;
		return ra - rb || (a.position < b.position ? -1 : a.position > b.position ? 1 : 0);
	});
	let prev: string | null = null;
	db.transaction((tx) => {
		for (const it of items) {
			prev = generateKeyBetween(prev, null);
			tx.update(item).set({ position: prev }).where(eq(item.id, it.id)).run();
		}
	});
}
