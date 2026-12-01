/**
 * What site admins can do beyond the site setup: see every family and person, help someone
 * back into their account with a one-time password link, sign them out everywhere, and add
 * placeholder reservations to wishes.
 *
 * Admins are not let in on reservations by any of this. The overview shows lists and wishes,
 * never whether something is reserved, and adding a placeholder works blind, so an admin who
 * is also a list owner (or outside the family) learns nothing about their gifts.
 */
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { and, asc, count, eq, gt, inArray, isNull, lt } from 'drizzle-orm';
import { AppError } from '#lib/i18n/index.ts';
import { deletionDate } from '#lib/retention.ts';
import { db } from './db';
import { account, family, familyMember, item, passwordReset, session, user, wishlist, wishlistOwner } from './db/schema';
import { accountActivity } from './accounts';
import { newId } from './id';
import { addImportedReservation } from './reservations';

export class AdminError extends AppError {}

// ---------------------------------------------------------------------------------------------
// Overview

/** Every person with their families, how much they have, and when they were last around. */
export function listPeople(now = new Date()) {
	const activity = accountActivity(now);
	const users = db.select().from(user).orderBy(asc(user.name)).all();
	const memberships = db
		.select({ userId: familyMember.userId, id: family.id, name: family.name, role: familyMember.role })
		.from(familyMember)
		.innerJoin(family, eq(family.id, familyMember.familyId))
		.orderBy(asc(family.name))
		.all();
	const listCounts = new Map(
		db
			.select({ id: wishlist.ownerId, n: count() })
			.from(wishlist)
			.groupBy(wishlist.ownerId)
			.all()
			.map((r) => [r.id, r.n])
	);
	const wishCounts = new Map(
		db
			.select({ id: wishlist.ownerId, n: count() })
			.from(item)
			.innerJoin(wishlist, eq(wishlist.id, item.wishlistId))
			.where(and(isNull(item.archivedAt), isNull(item.receivedAt)))
			.groupBy(wishlist.ownerId)
			.all()
			.map((r) => [r.id, r.n])
	);
	const resets = new Map(
		db
			.select({ userId: passwordReset.userId, expiresAt: passwordReset.expiresAt })
			.from(passwordReset)
			.where(gt(passwordReset.expiresAt, now))
			.all()
			.map((r) => [r.userId, r.expiresAt.getTime()])
	);
	return users.map((u) => {
		const a = activity.get(u.id)!;
		return {
			id: u.id,
			name: u.name,
			username: u.username ?? u.id,
			email: u.email,
			image: u.image,
			isAdmin: !!u.isAdmin,
			createdAt: u.createdAt.getTime(),
			lastActiveAt: a.lastActiveAt,
			deletionSoon: a.deletionSoon,
			deletesOn: deletionDate(new Date(a.lastActiveAt)).getTime(),
			families: memberships.filter((m) => m.userId === u.id).map(({ id, name, role }) => ({ id, name, role })),
			lists: listCounts.get(u.id) ?? 0,
			wishes: wishCounts.get(u.id) ?? 0,
			resetLinkUntil: resets.get(u.id) ?? null
		};
	});
}
export type AdminPerson = ReturnType<typeof listPeople>[number];

/** Every family with its members, oldest family first. */
export function listFamilies() {
	const families = db.select().from(family).orderBy(asc(family.createdAt)).all();
	const members = db
		.select({ familyId: familyMember.familyId, role: familyMember.role, joinedAt: familyMember.joinedAt, id: user.id, name: user.name, username: user.username, image: user.image })
		.from(familyMember)
		.innerJoin(user, eq(user.id, familyMember.userId))
		.orderBy(asc(user.name))
		.all();
	const familyCount = new Map<string, number>();
	for (const m of members) familyCount.set(m.id, (familyCount.get(m.id) ?? 0) + 1);
	return families.map((f) => ({
		id: f.id,
		name: f.name,
		createdAt: f.createdAt.getTime(),
		members: members
			.filter((m) => m.familyId === f.id)
			.map((m) => ({
				id: m.id,
				name: m.name,
				username: m.username ?? m.id,
				image: m.image,
				role: m.role,
				joinedAt: m.joinedAt.getTime(),
				/** Also in this many other families. */
				otherFamilies: (familyCount.get(m.id) ?? 1) - 1
			}))
	}));
}

/**
 * One person's lists (created and co-owned) and the wishes on them, for adding placeholder
 * reservations. Deliberately says nothing about reservations.
 */
export function personDetail(userId: string) {
	const u = listPeople().find((p) => p.id === userId);
	if (!u) return null;
	const own = db.select().from(wishlist).where(eq(wishlist.ownerId, userId)).orderBy(asc(wishlist.position), asc(wishlist.createdAt)).all();
	const coOwned = db
		.select({ list: wishlist })
		.from(wishlistOwner)
		.innerJoin(wishlist, eq(wishlist.id, wishlistOwner.wishlistId))
		.where(eq(wishlistOwner.userId, userId))
		.orderBy(asc(wishlistOwner.addedAt))
		.all()
		.map((r) => r.list);
	const lists = [...own, ...coOwned];
	const creators = new Map(
		lists.length
			? db
					.select({ id: user.id, name: user.name, username: user.username })
					.from(user)
					.where(inArray(user.id, [...new Set(lists.map((l) => l.ownerId))]))
					.all()
					.map((c) => [c.id, c])
			: []
	);
	const items = lists.length
		? db
				.select({ id: item.id, wishlistId: item.wishlistId, title: item.title, imagePath: item.imagePath, reservable: item.reservable, position: item.position })
				.from(item)
				.where(and(inArray(item.wishlistId, lists.map((l) => l.id)), isNull(item.archivedAt), isNull(item.receivedAt)))
				.all()
		: [];
	return {
		person: u,
		lists: lists.map((l) => {
			const creator = creators.get(l.ownerId);
			return {
				id: l.id,
				title: l.title,
				slug: l.slug,
				isDefault: l.isDefault,
				audience: l.audience,
				shared: !!l.shareCode,
				creatorUsername: creator?.username ?? l.ownerId,
				/** Set when the person co-owns the list rather than created it. */
				createdBy: l.ownerId === userId ? null : (creator?.name ?? null),
				items: items
					.filter((i) => i.wishlistId === l.id)
					.sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0))
					.map(({ id, title, imagePath, reservable }) => ({ id, title, imagePath, reservable }))
			};
		})
	};
}

// ---------------------------------------------------------------------------------------------
// Placeholder reservations

const clean = (v: unknown, max: number) => {
	const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
	return s || null;
};

/**
 * Adds a reservation nobody has claimed yet, the same kind a Wishlistr import brings along:
 * it holds the wish, and anyone in the family can claim it ("This was me") or clear it. For
 * wishes someone typed in by hand that were already reserved elsewhere.
 *
 * Works without looking: nothing about existing reservations is checked or returned, so the
 * admin can't learn whether the wish was already taken.
 */
export function addPlaceholderReservation(itemId: string, input: { source?: unknown; name?: unknown; comment?: unknown }) {
	const it = db.select().from(item).where(eq(item.id, itemId)).get();
	if (!it || it.archivedAt || it.receivedAt) throw new AdminError('errors.itemGone');
	if (!it.reservable) throw new AdminError('errors.notReservable');
	const source = clean(input.source, 40) ?? 'wishlistr';
	addImportedReservation(it.id, {
		source: source.toLowerCase() === 'wishlistr' ? 'wishlistr' : source,
		name: clean(input.name, 80),
		comment: clean(input.comment, 300),
		reservedAt: null
	});
}

// ---------------------------------------------------------------------------------------------
// Password links

export const RESET_LINK_DAYS = 7;
const hashToken = (token: string) => createHash('sha256').update(token).digest('base64url');

/** Makes a fresh link for the person (replacing any earlier one) and returns its token. */
export function createPasswordReset(userId: string, createdById: string, now = new Date()) {
	if (!db.select({ id: user.id }).from(user).where(eq(user.id, userId)).get()) throw new AdminError('errors.personNotFound');
	const token = randomBytes(24).toString('base64url');
	const expiresAt = new Date(now.getTime() + RESET_LINK_DAYS * 86_400_000);
	db.transaction(() => {
		db.delete(passwordReset).where(eq(passwordReset.userId, userId)).run();
		db.insert(passwordReset).values({ tokenHash: hashToken(token), userId, createdById, expiresAt }).run();
	});
	return { token, expiresAt: expiresAt.getTime() };
}

export function cancelPasswordReset(userId: string) {
	db.delete(passwordReset).where(eq(passwordReset.userId, userId)).run();
}

/** The person a link is for, if it is still valid. */
export function findPasswordReset(token: string, now = new Date()) {
	if (!token || token.length > 100) return null;
	return (
		db
			.select({ userId: user.id, name: user.name, username: user.username, email: user.email, expiresAt: passwordReset.expiresAt })
			.from(passwordReset)
			.innerJoin(user, eq(user.id, passwordReset.userId))
			.where(and(eq(passwordReset.tokenHash, hashToken(token)), gt(passwordReset.expiresAt, now)))
			.get() ?? null
	);
}

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 128;

/**
 * Sets the new password, uses up the link and signs the person out everywhere (also anyone
 * who got hold of their old password). Returns their username for signing in.
 */
export async function usePasswordReset(token: string, password: string, now = new Date()) {
	const reset = findPasswordReset(token, now);
	if (!reset) throw new AdminError('errors.resetLinkInvalid');
	if (password.length < MIN_PASSWORD) throw new AdminError('errors.passwordTooShort', { n: MIN_PASSWORD });
	if (password.length > MAX_PASSWORD) throw new AdminError('errors.passwordTooLong', { n: MAX_PASSWORD });
	const hash = await hashPassword(password);
	db.transaction(() => {
		// Taken in the same transaction, so the same link can't be used twice.
		const taken = db.delete(passwordReset).where(eq(passwordReset.tokenHash, hashToken(token))).run();
		if (taken.changes !== 1) throw new AdminError('errors.resetLinkInvalid');
		const login = db
			.select({ id: account.id })
			.from(account)
			.where(and(eq(account.userId, reset.userId), eq(account.providerId, 'credential')))
			.get();
		if (login) db.update(account).set({ password: hash, updatedAt: now }).where(eq(account.id, login.id)).run();
		else
			db.insert(account)
				.values({ id: newId(), accountId: reset.userId, providerId: 'credential', userId: reset.userId, password: hash, updatedAt: now })
				.run();
		db.delete(session).where(eq(session.userId, reset.userId)).run();
	});
	return { username: reset.username ?? reset.email, email: reset.email };
}

/** Ends every session the person has, on every device. */
export function signOutEverywhere(userId: string) {
	return db.delete(session).where(eq(session.userId, userId)).run().changes;
}

/** Nightly: forgets links that have run out. */
export function purgeExpiredResets(now = new Date()) {
	return db.delete(passwordReset).where(lt(passwordReset.expiresAt, now)).run().changes;
}
