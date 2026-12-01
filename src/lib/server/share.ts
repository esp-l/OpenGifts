/**
 * Share links: a list's owners can turn on a secret link (/s/<code>) that shows the list to
 * signed-in people outside its families. Opening the link records access, so they can come
 * back without it. Access only counts while the recorded code is the list's current code:
 * turning sharing off, or making a new link, cuts everyone off at once.
 */
import { randomBytes } from 'node:crypto';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from './db';
import { family, familyMember, listShareAccess, user, wishlist, type Wishlist } from './db/schema';
import { inListAudience, isListOwner, ownerFamilyIds } from './owners';

type ListRef = Pick<Wishlist, 'id' | 'ownerId'>;

const newCode = () => randomBytes(12).toString('base64url');

/** Turns the link on (keeping an existing code) and returns the code. */
export function enableShare(listId: string): string {
	const current = db.select({ code: wishlist.shareCode }).from(wishlist).where(eq(wishlist.id, listId)).get()?.code;
	if (current) return current;
	const code = newCode();
	db.update(wishlist).set({ shareCode: code }).where(eq(wishlist.id, listId)).run();
	return code;
}

/** Turns the link off; everyone who opened it loses access. */
export function disableShare(listId: string) {
	db.transaction(() => {
		db.update(wishlist).set({ shareCode: null }).where(eq(wishlist.id, listId)).run();
		db.delete(listShareAccess).where(eq(listShareAccess.wishlistId, listId)).run();
	});
}

/** A new link; the old one stops working and everyone who opened it loses access. */
export function renewShare(listId: string): string {
	const code = newCode();
	db.transaction(() => {
		db.update(wishlist).set({ shareCode: code }).where(eq(wishlist.id, listId)).run();
		db.delete(listShareAccess).where(eq(listShareAccess.wishlistId, listId)).run();
	});
	return code;
}

/** Whether the user opened the list's current share link. */
export function hasShareAccess(userId: string, list: Pick<Wishlist, 'id'>): boolean {
	return !!db
		.select({ id: listShareAccess.userId })
		.from(listShareAccess)
		.innerJoin(wishlist, and(eq(wishlist.id, listShareAccess.wishlistId), eq(wishlist.shareCode, listShareAccess.shareCode)))
		.where(and(eq(listShareAccess.wishlistId, list.id), eq(listShareAccess.userId, userId)))
		.get();
}

/** May see the list's reservations and reserve: in its families, or through its share link. Owners never. */
export function canReserveOn(userId: string, list: ListRef): boolean {
	if (isListOwner(userId, list)) return false;
	return inListAudience(userId, list) || hasShareAccess(userId, list);
}

/** The list behind a share code, with its creator, if sharing is on. */
export function listForCode(code: string) {
	if (!code) return null;
	return (
		db
			.select({ list: wishlist, owner: { name: user.name, username: user.username, id: user.id } })
			.from(wishlist)
			.innerJoin(user, eq(user.id, wishlist.ownerId))
			.where(eq(wishlist.shareCode, code))
			.get() ?? null
	);
}

/** Opening a share link: gives the user access (unless they already see the list) and returns it. */
export function grantFromCode(userId: string, code: string) {
	const found = listForCode(code);
	if (!found) return null;
	const { list } = found;
	if (!isListOwner(userId, list) && !inListAudience(userId, list)) {
		db.insert(listShareAccess)
			.values({ wishlistId: list.id, userId, shareCode: code })
			.onConflictDoUpdate({ target: [listShareAccess.wishlistId, listShareAccess.userId], set: { shareCode: code } })
			.run();
	}
	return found;
}

/** Lists shown to the user through share links that still work. */
export function sharedWithMe(userId: string) {
	return db
		.select({ id: wishlist.id, title: wishlist.title, slug: wishlist.slug, ownerName: user.name, ownerUsername: user.username, ownerImage: user.image })
		.from(listShareAccess)
		.innerJoin(wishlist, and(eq(wishlist.id, listShareAccess.wishlistId), eq(wishlist.shareCode, listShareAccess.shareCode)))
		.innerJoin(user, eq(user.id, wishlist.ownerId))
		.where(eq(listShareAccess.userId, userId))
		.orderBy(asc(user.name))
		.all();
}

/** The families a list can be shown to (any owner's), with first names for recognising them. */
export function audienceChoices(list: ListRef) {
	const ids = [...ownerFamilyIds(list)];
	if (!ids.length) return [];
	const families = db.select({ id: family.id, name: family.name }).from(family).where(inArray(family.id, ids)).orderBy(asc(family.createdAt)).all();
	const members = db
		.select({ familyId: familyMember.familyId, name: user.name })
		.from(familyMember)
		.innerJoin(user, eq(user.id, familyMember.userId))
		.where(inArray(familyMember.familyId, ids))
		.orderBy(asc(user.name))
		.all();
	return families.map((f) => ({ ...f, memberNames: members.filter((m) => m.familyId === f.id).map((m) => m.name.split(' ')[0]) }));
}
