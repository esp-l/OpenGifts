/**
 * Everything that reads or writes reservations lives here.
 *
 * Privacy rule: the owner of a wishlist, signed-out visitors and people outside the
 * owner's families must never be able to tell whether an item is reserved.
 * `reservationsFor` returns `null` for them, and page data built for them never contains
 * reservation-derived fields (no counts, no ordering, no timestamps). See privacy.spec.ts.
 *
 * A reservation belongs to one reserver and may have co-givers (`reservation_partner`).
 * Everyone in that group sees it as "mine"; others see "Reservert av X og Y".
 *
 * People can be in several families, so a list owner's families may not all know each other.
 * Names are only shown to people who share a family with everyone in the group; anyone else
 * sees "Reserved by someone", like an anonymous reservation (see `knowsAll`).
 *
 * Imported reservations (e.g. from Wishlistr) start without a reserver. They hold the item
 * like any other reservation, show the name and comment from the old site, and anyone in
 * the family can claim one as theirs or clear it.
 */
import { and, asc, eq, inArray, isNotNull, isNull, lt, or } from 'drizzle-orm';
import { AppError } from '#lib/i18n/index.ts';
import { oldReservationCutoff } from '#lib/retention.ts';
import { db } from './db';
import { deleteImage } from './images';
import { localizeDefaultName } from './defaultNames';
import { peerIds, sharesFamily } from './families';
import { isListOwner, ownerIdsOf, ownerUsers, ownersPeerIds, sharesFamilyWithOwners } from './owners';
import {
	item,
	reservation,
	reservationPartner,
	user,
	wishlist,
	type Reservation,
	type ReservationVisibility,
	type Wishlist
} from './db/schema';

export interface Viewer {
	id: string;
}

/** Who reserved it on the site it was imported from, and what they wrote. */
export type ImportedFrom = { source: string; name: string | null; comment: string | null };

function importedInfo(r: Reservation): ImportedFrom | null {
	return r.importedFrom ? { source: r.importedFrom, name: r.importedName, comment: r.importedComment } : null;
}

export interface ItemReservations {
	/** Units reserved by anyone. */
	reservedQty: number;
	mine: {
		id: string;
		quantity: number;
		visibility: ReservationVisibility;
		purchased: boolean;
		/** True for the person who made the reservation, false for co-givers. */
		isReserver: boolean;
		/** The other people in the group (reserver and/or co-givers). */
		with: Participant[];
		seeking: boolean;
		note: string | null;
		imported: ImportedFrom | null;
		/** Made over a year ago (for imports: on the old site): worth checking it's still on. */
		old: boolean;
	} | null;
	/** Other groups' reservations; `people` is null when the group chose to stay anonymous. */
	others: {
		reservationId: string;
		people: Participant[] | null;
		quantity: number;
		/** Asking for co-givers; joinable even when anonymous. */
		seeking: boolean;
		note: string | null;
		imported: ImportedFrom | null;
		/** Imported and not yet claimed by anyone here: claim it or clear it. */
		unclaimed: boolean;
		old: boolean;
	}[];
}

/** Only signed-in members of one of the owners' families, never an owner or co-owner. */
export function canSeeReservations(viewer: Viewer | null | undefined, list: Pick<Wishlist, 'id' | 'ownerId'>): viewer is Viewer {
	return !!viewer && !isListOwner(viewer.id, list) && sharesFamilyWithOwners(viewer.id, list);
}

export type Participant = { id: string; name: string; image: string | null };

/** Reserver + co-givers for each reservation, reserver first. */
function participants(reservationIds: string[]): Map<string, Participant[]> {
	const out = new Map<string, Participant[]>();
	if (!reservationIds.length) return out;
	const reservers = db
		.select({ rid: reservation.id, id: user.id, name: user.name, image: user.image })
		.from(reservation)
		.innerJoin(user, eq(user.id, reservation.reserverId))
		.where(inArray(reservation.id, reservationIds))
		.all();
	const partners = db
		.select({ rid: reservationPartner.reservationId, id: user.id, name: user.name, image: user.image })
		.from(reservationPartner)
		.innerJoin(user, eq(user.id, reservationPartner.userId))
		.where(inArray(reservationPartner.reservationId, reservationIds))
		.orderBy(asc(reservationPartner.addedAt))
		.all();
	for (const r of [...reservers, ...partners]) {
		const list = out.get(r.rid) ?? [];
		list.push({ id: r.id, name: r.name, image: r.image });
		out.set(r.rid, list);
	}
	return out;
}

/** Whether the viewer shares a family with every person in the group. */
function knowsAll(peers: Set<string>, group: Participant[]) {
	return group.every((p) => peers.has(p.id));
}

export function reservationsFor(
	viewer: Viewer | null | undefined,
	list: Pick<Wishlist, 'id' | 'ownerId'>
): Record<string, ItemReservations> | null {
	if (!canSeeReservations(viewer, list)) return null;

	const rows = db
		.select({ r: reservation })
		.from(reservation)
		.innerJoin(item, eq(item.id, reservation.itemId))
		.where(eq(item.wishlistId, list.id))
		.orderBy(asc(reservation.createdAt))
		.all()
		.map((x) => x.r);
	const people = participants(rows.map((r) => r.id));
	const peers = peerIds(viewer.id);

	const oldBefore = oldReservationCutoff(new Date()).getTime();
	const out: Record<string, ItemReservations> = {};
	for (const r of rows) {
		const old = r.createdAt.getTime() < oldBefore;
		const entry = (out[r.itemId] ??= { reservedQty: 0, mine: null, others: [] });
		entry.reservedQty += r.quantity;
		const group = people.get(r.id) ?? [];
		if (group.some((p) => p.id === viewer.id)) {
			entry.mine = {
				id: r.id,
				quantity: r.quantity,
				visibility: r.visibility,
				purchased: !!r.purchasedAt,
				isReserver: r.reserverId === viewer.id,
				with: group.filter((p) => p.id !== viewer.id),
				seeking: r.seekingPartners,
				note: r.note,
				imported: importedInfo(r),
				old
			};
		} else {
			const unclaimed = !r.reserverId;
			entry.others.push({
				reservationId: r.id,
				people: r.visibility === 'named' && !unclaimed && knowsAll(peers, group) ? group : null,
				quantity: r.quantity,
				seeking: r.seekingPartners,
				note: r.seekingPartners ? r.note : null,
				imported: importedInfo(r),
				unclaimed,
				old
			});
		}
	}
	return out;
}

export class ReservationError extends AppError {}

/** Loads an item on a list the viewer may see reservations on (not an owner, same family). */
function familyItem(viewer: Viewer, itemId: string) {
	const row = db
		.select({ item, list: { id: wishlist.id, ownerId: wishlist.ownerId } })
		.from(item)
		.innerJoin(wishlist, eq(wishlist.id, item.wishlistId))
		.where(eq(item.id, itemId))
		.get();
	if (!row || row.item.archivedAt || row.item.receivedAt) throw new ReservationError('errors.itemGone');
	if (isListOwner(viewer.id, row.list)) throw new ReservationError('errors.ownList');
	if (!sharesFamilyWithOwners(viewer.id, row.list)) throw new ReservationError('errors.notFamily');
	return row;
}

/** Loads an item for reservation purposes and checks the viewer may act on it. */
function reservableItem(viewer: Viewer, itemId: string) {
	const row = familyItem(viewer, itemId);
	if (!row.item.reservable) throw new ReservationError('errors.notReservable');
	return row;
}

/** The reservation (on this item) the user takes part in, as reserver or co-giver. */
function groupOf(userId: string, itemId: string): Reservation | undefined {
	const own = db
		.select()
		.from(reservation)
		.where(and(eq(reservation.itemId, itemId), eq(reservation.reserverId, userId)))
		.get();
	if (own) return own;
	return db
		.select({ r: reservation })
		.from(reservationPartner)
		.innerJoin(reservation, eq(reservation.id, reservationPartner.reservationId))
		.where(and(eq(reservation.itemId, itemId), eq(reservationPartner.userId, userId)))
		.get()?.r;
}

function reservedQty(itemId: string, excludeReservationId?: string): number {
	return db
		.select({ id: reservation.id, quantity: reservation.quantity })
		.from(reservation)
		.where(eq(reservation.itemId, itemId))
		.all()
		.filter((r) => r.id !== excludeReservationId)
		.reduce((n, r) => n + r.quantity, 0);
}

/** Reserves an item, or updates the quantity/visibility of the viewer's existing group. */
export function reserve(
	viewer: Viewer,
	itemId: string,
	opts: { quantity?: number; visibility?: ReservationVisibility; seeking?: boolean; note?: string | null }
) {
	return db.transaction(() => {
		const row = reservableItem(viewer, itemId);
		const seeking = { seekingPartners: !!opts.seeking, note: opts.seeking ? opts.note || null : null };
		const existing = groupOf(viewer.id, itemId);

		const quantity = row.item.unlimited ? 1 : Math.max(1, Math.floor(opts.quantity ?? existing?.quantity ?? 1));
		const available = row.item.unlimited ? Infinity : row.item.quantity - reservedQty(itemId, existing?.id);
		if (quantity > available) {
			throw available > 0 ? new ReservationError('errors.onlyLeft', { n: available }) : new ReservationError('errors.alreadyReserved');
		}

		if (existing) {
			db.update(reservation)
				.set({
					quantity,
					visibility: opts.visibility ?? existing.visibility,
					...(opts.seeking !== undefined ? seeking : {})
				})
				.where(eq(reservation.id, existing.id))
				.run();
		} else {
			db.insert(reservation)
				.values({ itemId, reserverId: viewer.id, quantity, visibility: opts.visibility ?? 'named', ...seeking })
				.run();
		}
	});
}

function getReservation(reservationId: string) {
	const r = db.select().from(reservation).where(eq(reservation.id, reservationId)).get();
	if (!r) throw new ReservationError('errors.reservationNotFound');
	return r;
}

function isParticipant(r: Reservation, userId: string) {
	if (r.reserverId === userId) return true;
	return !!db
		.select()
		.from(reservationPartner)
		.where(and(eq(reservationPartner.reservationId, r.id), eq(reservationPartner.userId, userId)))
		.get();
}

/** A reservation the viewer takes part in (as reserver or co-giver). */
function ownReservation(viewer: Viewer, reservationId: string) {
	const r = getReservation(reservationId);
	if (!isParticipant(r, viewer.id)) throw new ReservationError('errors.reservationNotFound');
	return r;
}

function addToGroup(r: Reservation, userId: string) {
	reservableItem({ id: userId }, r.itemId); // same rules apply to the person being added
	if (isParticipant(r, userId)) throw new ReservationError('errors.alreadyInGroup');
	if (groupOf(userId, r.itemId)) throw new ReservationError('errors.personReservedSelf');
	db.insert(reservationPartner).values({ reservationId: r.id, userId }).run();
}

/** A participant invites someone into their reservation. */
export function addPartner(viewer: Viewer, reservationId: string, partnerId: string) {
	db.transaction(() => {
		const r = ownReservation(viewer, reservationId);
		reservableItem(viewer, r.itemId);
		// Only people the viewer knows (as offered by coGiverCandidates), not strangers from
		// another of the owner's families.
		if (!sharesFamily(viewer.id, partnerId)) throw new ReservationError('errors.notFamily');
		addToGroup(r, partnerId);
	});
}

/** Someone joins an existing (named) reservation to go in on the gift together. */
export function joinReservation(viewer: Viewer, reservationId: string) {
	db.transaction(() => {
		const r = getReservation(reservationId);
		if (!r.reserverId) throw new ReservationError('errors.claimFirst');
		// Asking for co-givers invites the whole family in; otherwise the viewer must be able to
		// see who they'd be joining (named, and nobody from a family they're not in).
		const known = r.visibility === 'named' && knowsAll(peerIds(viewer.id), participants([r.id]).get(r.id) ?? []);
		if (!known && !r.seekingPartners) throw new ReservationError('errors.anonymousJoin');
		addToGroup(r, viewer.id);
		// They found someone; whoever wants more help can switch it back on.
		if (r.seekingPartners) db.update(reservation).set({ seekingPartners: false }).where(eq(reservation.id, r.id)).run();
	});
}

/**
 * Leaves a reservation. Co-givers just drop out; if the reserver leaves, the oldest
 * co-giver takes over, and with nobody left the reservation is removed.
 */
export function unreserve(viewer: Viewer, reservationId: string) {
	db.transaction(() => {
		const r = ownReservation(viewer, reservationId);
		if (r.reserverId !== viewer.id) {
			db.delete(reservationPartner)
				.where(and(eq(reservationPartner.reservationId, r.id), eq(reservationPartner.userId, viewer.id)))
				.run();
			return;
		}
		const next = db
			.select()
			.from(reservationPartner)
			.where(eq(reservationPartner.reservationId, r.id))
			.orderBy(asc(reservationPartner.addedAt))
			.get();
		if (next) {
			db.update(reservation).set({ reserverId: next.userId }).where(eq(reservation.id, r.id)).run();
			db.delete(reservationPartner)
				.where(and(eq(reservationPartner.reservationId, r.id), eq(reservationPartner.userId, next.userId)))
				.run();
			return;
		}
		db.delete(reservation).where(eq(reservation.id, r.id)).run();
		dropIfArchivedAndFree(r.itemId);
	});
}

/** An archived item disappears for good once nobody is holding it anymore. */
function dropIfArchivedAndFree(itemId: string) {
	if (db.select({ id: reservation.id }).from(reservation).where(eq(reservation.itemId, itemId)).get()) return;
	const gone = db
		.delete(item)
		.where(and(eq(item.id, itemId), isNotNull(item.archivedAt)))
		.returning({ imagePath: item.imagePath })
		.get();
	if (gone) void deleteImage(gone.imagePath);
}

/** An imported reservation that nobody has claimed yet, on a list the viewer may act on. */
function unclaimedImport(viewer: Viewer, reservationId: string) {
	const r = getReservation(reservationId);
	if (!r.importedFrom || r.reserverId) throw new ReservationError('errors.alreadyClaimed');
	familyItem(viewer, r.itemId);
	return r;
}

/** "This was me": the viewer takes over an imported reservation and it becomes theirs. */
export function claimImported(viewer: Viewer, reservationId: string) {
	db.transaction(() => {
		const r = unclaimedImport(viewer, reservationId);
		if (groupOf(viewer.id, r.itemId)) throw new ReservationError('errors.claimOwnReserved');
		db.update(reservation).set({ reserverId: viewer.id, visibility: 'named' }).where(eq(reservation.id, r.id)).run();
	});
}

/** Removes an imported reservation nobody claimed, so the item is free again. */
export function clearImported(viewer: Viewer, reservationId: string) {
	db.transaction(() => {
		const r = unclaimedImport(viewer, reservationId);
		db.delete(reservation).where(eq(reservation.id, r.id)).run();
		dropIfArchivedAndFree(r.itemId);
	});
}

/**
 * Adds a reservation brought over by an import. Only the importer calls this, and it runs
 * as the list owner, so nothing about the reservation is ever returned.
 */
export function addImportedReservation(
	itemId: string,
	from: { source: string; name: string | null; comment: string | null; reservedAt: Date | null }
) {
	db.insert(reservation)
		.values({
			itemId,
			reserverId: null,
			quantity: 1,
			visibility: 'named',
			importedFrom: from.source,
			importedName: from.name,
			importedComment: from.comment,
			importedAt: new Date(),
			...(from.reservedAt ? { createdAt: from.reservedAt } : {})
		})
		.run();
}

export function updateReservation(
	viewer: Viewer,
	reservationId: string,
	patch: { visibility?: ReservationVisibility; purchased?: boolean; seeking?: boolean; note?: string | null }
) {
	const r = ownReservation(viewer, reservationId);
	db.update(reservation)
		.set({
			...(patch.visibility ? { visibility: patch.visibility } : {}),
			...(patch.seeking !== undefined ? { seekingPartners: patch.seeking } : {}),
			...(patch.note !== undefined ? { note: patch.note || null } : {}),
			...(patch.purchased !== undefined ? { purchasedAt: patch.purchased ? new Date() : null } : {})
		})
		.where(eq(reservation.id, r.id))
		.run();
}

/** Whether anyone here holds the item. Unclaimed imports don't count: there's nobody to tell. */
export function hasReservations(itemId: string): boolean {
	return !!db
		.select({ id: reservation.id })
		.from(reservation)
		.where(and(eq(reservation.itemId, itemId), isNotNull(reservation.reserverId)))
		.get();
}

/** Drops imported reservations nobody claimed, e.g. when the owner removes the item. */
export function clearUnclaimedImports(itemId: string) {
	db.delete(reservation).where(and(eq(reservation.itemId, itemId), isNull(reservation.reserverId))).run();
}

/**
 * People the viewer can invite as co-givers on a list: they share a family with both the
 * viewer and the owner, and aren't the owner. Null when the viewer can't see reservations.
 */
export function coGiverCandidates(viewer: Viewer | null | undefined, list: Pick<Wishlist, 'id' | 'ownerId'>) {
	if (!canSeeReservations(viewer, list)) return null;
	const ownerPeers = ownersPeerIds(list);
	const owners = new Set(ownerIdsOf(list));
	const ids = [...peerIds(viewer.id)].filter((id) => ownerPeers.has(id) && id !== viewer.id && !owners.has(id));
	if (!ids.length) return [];
	return db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, ids)).orderBy(asc(user.name)).all();
}

/** Everything the viewer takes part in, for the "Mine gaver" page. */
export function listMyGifts(viewer: Viewer) {
	const partnerOf = db
		.select({ id: reservationPartner.reservationId })
		.from(reservationPartner)
		.where(eq(reservationPartner.userId, viewer.id))
		.all()
		.map((r) => r.id);
	const rows = db
		.select({
			reservation,
			item,
			wishlist: { id: wishlist.id, title: wishlist.title, slug: wishlist.slug, ownerId: wishlist.ownerId },
			owner: { id: user.id, name: user.name, username: user.username, image: user.image, birthday: user.birthday }
		})
		.from(reservation)
		.innerJoin(item, eq(item.id, reservation.itemId))
		.innerJoin(wishlist, eq(wishlist.id, item.wishlistId))
		.innerJoin(user, eq(user.id, wishlist.ownerId))
		.where(
			partnerOf.length
				? inArray(reservation.id, [
						...partnerOf,
						...db.select({ id: reservation.id }).from(reservation).where(eq(reservation.reserverId, viewer.id)).all().map((r) => r.id)
					])
				: eq(reservation.reserverId, viewer.id)
		)
		.orderBy(asc(user.name), asc(reservation.createdAt))
		.all();
	const people = participants(rows.map((r) => r.reservation.id));
	return rows.map((r) => ({
		...r,
		wishlist: { ...r.wishlist, title: localizeDefaultName(r.wishlist.title) },
		with: (people.get(r.reservation.id) ?? []).filter((p) => p.id !== viewer.id),
		owners: ownerUsers(r.wishlist).map((u) => ({ id: u.id, name: u.name, username: u.username, image: u.image, birthday: u.birthday }))
	}));
}

/**
 * Gifts across the viewer's families where someone asked for co-givers and the viewer
 * could join. Never includes the viewer's own wishes (owner privacy) or groups they're in.
 */
export function listSeekingGifts(viewer: Viewer) {
	const rows = db
		.select({
			reservation,
			item,
			wishlist: { id: wishlist.id, title: wishlist.title, slug: wishlist.slug, ownerId: wishlist.ownerId },
			owner: { id: user.id, name: user.name, username: user.username, image: user.image }
		})
		.from(reservation)
		.innerJoin(item, eq(item.id, reservation.itemId))
		.innerJoin(wishlist, eq(wishlist.id, item.wishlistId))
		.innerJoin(user, eq(user.id, wishlist.ownerId))
		.where(
			and(
				eq(reservation.seekingPartners, true),
				isNull(item.archivedAt),
				isNull(item.receivedAt),
				eq(item.reservable, true)
			)
		)
		.orderBy(asc(reservation.createdAt))
		.all();
	const people = participants(rows.map((r) => r.reservation.id));
	const peers = peerIds(viewer.id);
	return rows
		.filter((r) => {
			const group = people.get(r.reservation.id) ?? [];
			// Never the owners' own wishes; must share a family with an owner; not already in the group.
			return canSeeReservations(viewer, r.wishlist) && !group.some((p) => p.id === viewer.id);
		})
		.map((r) => {
			const group = people.get(r.reservation.id) ?? [];
			return {
				...r,
				wishlist: { ...r.wishlist, title: localizeDefaultName(r.wishlist.title) },
				ownerNames: ownerUsers(r.wishlist).map((u) => u.name),
				people: r.reservation.visibility === 'named' && knowsAll(peers, group) ? group : null
			};
		});
}

/**
 * Nightly: clears the names and comments of imported reservations nobody claimed within the
 * retention period. The reservation stays, so the gift is still held; it just reads
 * "Reserved on Wishlistr".
 */
export function scrubImportedNames(cutoff: Date) {
	return db
		.update(reservation)
		.set({ importedName: null, importedComment: null })
		.where(
			and(
				isNotNull(reservation.importedFrom),
				isNull(reservation.reserverId),
				lt(reservation.importedAt, cutoff),
				or(isNotNull(reservation.importedName), isNotNull(reservation.importedComment))
			)
		)
		.run().changes;
}
