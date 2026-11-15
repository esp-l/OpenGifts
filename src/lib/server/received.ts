/**
 * Received gifts: instead of deleting a wish once it has been given, the owner marks it as
 * received. It leaves the list and goes into their private archive with who it was from.
 *
 * Privacy: the givers are only what the owner enters, picked from their families or typed
 * in. They are never filled in from reservations. Otherwise marking a wish as received
 * early would show the owner who reserved it.
 */
import { and, asc, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { AppError } from '#lib/i18n/index.ts';
import { db } from './db';
import { item, itemGiver, user, wishlist, type Item } from './db/schema';
import { localizeDefaultName } from './defaultNames';
import { deleteImage } from './images';
import { coOwnedLists, isListOwner, ownerIdsOf, ownersPeerIds } from './owners';
import { listWishlists } from './wishlists';

export class ReceivedError extends AppError {}

export type GiverInput = { userId: string } | { name: string };

const MAX_GIVERS = 20;

/** People the owners could have got it from: everyone in their families except themselves. */
export function giverCandidates(list: { id: string; ownerId: string }) {
	const owners = new Set(ownerIdsOf(list));
	const ids = [...ownersPeerIds(list)].filter((id) => !owners.has(id));
	if (!ids.length) return [];
	return db.select({ id: user.id, name: user.name, image: user.image }).from(user).where(inArray(user.id, ids)).orderBy(asc(user.name)).all();
}

/** Loads an item the user owns (as owner or co-owner), received or not. */
function ownedItem(userId: string, itemId: string) {
	const row = db
		.select({ item, list: { id: wishlist.id, ownerId: wishlist.ownerId } })
		.from(item)
		.innerJoin(wishlist, eq(wishlist.id, item.wishlistId))
		.where(eq(item.id, itemId))
		.get();
	if (!row || row.item.archivedAt || !isListOwner(userId, row.list)) throw new ReceivedError('errors.itemNotFound');
	return row;
}

/** Turns giver input into rows: known people must be in the owners' families; names are trimmed. */
function giverRows(list: { id: string; ownerId: string }, itemId: string, givers: GiverInput[]) {
	const allowed = new Map(giverCandidates(list).map((c) => [c.id, c.name]));
	const rows: { itemId: string; userId: string | null; name: string }[] = [];
	const seen = new Set<string>();
	for (const g of givers) {
		if ('userId' in g) {
			const name = allowed.get(g.userId);
			if (!name || seen.has(g.userId)) continue;
			seen.add(g.userId);
			rows.push({ itemId, userId: g.userId, name });
		} else {
			const name = g.name.replace(/\s+/g, ' ').trim().slice(0, 60);
			if (!name || seen.has(`name:${name.toLowerCase()}`)) continue;
			seen.add(`name:${name.toLowerCase()}`);
			rows.push({ itemId, userId: null, name });
		}
	}
	return rows;
}

function addGiverRows(list: { id: string; ownerId: string }, itemId: string, givers: GiverInput[]) {
	const existing = db.select().from(itemGiver).where(eq(itemGiver.itemId, itemId)).all();
	const have = new Set(existing.map((g) => (g.userId ? g.userId : `name:${g.name.toLowerCase()}`)));
	const rows = giverRows(list, itemId, givers)
		.filter((r) => !have.has(r.userId ?? `name:${r.name.toLowerCase()}`))
		.slice(0, Math.max(0, MAX_GIVERS - existing.length));
	if (rows.length) db.insert(itemGiver).values(rows).run();
}

/** "I got this": moves the wish to the owner's archive, with the givers they name. */
export function markReceived(userId: string, itemId: string, givers: GiverInput[]) {
	db.transaction(() => {
		const { item: it, list } = ownedItem(userId, itemId);
		if (it.receivedAt) throw new ReceivedError('errors.alreadyReceived');
		db.update(item).set({ receivedAt: new Date() }).where(eq(item.id, it.id)).run();
		addGiverRows(list, it.id, givers);
	});
}

export function addGivers(userId: string, itemId: string, givers: GiverInput[]) {
	const { item: it, list } = ownedItem(userId, itemId);
	if (!it.receivedAt) throw new ReceivedError('errors.itemNotFound');
	addGiverRows(list, it.id, givers);
}

export function removeGiver(userId: string, giverId: string) {
	const g = db.select().from(itemGiver).where(eq(itemGiver.id, giverId)).get();
	if (!g) return;
	ownedItem(userId, g.itemId);
	db.delete(itemGiver).where(eq(itemGiver.id, giverId)).run();
}

/** Back onto the list, e.g. when marked by mistake. */
export function unreceive(userId: string, itemId: string) {
	const { item: it } = ownedItem(userId, itemId);
	db.transaction(() => {
		db.update(item).set({ receivedAt: null }).where(eq(item.id, it.id)).run();
		db.delete(itemGiver).where(eq(itemGiver.itemId, it.id)).run();
	});
}

/** Removes a received gift from the archive for good. */
export async function deleteReceived(userId: string, itemId: string) {
	const { item: it } = ownedItem(userId, itemId);
	if (!it.receivedAt) throw new ReceivedError('errors.itemNotFound');
	db.delete(item).where(eq(item.id, it.id)).run();
	await deleteImage(it.imagePath);
}

export type ReceivedGift = {
	id: string;
	title: string;
	description: string | null;
	url: string | null;
	imagePath: string | null;
	priceMin: number | null;
	priceMax: number | null;
	currency: string;
	kind: Item['kind'];
	receivedAt: number;
	list: { id: string; title: string };
	givers: { id: string; userId: string | null; name: string }[];
	/** Who the owners could add as givers (their families). */
	candidates: { id: string; name: string }[];
};

/** The user's archive: received gifts from their own and shared lists, newest first. */
export function listReceived(userId: string): ReceivedGift[] {
	const lists = [...listWishlists(userId), ...coOwnedLists(userId).map((c) => c.wishlist)];
	if (!lists.length) return [];
	const byId = new Map(lists.map((l) => [l.id, l]));
	const items = db
		.select()
		.from(item)
		.where(and(inArray(item.wishlistId, [...byId.keys()]), isNotNull(item.receivedAt)))
		.orderBy(desc(item.receivedAt))
		.all();
	if (!items.length) return [];
	const givers = db
		.select()
		.from(itemGiver)
		.where(inArray(itemGiver.itemId, items.map((i) => i.id)))
		.orderBy(asc(itemGiver.addedAt))
		.all();
	const candidates = new Map<string, { id: string; name: string }[]>();
	return items.map((i) => {
		const list = byId.get(i.wishlistId)!;
		if (!candidates.has(list.id)) candidates.set(list.id, giverCandidates(list).map(({ id, name }) => ({ id, name })));
		return {
			id: i.id,
			title: i.title,
			description: i.description,
			url: i.url,
			imagePath: i.imagePath,
			priceMin: i.priceMin,
			priceMax: i.priceMax,
			currency: i.currency,
			kind: i.kind,
			receivedAt: i.receivedAt!.getTime(),
			list: { id: list.id, title: localizeDefaultName(list.title) },
			givers: givers.filter((g) => g.itemId === i.id).map((g) => ({ id: g.id, userId: g.userId, name: g.name })),
			candidates: candidates.get(list.id)!
		};
	});
}

/** Reads `giver` (user ids) and `giverName` (typed names) from a form. */
export function giversFromForm(form: FormData): GiverInput[] {
	return [
		...form.getAll('giver').map((v) => ({ userId: String(v) })),
		...form
			.getAll('giverName')
			.flatMap((v) => String(v).split(','))
			.filter((s) => s.trim())
			.map((name) => ({ name }))
	].slice(0, 40);
}
