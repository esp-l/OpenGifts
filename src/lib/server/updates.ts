/**
 * "Nytt siden sist": built only from when items were added and when people joined a
 * family. Never from reservations, so it can't reveal anything to a list owner.
 */
import { localizeDefaultName } from './defaultNames';
import { and, desc, eq, gt, inArray, isNull, ne } from 'drizzle-orm';
import { db } from './db';
import { family, familyMember, item, user, wishlist } from './db/schema';
import { familyIdsOf, familyRequestsFor } from './families';
import { isListOwner, ownerUsers, sharesFamilyWithOwners } from './owners';

const WINDOW_MS = 14 * 86_400_000;

export type Update =
	| { kind: 'items'; at: number; names: string[]; username: string; image: string | null; listTitle: string; listSlug: string; count: number }
	| { kind: 'joined'; at: number; name: string; username: string; image: string | null; familyName: string }
	| { kind: 'familyRequest'; at: number; name: string; image: string | null; familyName: string };

export function getUpdates(userId: string, limit = 20): { updates: Update[]; unseen: number } {
	const me = db.select({ seen: user.lastSeenUpdatesAt }).from(user).where(eq(user.id, userId)).get();
	// Always show the last two weeks; only things after `seen` count as unread.
	const since = new Date(Date.now() - WINDOW_MS);
	const seen = me?.seen ?? null;

	const updates: Update[] = [];

	// New wishes on lists the user can see as a family member, never their own (or co-owned) lists.
	const rows = db
		.select({
			createdAt: item.createdAt,
			list: { id: wishlist.id, ownerId: wishlist.ownerId, title: wishlist.title, slug: wishlist.slug },
			username: user.username
		})
		.from(item)
		.innerJoin(wishlist, eq(wishlist.id, item.wishlistId))
		.innerJoin(user, eq(user.id, wishlist.ownerId))
		.where(and(isNull(item.archivedAt), isNull(item.receivedAt), gt(item.createdAt, since)))
		.orderBy(desc(item.createdAt))
		.all();
	const visible = new Map<string, boolean>();
	const grouped = new Map<string, Extract<Update, { kind: 'items' }>>();
	for (const r of rows) {
		if (!visible.has(r.list.id)) visible.set(r.list.id, !isListOwner(userId, r.list) && sharesFamilyWithOwners(userId, r.list));
		if (!visible.get(r.list.id)) continue;
		const g = grouped.get(r.list.id);
		if (g) {
			g.count++;
			continue;
		}
		const owners = ownerUsers(r.list);
		grouped.set(r.list.id, {
			kind: 'items',
			at: r.createdAt.getTime(),
			names: owners.map((o) => o.name),
			username: r.username ?? r.list.ownerId,
			image: owners[0]?.image ?? null,
			listTitle: localizeDefaultName(r.list.title),
			listSlug: r.list.slug,
			count: 1
		});
	}
	updates.push(...grouped.values());

	const families = familyIdsOf(userId);
	if (families.length) {
		const joins = db
			.select({ joinedAt: familyMember.joinedAt, familyName: family.name, name: user.name, username: user.username, image: user.image, id: user.id })
			.from(familyMember)
			.innerJoin(family, eq(family.id, familyMember.familyId))
			.innerJoin(user, eq(user.id, familyMember.userId))
			.where(and(inArray(familyMember.familyId, families), ne(familyMember.userId, userId), gt(familyMember.joinedAt, since)))
			.all();
		for (const j of joins)
			updates.push({ kind: 'joined', at: j.joinedAt.getTime(), name: j.name, username: j.username ?? j.id, image: j.image, familyName: j.familyName });
	}

	// Open invitations to join a family stay until answered, however old.
	for (const r of familyRequestsFor(userId))
		updates.push({ kind: 'familyRequest', at: r.at.getTime(), name: r.invitedBy ?? '', image: null, familyName: r.familyName });

	updates.sort((a, b) => b.at - a.at);
	const unseen = updates.filter((u) => !seen || u.at > seen.getTime()).length;
	return { updates: updates.slice(0, limit), unseen };
}

export function markUpdatesSeen(userId: string) {
	db.update(user).set({ lastSeenUpdatesAt: new Date() }).where(eq(user.id, userId)).run();
}
