import { and, count, eq, inArray, isNull } from 'drizzle-orm';
import { userPath } from '#lib/username.ts';
import { db } from './db';
import { item, user, wishlist, type Item, type Tier, type User, type Wishlist } from './db/schema';
import { peerIds } from './families';
import { coOwnedLists, inListAudience, isListOwner, ownerIdsOf, ownerUsers } from './owners';
import { canReserveOn, hasShareAccess } from './share';
import { listOccasions } from './occasions';
import { getPack, usablePacks } from './themepacks';
import { coGiverCandidates, reservationsFor, type Viewer } from './reservations';
import { listItems, listTiers, listWishlists } from './wishlists';
import { localizeDefaultName } from './defaultNames';

export function publicUser(u: User) {
	return {
		id: u.id,
		name: u.name,
		username: u.username ?? u.id,
		image: u.image,
		birthday: u.birthday,
		location: u.location
	};
}
export type PublicUser = ReturnType<typeof publicUser>;

/** Explicit allow-list of item fields sent to the browser. */
function itemView(i: Item) {
	return {
		id: i.id,
		title: i.title,
		description: i.description,
		url: i.url,
		imagePath: i.imagePath,
		priceMin: i.priceMin,
		priceMax: i.priceMax,
		currency: i.currency,
		priceAutoUpdate: i.priceAutoUpdate,
		kind: i.kind,
		quantity: i.quantity,
		unlimited: i.unlimited,
		reservable: i.reservable,
		groupGift: i.groupGift,
		position: i.position,
		tierId: i.tierId,
		tileSize: i.tileSize
	};
}
export type ItemView = ReturnType<typeof itemView>;

function wishlistView(w: Wishlist, ownerUsername: string) {
	return {
		id: w.id,
		/** Lists live under their creator's address, also when shown on a co-owner's profile. */
		href: userPath(ownerUsername, w.slug),
		coOwned: false,
		title: localizeDefaultName(w.title),
		slug: w.slug,
		description: w.description,
		isDefault: w.isDefault,
		layout: w.layout,
		audience: w.audience,
		shared: !!w.shareCode,
		theme: w.theme,
		font: w.font,
		themePackId: w.themePackId,
		eventDate: w.eventDate
	};
}
export type WishlistView = ReturnType<typeof wishlistView>;

function tierView(t: Tier) {
	return { id: t.id, name: localizeDefaultName(t.name), emoji: t.emoji };
}
export type TierView = ReturnType<typeof tierView>;

/** Wishes on lists the user created or co-owns. */
export function itemCount(userId: string): number {
	const listIds = [
		...listWishlists(userId).map((w) => w.id),
		...coOwnedLists(userId).map((c) => c.wishlist.id)
	];
	if (!listIds.length) return 0;
	return (
		db
			.select({ n: count() })
			.from(item)
			.where(and(inArray(item.wishlistId, listIds), isNull(item.archivedAt), isNull(item.receivedAt)))
			.get()?.n ?? 0
	);
}

/** Tabs on someone's profile: their own lists, then lists they co-own. */
function profileLists(viewer: Viewer | null | undefined, profile: User) {
	const own = listWishlists(profile.id).map((w) => ({ w, view: wishlistView(w, profile.username ?? profile.id) }));
	const shared = coOwnedLists(profile.id).map((c) => ({
		w: c.wishlist,
		view: { ...wishlistView(c.wishlist, c.ownerUsername ?? c.wishlist.ownerId), coOwned: true }
	}));
	return [...own, ...shared].filter(({ w }) => canViewList(viewer, w)).map(({ view }) => view);
}

/**
 * Data for the wishlist page. The owner and signed-out visitors get exactly the same
 * shape with `reservations: null`; only other signed-in users get reservation info.
 */
export function buildWishlistView(viewer: Viewer | null | undefined, owner: User, list: Wishlist) {
	const isOwner = isListOwner(viewer?.id, list);
	const isFamily = !!viewer && canReserveOn(viewer.id, list);
	return {
		owner: publicUser(owner),
		/** All owners, creator first. More than one for shared lists (e.g. a wedding list). */
		owners: ownerUsers(list).map(publicUser),
		itemCount: itemCount(owner.id),
		wishlist: wishlistView(list, owner.username ?? owner.id),
		wishlists: profileLists(viewer, owner),
		items: listItems(list.id).map(itemView),
		tiers: listTiers(list.id).map(tierView),
		countdown: listOccasions(owner, list),
		isOwner,
		isCreator: !!viewer && viewer.id === list.ownerId,
		isFamily,
		coOwnerCandidates: isOwner && !list.isDefault ? coOwnerCandidates(viewer!.id, list) : null,
		/** The list's theme pack (safe, re-validated values only). */
		themePack: getPack(list.themePackId),
		/** Packs the owner can choose from in the list settings. */
		packs: isOwner ? usablePacks(viewer!.id) : null,
		reservations: reservationsFor(viewer, list),
		coGivers: coGiverCandidates(viewer, list)
	};
}

/** Whether the viewer may open this list at all: an owner, in its families, or through its share link. */
export function canViewList(viewer: Viewer | null | undefined, list: Wishlist) {
	return !!viewer && (isListOwner(viewer.id, list) || inListAudience(viewer.id, list) || hasShareAccess(viewer.id, list));
}

/** People in the viewer's families who could be added as co-owners. */
function coOwnerCandidates(viewerId: string, list: Wishlist) {
	const owners = new Set(ownerIdsOf(list));
	const ids = [...peerIds(viewerId)].filter((id) => !owners.has(id));
	if (!ids.length) return [];
	return db
		.select()
		.from(user)
		.where(inArray(user.id, ids))
		.all()
		.map((u) => ({ id: u.id, name: u.name, image: u.image }))
		.sort((a, b) => a.name.localeCompare(b.name, 'nb'));
}

/** Address of a list, looked up from its creator's id. */
export function findUserByIdForPath(userId: string, slug: string) {
	const u = db.select({ username: user.username }).from(user).where(eq(user.id, userId)).get();
	return userPath(u?.username ?? userId, slug);
}
