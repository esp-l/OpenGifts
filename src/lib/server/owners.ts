/**
 * Who owns a list. A list has one creator (`wishlist.ownerId`) and any number of
 * co-owners (`wishlist_owner`). Every privacy check treats all of them as "the owner":
 * none of them sees reservations, and the list is visible to anyone sharing a family
 * with any of them.
 */
import { and, asc, eq, inArray } from 'drizzle-orm';
import { AppError } from '#lib/i18n/index.ts';
import { db } from './db';
import { user, wishlist, wishlistOwner, type Wishlist } from './db/schema';
import { peerIds, sharesFamily } from './families';

type ListRef = Pick<Wishlist, 'id' | 'ownerId'>;

export function coOwnerIds(listId: string): string[] {
	return db
		.select({ id: wishlistOwner.userId })
		.from(wishlistOwner)
		.where(eq(wishlistOwner.wishlistId, listId))
		.orderBy(asc(wishlistOwner.addedAt))
		.all()
		.map((r) => r.id);
}

/** Creator first, then co-owners in the order they were added. */
export function ownerIdsOf(list: ListRef): string[] {
	return [list.ownerId, ...coOwnerIds(list.id)];
}

export function isListOwner(userId: string | null | undefined, list: ListRef): boolean {
	return !!userId && ownerIdsOf(list).includes(userId);
}

export function sharesFamilyWithOwners(userId: string, list: ListRef): boolean {
	return ownerIdsOf(list).some((id) => sharesFamily(userId, id));
}

/** Everyone sharing a family with any of the owners (owners included). */
export function ownersPeerIds(list: ListRef): Set<string> {
	const out = new Set<string>();
	for (const id of ownerIdsOf(list)) for (const p of peerIds(id)) out.add(p);
	return out;
}

export function ownerUsers(list: ListRef) {
	const ids = ownerIdsOf(list);
	const rows = db.select().from(user).where(inArray(user.id, ids)).all();
	return ids.map((id) => rows.find((r) => r.id === id)!).filter(Boolean);
}

/** Lists the user co-owns (not created), with the creator's username for links. */
export function coOwnedLists(userId: string) {
	return db
		.select({ wishlist, ownerUsername: user.username })
		.from(wishlistOwner)
		.innerJoin(wishlist, eq(wishlist.id, wishlistOwner.wishlistId))
		.innerJoin(user, eq(user.id, wishlist.ownerId))
		.where(eq(wishlistOwner.userId, userId))
		.orderBy(asc(wishlistOwner.addedAt))
		.all();
}

export class OwnerError extends AppError {}

export function addCoOwner(list: Wishlist, actorId: string, userId: string) {
	if (list.isDefault) throw new OwnerError('errors.defaultNotShareable');
	if (!isListOwner(actorId, list)) throw new OwnerError('errors.notYourList');
	if (isListOwner(userId, list)) throw new OwnerError('errors.alreadyOwner');
	if (!sharesFamily(actorId, userId)) throw new OwnerError('errors.onlyFamilyShare');
	db.insert(wishlistOwner).values({ wishlistId: list.id, userId }).onConflictDoNothing().run();
}

/** The creator can remove anyone; a co-owner can only remove themselves. */
export function removeCoOwner(list: Wishlist, actorId: string, userId: string) {
	if (actorId !== list.ownerId && actorId !== userId) throw new OwnerError('errors.onlyCreatorRemoves');
	db.delete(wishlistOwner)
		.where(and(eq(wishlistOwner.wishlistId, list.id), eq(wishlistOwner.userId, userId)))
		.run();
}
