import { and, asc, eq, ne } from 'drizzle-orm';
import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';
import { db } from './db';
import { item, tier, type Item, type TileSize, type Wishlist } from './db/schema';
import { deleteImage } from './images';
import { clearUnclaimedImports, hasReservations } from './reservations';
import { endPosition } from './wishlists';

export type ItemInput = Pick<
	Item,
	'title' | 'description' | 'url' | 'priceMin' | 'priceMax' | 'currency' | 'quantity' | 'tierId'
> &
	Partial<Pick<Item, 'kind' | 'unlimited' | 'reservable' | 'groupGift' | 'priceAutoUpdate'>> & { imagePath?: string | null };

export function getOwnedItem(itemId: string, list: Wishlist) {
	const it = db
		.select()
		.from(item)
		.where(and(eq(item.id, itemId), eq(item.wishlistId, list.id)))
		.get();
	return it && !it.archivedAt && !it.receivedAt ? it : undefined;
}

function validTierId(list: Wishlist, tierId: string | null | undefined) {
	if (!tierId) return null;
	const t = db.select().from(tier).where(and(eq(tier.id, tierId), eq(tier.wishlistId, list.id))).get();
	return t ? t.id : null;
}

export function createItem(list: Wishlist, data: ItemInput) {
	return db
		.insert(item)
		.values({
			...data,
			tierId: validTierId(list, data.tierId),
			wishlistId: list.id,
			position: endPosition(list.id)
		})
		.returning()
		.get();
}

export async function updateItem(list: Wishlist, existing: Item, data: ItemInput) {
	const updated = db
		.update(item)
		.set({ ...data, tierId: data.tierId === undefined ? existing.tierId : validTierId(list, data.tierId) })
		.where(eq(item.id, existing.id))
		.returning()
		.get();
	if (data.imagePath !== undefined && data.imagePath !== existing.imagePath) await deleteImage(existing.imagePath);
	return updated;
}

/**
 * Removing an item someone already reserved archives it instead, so the reserver can
 * be told on their gifts page. For the owner both cases look identical: the item is gone.
 */
export async function removeItem(existing: Item) {
	if (hasReservations(existing.id)) {
		clearUnclaimedImports(existing.id);
		db.update(item).set({ archivedAt: new Date() }).where(eq(item.id, existing.id)).run();
	} else {
		db.delete(item).where(eq(item.id, existing.id)).run();
		await deleteImage(existing.imagePath);
	}
}

/**
 * Moves an item between two neighbours (ids as they appear after the drop, either may be
 * null at the ends). The key is computed here from current DB state, never trusted from the client.
 */
export function moveItem(
	list: Wishlist,
	existing: Item,
	{ prevId, nextId, tierId }: { prevId: string | null; nextId: string | null; tierId?: string | null }
) {
	db.transaction(() => {
		const pos = (id: string | null) =>
			id ? (db.select({ p: item.position }).from(item).where(and(eq(item.id, id), eq(item.wishlistId, list.id))).get()?.p ?? null) : null;
		// Neighbours inside a tier are not necessarily adjacent in the global order, so
		// clamp against the closest global keys to keep every key unique.
		const others = () =>
			db
				.select({ p: item.position })
				.from(item)
				.where(and(eq(item.wishlistId, list.id), ne(item.id, existing.id)))
				.orderBy(asc(item.position))
				.all()
				.map((r) => r.p);
		const bounds = () => {
			let a = pos(prevId);
			let b = pos(nextId);
			const keys = others();
			if (a != null && b == null) b = keys.find((k) => k > a!) ?? null;
			else if (a == null && b != null) a = keys.filter((k) => k < b!).pop() ?? null;
			else if (a == null && b == null) a = keys.at(-1) ?? null;
			return [a, b] as const;
		};
		let [a, b] = bounds();
		if (a != null && b != null && a >= b) {
			// Inconsistent neighbours (e.g. a concurrent edit); renumber and retry once.
			renumber(list.id);
			[a, b] = bounds();
			if (a != null && b != null && a >= b) b = null;
		}
		const position = generateKeyBetween(a, b);
		db.update(item)
			.set({ position, ...(tierId !== undefined ? { tierId: validTierId(list, tierId) } : {}) })
			.where(eq(item.id, existing.id))
			.run();
	});
}

function renumber(wishlistId: string) {
	const rows = db.select({ id: item.id }).from(item).where(eq(item.wishlistId, wishlistId)).orderBy(asc(item.position), asc(item.createdAt)).all();
	const keys = generateNKeysBetween(null, null, rows.length);
	rows.forEach((r, i) => db.update(item).set({ position: keys[i] }).where(eq(item.id, r.id)).run());
}

export function setTileSize(existing: Item, tileSize: TileSize) {
	db.update(item).set({ tileSize }).where(eq(item.id, existing.id)).run();
}
