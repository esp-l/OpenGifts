/**
 * The personal-data side of accounts: deleting one (by its owner, an admin or the inactivity
 * clean-up), exporting one, and keeping track of when people were last active.
 *
 * Deleting an account removes everything that is theirs, but doesn't pull the rug from
 * under others: a list they share with someone passes to that person, a gift they were
 * going in on with others stays with the others, and a family keeps an admin.
 */
import { and, asc, eq, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { inactiveCutoff, inactiveWarnFrom } from '#lib/retention.ts';
import { AppError } from '#lib/i18n/index.ts';
import { db } from './db';
import {
	family,
	familyMember,
	invite,
	item,
	reservation,
	reservationPartner,
	themePack,
	user,
	wishlist,
	wishlistOwner
} from './db/schema';
import { leaveFamily } from './families';
import { deleteImage } from './images';
import { unreserve } from './reservations';
import { uniqueSlug } from './wishlists';
import { listReceived } from './received';

export class AccountError extends AppError {}

const HALF_DAY = 12 * 60 * 60 * 1000;

/** Notes that the user is around. Writes at most twice a day per user. */
export function touchActivity(userId: string, now = new Date()) {
	db.update(user)
		.set({ lastActiveAt: now })
		.where(and(eq(user.id, userId), or(isNull(user.lastActiveAt), lt(user.lastActiveAt, new Date(now.getTime() - HALF_DAY)))))
		.run();
}

function isLastAdmin(userId: string) {
	const admins = db.select({ id: user.id }).from(user).where(eq(user.isAdmin, true)).all();
	return admins.length === 1 && admins[0].id === userId;
}

/**
 * Deletes an account and everything in it. The site's only admin can't be deleted while
 * anyone else is left, or nobody could run the site.
 */
export async function deleteAccount(userId: string) {
	const me = db.select().from(user).where(eq(user.id, userId)).get();
	if (!me) return false;
	const others = db.select({ id: user.id }).from(user).where(ne(user.id, userId)).limit(1).get();
	if (others && isLastAdmin(userId)) throw new AccountError('errors.lastAdmin');

	const images: (string | null)[] = [me.image];
	db.transaction(() => {
		// Gifts they were part of: whoever they shared it with takes over, as when leaving.
		const held = db.select({ id: reservation.id }).from(reservation).where(eq(reservation.reserverId, userId)).all();
		for (const r of held) unreserve({ id: userId }, r.id);
		db.delete(reservationPartner).where(eq(reservationPartner.userId, userId)).run();

		// Shared lists go to the co-owner who joined first; the rest are deleted with them.
		const lists = db.select().from(wishlist).where(eq(wishlist.ownerId, userId)).all();
		for (const list of lists) {
			const heir = db
				.select({ userId: wishlistOwner.userId })
				.from(wishlistOwner)
				.where(eq(wishlistOwner.wishlistId, list.id))
				.orderBy(asc(wishlistOwner.addedAt))
				.get();
			if (heir) {
				db.update(wishlist)
					.set({ ownerId: heir.userId, isDefault: false, slug: uniqueSlug(heir.userId, list.title) })
					.where(eq(wishlist.id, list.id))
					.run();
				db.delete(wishlistOwner)
					.where(and(eq(wishlistOwner.wishlistId, list.id), eq(wishlistOwner.userId, heir.userId)))
					.run();
			} else {
				images.push(...db.select({ p: item.imagePath }).from(item).where(eq(item.wishlistId, list.id)).all().map((r) => r.p));
			}
		}

		images.push(...db.select({ p: themePack.backgroundPath }).from(themePack).where(eq(themePack.ownerId, userId)).all().map((r) => r.p));

		// Families keep an admin, and empty ones go.
		const families = db.select({ id: familyMember.familyId }).from(familyMember).where(eq(familyMember.userId, userId)).all();
		for (const f of families) leaveFamily(f.id, userId);

		db.update(user).set({ invitedById: null }).where(eq(user.invitedById, userId)).run();
		// The rest (sessions, login, own lists and their wishes, theme packs, invites) cascades.
		db.delete(user).where(eq(user.id, userId)).run();
	});
	await Promise.all(images.map((p) => deleteImage(p)));
	return true;
}

/** Accounts nobody has used since the cut-off, never the site's only admin. */
export function inactiveAccounts(now = new Date()) {
	const lastSeen = sql<number>`coalesce(${user.lastActiveAt}, ${user.createdAt})`;
	return db
		.select({ id: user.id })
		.from(user)
		.where(lt(lastSeen, inactiveCutoff(now).getTime()))
		.all()
		.filter((u) => !isLastAdmin(u.id));
}

/** Nightly: deletes accounts inactive for longer than the retention period. */
export async function purgeInactiveAccounts(now = new Date()) {
	let deleted = 0;
	for (const u of inactiveAccounts(now)) {
		if (await deleteAccount(u.id).catch(() => false)) deleted++;
	}
	return deleted;
}

/** For the admin page: everyone, with when they were last seen and whether deletion is near. */
export function accountActivity(now = new Date()) {
	const warnFrom = inactiveWarnFrom(now).getTime();
	return new Map(
		db
			.select({ id: user.id, lastActiveAt: user.lastActiveAt, createdAt: user.createdAt })
			.from(user)
			.all()
			.map((u) => {
				const last = u.lastActiveAt ?? u.createdAt;
				return [u.id, { lastActiveAt: last.getTime(), deletionSoon: last.getTime() < warnFrom }];
			})
	);
}

/**
 * Everything stored about the user, as they'd want it back. Reservations others made on
 * their lists are left out: those stay a surprise, here too.
 */
export function exportAccount(userId: string) {
	const me = db.select().from(user).where(eq(user.id, userId)).get();
	if (!me) return null;
	const lists = db.select().from(wishlist).where(eq(wishlist.ownerId, userId)).orderBy(asc(wishlist.position)).all();
	const coOwned = db
		.select({ list: wishlist })
		.from(wishlistOwner)
		.innerJoin(wishlist, eq(wishlist.id, wishlistOwner.wishlistId))
		.where(eq(wishlistOwner.userId, userId))
		.all()
		.map((r) => r.list);
	const allLists = [...lists, ...coOwned];
	const items = allLists.length
		? db.select().from(item).where(inArray(item.wishlistId, allLists.map((l) => l.id))).orderBy(asc(item.position)).all()
		: [];

	const partnerOf = db.select({ id: reservationPartner.reservationId }).from(reservationPartner).where(eq(reservationPartner.userId, userId)).all().map((r) => r.id);
	const reservations = db
		.select({ r: reservation, itemTitle: item.title, listTitle: wishlist.title, ownerName: user.name })
		.from(reservation)
		.innerJoin(item, eq(item.id, reservation.itemId))
		.innerJoin(wishlist, eq(wishlist.id, item.wishlistId))
		.innerJoin(user, eq(user.id, wishlist.ownerId))
		.where(partnerOf.length ? or(eq(reservation.reserverId, userId), inArray(reservation.id, partnerOf)) : eq(reservation.reserverId, userId))
		.all();

	const families = db
		.select({ name: family.name, role: familyMember.role, joinedAt: familyMember.joinedAt })
		.from(familyMember)
		.innerJoin(family, eq(family.id, familyMember.familyId))
		.where(eq(familyMember.userId, userId))
		.all();

	const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
	return {
		exportedAt: new Date().toISOString(),
		profile: {
			name: me.name,
			username: me.username,
			email: me.email,
			birthday: me.birthday,
			location: me.location,
			language: me.language,
			picture: me.image,
			isAdmin: !!me.isAdmin,
			createdAt: iso(me.createdAt),
			lastActiveAt: iso(me.lastActiveAt)
		},
		families,
		wishlists: allLists.map((l) => ({
			title: l.title,
			description: l.description,
			sharedWithYou: l.ownerId !== userId,
			visibleTo: l.audience === 'all' ? 'all your families' : 'some of your families',
			shareLinkOn: !!l.shareCode,
			eventDate: l.eventDate,
			createdAt: iso(l.createdAt),
			wishes: items
				.filter((i) => i.wishlistId === l.id && !i.archivedAt && !i.receivedAt)
				.map((i) => ({
					title: i.title,
					description: i.description,
					link: i.url,
					picture: i.imagePath,
					priceMin: i.priceMin,
					priceMax: i.priceMax,
					currency: i.currency,
					kind: i.kind,
					quantity: i.quantity,
					createdAt: iso(i.createdAt)
				}))
		})),
		receivedGifts: listReceived(userId).map((g) => ({
			title: g.title,
			link: g.url,
			list: g.list.title,
			receivedAt: new Date(g.receivedAt).toISOString(),
			from: g.givers.map((x) => x.name)
		})),
		yourReservations: reservations.map(({ r, itemTitle, listTitle, ownerName }) => ({
			wish: itemTitle,
			list: listTitle,
			for: ownerName,
			quantity: r.quantity,
			visibility: r.visibility,
			bought: !!r.purchasedAt,
			lookingForCoGivers: r.seekingPartners,
			note: r.note,
			createdAt: iso(r.createdAt)
		})),
		themePacks: db
			.select({ name: themePack.name, description: themePack.description })
			.from(themePack)
			.where(eq(themePack.ownerId, userId))
			.all(),
		invitesCreated: db
			.select({ createdAt: invite.createdAt, forName: invite.forName, uses: invite.uses })
			.from(invite)
			.where(eq(invite.createdById, userId))
			.all()
	};
}
