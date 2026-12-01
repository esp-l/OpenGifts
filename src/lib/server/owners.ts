/**
 * Who owns a list. A list has one creator (`wishlist.ownerId`) and any number of
 * co-owners (`wishlist_owner`). Every privacy check treats all of them as "the owner":
 * none of them sees reservations, and the list is visible to anyone sharing a family
 * with any of them, unless the list is narrowed to some of those families (`audience`).
 */
import { and, asc, eq, inArray } from 'drizzle-orm';
import { AppError } from '#lib/i18n/index.ts';
import { db } from './db';
import { familyMember, listFamily, user, wishlist, wishlistOwner, type Wishlist } from './db/schema';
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

/**
 * The families that see a list: every family an owner is in, or, for a list narrowed to
 * some families, the chosen ones an owner is still in. No families left means only the
 * owners (and share-link visitors) see it; it never widens back to all families.
 */
export function listFamilyIds(list: ListRef): string[] {
	const owners = ownerIdsOf(list);
	const ownerFamilies = db
		.selectDistinct({ id: familyMember.familyId })
		.from(familyMember)
		.where(inArray(familyMember.userId, owners))
		.all()
		.map((r) => r.id);
	const audience = db.select({ a: wishlist.audience }).from(wishlist).where(eq(wishlist.id, list.id)).get()?.a ?? 'all';
	if (audience === 'all') return ownerFamilies;
	const chosen = new Set(
		db
			.select({ id: listFamily.familyId })
			.from(listFamily)
			.where(eq(listFamily.wishlistId, list.id))
			.all()
			.map((r) => r.id)
	);
	return ownerFamilies.filter((id) => chosen.has(id));
}

/** Whether the user is in one of the families that see the list (owners aside). */
export function inListAudience(userId: string, list: ListRef): boolean {
	const ids = listFamilyIds(list);
	if (!ids.length) return false;
	return !!db
		.select({ id: familyMember.userId })
		.from(familyMember)
		.where(and(eq(familyMember.userId, userId), inArray(familyMember.familyId, ids)))
		.get();
}

/** Everyone in the families that see the list, owners included. */
export function audiencePeerIds(list: ListRef): Set<string> {
	const ids = listFamilyIds(list);
	const out = new Set(ownerIdsOf(list));
	if (!ids.length) return out;
	for (const r of db.selectDistinct({ id: familyMember.userId }).from(familyMember).where(inArray(familyMember.familyId, ids)).all()) out.add(r.id);
	return out;
}

/** Everyone sharing a family with any of the owners (owners included), whatever the list's audience. */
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

/** The families an owner of the list is in: the ones the list can be narrowed to. */
export function ownerFamilyIds(list: ListRef): Set<string> {
	return new Set(
		db
			.selectDistinct({ id: familyMember.familyId })
			.from(familyMember)
			.where(inArray(familyMember.userId, ownerIdsOf(list)))
			.all()
			.map((r) => r.id)
	);
}

/** Shows the list to all the owners' families, or only to some of them (at least one). */
export function setListAudience(list: ListRef, audience: 'all' | 'some', familyIds: string[] = []) {
	const allowed = ownerFamilyIds(list);
	const chosen = [...new Set(familyIds)].filter((id) => allowed.has(id));
	if (audience === 'some' && !chosen.length) throw new OwnerError('errors.chooseListFamily');
	db.transaction(() => {
		db.update(wishlist).set({ audience }).where(eq(wishlist.id, list.id)).run();
		db.delete(listFamily).where(eq(listFamily.wishlistId, list.id)).run();
		if (audience === 'some') db.insert(listFamily).values(chosen.map((familyId) => ({ wishlistId: list.id, familyId }))).run();
	});
}

/** The families a list narrowed to 'some' is shown to (empty for 'all'). */
export function chosenFamilyIds(listId: string): string[] {
	return db
		.select({ id: listFamily.familyId })
		.from(listFamily)
		.where(eq(listFamily.wishlistId, listId))
		.all()
		.map((r) => r.id);
}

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
