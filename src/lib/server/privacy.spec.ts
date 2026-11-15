import { describe, expect, it } from 'vitest';
import { db } from './db';
import { user } from './db/schema';
import { newId } from './id';
import { createItem, removeItem, getOwnedItem } from './items';
import { addPartner, joinReservation, listMyGifts, listSeekingGifts, reserve, unreserve, updateReservation } from './reservations';
import { buildWishlistView } from './views';
import { createDefaultWishlist } from './wishlists';
import { addMember, createFamily } from './families';

let currentFamily: string | null = null;
const currentFamilyOf = new Map<string, string>();
function makeUser(name: string) {
	const u = db
		.insert(user)
		.values({ id: newId(), name, email: `${newId()}@example.com`, username: name.toLowerCase() + newId(4).toLowerCase() })
		.returning()
		.get();
	if (!currentFamily) currentFamily = createFamily('Test', u.id).id;
	else addMember(currentFamily, u.id);
	currentFamilyOf.set(u.id, currentFamily);
	return { u, list: createDefaultWishlist(u.id) };
}

function newFamily() {
	currentFamily = null;
}

describe('reservation privacy', () => {
	it('owner and anonymous page data are identical before and after reservations', async () => {
		const { u: owner, list } = makeUser('Owner');
		const { u: giver } = makeUser('Giver');
		const { u: other } = makeUser('Other');
		const a = createItem(list, { title: 'Keyboard', description: null, url: null, priceMin: 239900, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		createItem(list, { title: 'Socks', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 3, tierId: null });

		const ownerBefore = JSON.stringify(buildWishlistView(owner, owner, list));
		const anonBefore = JSON.stringify(buildWishlistView(null, owner, list));

		reserve(giver, a.id, { visibility: 'named' });
		updateReservation(giver, listMyGifts(giver)[0].reservation.id, { purchased: true });

		expect(JSON.stringify(buildWishlistView(owner, owner, list))).toBe(ownerBefore);
		expect(JSON.stringify(buildWishlistView(null, owner, list))).toBe(anonBefore);
		expect(buildWishlistView(owner, owner, list).reservations).toBeNull();
		expect(JSON.stringify(buildWishlistView(owner, owner, list))).not.toMatch(/"Giver"/);

		// Other family members do see it.
		const otherView = buildWishlistView(other, owner, list);
		expect(otherView.reservations?.[a.id]).toMatchObject({ reservedQty: 1, mine: null, others: [{ people: [{ name: 'Giver' }], quantity: 1 }] });
		const giverView = buildWishlistView(giver, owner, list);
		expect(giverView.reservations?.[a.id].mine?.purchased).toBe(true);
	});

	it('anonymous reservations hide the name from others', () => {
		const { u: owner, list } = makeUser('Owner2');
		const { u: giver } = makeUser('Giver2');
		const { u: other } = makeUser('Other2');
		const a = createItem(list, { title: 'Book', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		reserve(giver, a.id, { visibility: 'anonymous' });
		expect(buildWishlistView(other, owner, list).reservations?.[a.id].others).toMatchObject([{ people: null, quantity: 1 }]);
		expect(() => reserve(other, a.id, {})).toThrow(/errors.alreadyReserved/);
		expect(() => reserve(owner, a.id, {})).toThrow(/errors.ownList/);
	});

	it('deleting a reserved item looks the same to the owner but is flagged for the giver', async () => {
		const { u: owner, list } = makeUser('Owner3');
		const { u: giver } = makeUser('Giver3');
		const a = createItem(list, { title: 'Lamp', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		const b = createItem(list, { title: 'Mug', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		reserve(giver, a.id, {});

		await removeItem(getOwnedItem(a.id, list)!);
		await removeItem(getOwnedItem(b.id, list)!);
		const view = buildWishlistView(owner, owner, list);
		expect(view.items).toEqual([]);
		expect(view.itemCount).toBe(0);

		const gifts = listMyGifts(giver);
		expect(gifts).toHaveLength(1);
		expect(gifts[0].item.archivedAt).toBeTruthy();
		unreserve(giver, gifts[0].reservation.id);
		expect(listMyGifts(giver)).toHaveLength(0);
	});
});

describe('ordering', () => {
	it('moves items and keeps keys unique across tiers', async () => {
		const { moveItem } = await import('./items');
		const { ensureTiers, listTiers, listItems } = await import('./wishlists');
		const { u: owner, list } = makeUser('Sorter');
		ensureTiers(list.id);
		const [t1, t2] = listTiers(list.id);
		const mk = (title: string, tierId: string) =>
			createItem(list, { title, description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId });
		const a = mk('a', t1.id);
		const b = mk('b', t2.id);
		const c = mk('c', t1.id);
		const d = mk('d', t2.id);
		// Drop d at the end of tier 1 (after c).
		moveItem(list, getOwnedItem(d.id, list)!, { prevId: c.id, nextId: null, tierId: t1.id });
		// Drop a at the start of tier 2 (before b).
		moveItem(list, getOwnedItem(a.id, list)!, { prevId: null, nextId: b.id, tierId: t2.id });
		const items = listItems(list.id);
		const keys = items.map((i) => i.position);
		expect(new Set(keys).size).toBe(keys.length);
		const inTier = (t: string) => items.filter((i) => i.tierId === t).map((i) => i.title);
		expect(inTier(t1.id)).toEqual(['c', 'd']);
		expect(inTier(t2.id)).toEqual(['a', 'b']);
		void owner;
	});
});

describe('families', () => {
	it('people outside the family see the list like a signed-out visitor', () => {
		newFamily();
		const { u: owner, list } = makeUser('FamOwner');
		const { u: inside } = makeUser('Inside');
		newFamily();
		const { u: outsider } = makeUser('Outsider');
		const a = createItem(list, { title: 'Pen', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		reserve(inside, a.id, {});
		const anon = buildWishlistView(null, owner, list);
		const out = buildWishlistView(outsider, owner, list);
		expect(out.reservations).toBeNull();
		expect(JSON.stringify({ ...out, isOwner: false })).toBe(JSON.stringify(anon));
		expect(() => reserve(outsider, a.id, {})).toThrow(/errors.notFamily/);
	});

	it('unlimited items stay reservable, non-reservable items refuse', () => {
		newFamily();
		const { u: owner, list } = makeUser('Bookworm');
		const { u: g1 } = makeUser('G1');
		const { u: g2 } = makeUser('G2');
		const books = createItem(list, { title: 'Books', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null, unlimited: true });
		const idea = createItem(list, { title: 'Idea', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null, reservable: false });
		reserve(g1, books.id, {});
		reserve(g2, books.id, {});
		expect(buildWishlistView(g1, owner, list).reservations?.[books.id].reservedQty).toBe(2);
		expect(() => reserve(g1, idea.id, {})).toThrow(/errors.notReservable/);
	});
});

describe('updates', () => {
	it('groups new items from family members and excludes own items', async () => {
		const { getUpdates, markUpdatesSeen } = await import('./updates');
		newFamily();
		const { u: me, list: mine } = makeUser('Me');
		const { u: kari, list } = makeUser('Kari');
		newFamily();
		const { list: strangerList } = makeUser('Stranger');
		const mk = (l: typeof list, title: string) =>
			createItem(l, { title, description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		mk(list, 'x');
		mk(list, 'y');
		mk(list, 'z');
		mk(mine, 'mine');
		mk(strangerList, 'nope');
		const { updates, unseen } = getUpdates(me.id);
		const items = updates.filter((u) => u.kind === 'items');
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({ names: ['Kari'], count: 3 });
		expect(unseen).toBeGreaterThan(0);
		markUpdatesSeen(me.id);
		expect(getUpdates(me.id).unseen).toBe(0);
		void kari;
	});
});

describe('shared gifts', () => {
	it('co-givers share a reservation and the owner still sees nothing', () => {
		newFamily();
		const { u: owner, list } = makeUser('Mor');
		const { u: kari } = makeUser('Kari');
		const { u: ola } = makeUser('Ola');
		const { u: per } = makeUser('Per');
		const { u: lise } = makeUser('Lise');
		const a = createItem(list, { title: 'Sykkel', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		const ownerBefore = JSON.stringify(buildWishlistView(owner, owner, list));

		reserve(kari, a.id, {});
		const rid = buildWishlistView(kari, owner, list).reservations![a.id].mine!.id;
		addPartner(kari, rid, ola.id);
		joinReservation(per, rid);

		expect(buildWishlistView(lise, owner, list).reservations![a.id].others[0].people?.map((p) => p.name)).toEqual(['Kari', 'Ola', 'Per']);
		const olaMine = buildWishlistView(ola, owner, list).reservations![a.id].mine!;
		expect(olaMine.isReserver).toBe(false);
		expect(olaMine.with.map((p) => p.name)).toEqual(['Kari', 'Per']);
		expect(listMyGifts(per)).toHaveLength(1);
		expect(() => addPartner(kari, rid, owner.id)).toThrow(/errors.ownList/);
		expect(JSON.stringify(buildWishlistView(owner, owner, list))).toBe(ownerBefore);

		// The reserver leaving hands it over instead of dropping the gift.
		unreserve(kari, rid);
		const after = buildWishlistView(lise, owner, list).reservations![a.id].others;
		expect(after[0].people?.map((p) => p.name)).toEqual(['Ola', 'Per']);
	});

	it('cannot join anonymous reservations', () => {
		newFamily();
		const { list } = makeUser('Far');
		const { u: a } = makeUser('A');
		const { u: b } = makeUser('B');
		const it = createItem(list, { title: 'Bok', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		reserve(a, it.id, { visibility: 'anonymous' });
		expect(() => joinReservation(b, listMyGifts(a)[0].reservation.id)).toThrow(/errors.anonymousJoin/);
	});
});

describe('seeking co-givers', () => {
	it('advertises to the family, never to the owner, and stops once someone joins', () => {
		newFamily();
		const { u: owner, list } = makeUser('Bestemor');
		const { u: kari } = makeUser('Kari2');
		const { u: ola } = makeUser('Ola2');
		const a = createItem(list, { title: 'Stol', description: null, url: null, priceMin: 300000, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		const ownerBefore = JSON.stringify(buildWishlistView(owner, owner, list));

		reserve(kari, a.id, { visibility: 'anonymous', seeking: true, note: 'Deler gjerne på 3' });

		const seen = buildWishlistView(ola, owner, list).reservations![a.id].others[0];
		expect(seen).toMatchObject({ people: null, seeking: true, note: 'Deler gjerne på 3' });
		expect(listSeekingGifts(ola).map((g) => g.item.title)).toEqual(['Stol']);
		expect(listSeekingGifts(owner)).toEqual([]);
		expect(listSeekingGifts(kari)).toEqual([]);
		expect(JSON.stringify(buildWishlistView(owner, owner, list))).toBe(ownerBefore);

		// Anonymous, but asked for help: joining is allowed and reveals Kari only to Ola.
		joinReservation(ola, seen.reservationId);
		const olaMine = buildWishlistView(ola, owner, list).reservations![a.id].mine!;
		expect(olaMine.with.map((p) => p.name)).toEqual(['Kari2']);
		expect(olaMine.seeking).toBe(false);
		expect(listSeekingGifts(ola)).toEqual([]);
		expect(JSON.stringify(buildWishlistView(owner, owner, list))).toBe(ownerBefore);

		updateReservation(ola, olaMine.id, { seeking: true });
		expect(buildWishlistView(kari, owner, list).reservations![a.id].mine!.seeking).toBe(true);
	});
});

describe('shared lists (co-owners)', () => {
	it('treats both partners as owners and opens the list to both families', async () => {
		const { addCoOwner } = await import('./owners');
		const { canViewList } = await import('./views');
		const { getUpdates } = await import('./updates');
		const { db } = await import('./db');
		const { wishlist } = await import('./db/schema');
		const { eq } = await import('drizzle-orm');

		// Kari's family and Ola's family; Kari and Ola are in both.
		newFamily();
		const { u: kari } = makeUser('KariBrud');
		const { u: mor } = makeUser('MorKari');
		newFamily();
		const { u: ola } = makeUser('OlaBrudgom');
		const { u: far } = makeUser('FarOla');
		addMember(listMyFamilyOf(kari), ola.id);

		const { createWishlist } = await import('./wishlists');
		const list = createWishlist(kari.id, { title: 'Bryllup', eventDate: '2027-06-12' });
		db.update(wishlist).set({ visibility: 'family' }).where(eq(wishlist.id, list.id)).run();
		const fresh = db.select().from(wishlist).where(eq(wishlist.id, list.id)).get()!;
		addCoOwner(fresh, kari.id, ola.id);

		const a = createItem(fresh, { title: 'Servise', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		const kariBefore = JSON.stringify(buildWishlistView(kari, kari, fresh));
		const olaBefore = JSON.stringify(buildWishlistView(ola, kari, fresh));

		// Far is only in Ola's family, yet sees and can reserve on the shared, family-only list.
		expect(canViewList(far, fresh)).toBe(true);
		reserve(far, a.id, { seeking: true });
		reserve(mor, createItem(fresh, { title: 'Brødrister', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null }).id, {});

		expect(() => reserve(ola, a.id, {})).toThrow(/errors.ownList/);
		expect(buildWishlistView(ola, kari, fresh).reservations).toBeNull();
		expect(buildWishlistView(ola, kari, fresh).isOwner).toBe(true);
		expect(listSeekingGifts(ola)).toEqual([]);
		expect(listSeekingGifts(kari)).toEqual([]);
		expect(listSeekingGifts(mor).map((g) => g.item.title)).toEqual(['Servise']);
		// Only the new item changes what the owners see, never the reservations.
		const kariAfter = buildWishlistView(kari, kari, fresh);
		expect(kariAfter.reservations).toBeNull();
		expect(JSON.stringify({ ...kariAfter, items: kariAfter.items.slice(0, 1), itemCount: 1 })).toBe(
			JSON.stringify({ ...JSON.parse(kariBefore), itemCount: 1 })
		);
		void olaBefore;

		// The bell: the owners hear nothing about their own list; both families do.
		expect(getUpdates(ola.id).updates.some((u) => u.kind === 'items' && u.listTitle === 'Bryllup')).toBe(false);
		expect(getUpdates(far.id).updates.find((u) => u.kind === 'items' && u.listTitle === 'Bryllup')).toMatchObject({ names: ['KariBrud', 'OlaBrudgom'] });
	});
});

function listMyFamilyOf(u: { id: string }) {
	return currentFamilyOf.get(u.id)!;
}

describe('imported reservations', () => {
	it('hold the item, show name and comment to the family only, and can be claimed', async () => {
		const { addImportedReservation, claimImported } = await import('./reservations');
		newFamily();
		const { u: owner, list } = makeUser('Benedikte');
		const { u: elise } = makeUser('Elise');
		const { u: espen } = makeUser('Espen');
		const a = createItem(list, { title: 'Tannbørste', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		const ownerBefore = JSON.stringify(buildWishlistView(owner, owner, list));
		const anonBefore = JSON.stringify(buildWishlistView(null, owner, list));

		addImportedReservation(a.id, { source: 'wishlistr', name: 'Elise', comment: 'Reserverer for min mor', reservedAt: new Date('2026-10-19T12:00:00Z') });

		expect(JSON.stringify(buildWishlistView(owner, owner, list))).toBe(ownerBefore);
		expect(JSON.stringify(buildWishlistView(null, owner, list))).toBe(anonBefore);

		const seen = buildWishlistView(espen, owner, list).reservations![a.id];
		expect(seen.reservedQty).toBe(1);
		expect(seen.others[0]).toMatchObject({ people: null, unclaimed: true, imported: { source: 'wishlistr', name: 'Elise', comment: 'Reserverer for min mor' } });
		expect(() => reserve(espen, a.id, {})).toThrow(/errors.alreadyReserved/);
		expect(() => joinReservation(espen, seen.others[0].reservationId)).toThrow(/errors.claimFirst/);
		expect(() => claimImported(owner, seen.others[0].reservationId)).toThrow(/errors.ownList/);

		claimImported(elise, seen.others[0].reservationId);
		const mine = buildWishlistView(elise, owner, list).reservations![a.id].mine!;
		expect(mine).toMatchObject({ isReserver: true, imported: { name: 'Elise', comment: 'Reserverer for min mor' } });
		expect(listMyGifts(elise)).toHaveLength(1);
		expect(buildWishlistView(espen, owner, list).reservations![a.id].others[0]).toMatchObject({ unclaimed: false, people: [{ name: 'Elise' }] });
		expect(() => claimImported(espen, mine.id)).toThrow(/errors.alreadyClaimed/);
		expect(JSON.stringify(buildWishlistView(owner, owner, list))).toBe(ownerBefore);
	});

	it('can be cleared by anyone in the family, freeing the item', async () => {
		const { addImportedReservation, clearImported } = await import('./reservations');
		newFamily();
		const { u: owner, list } = makeUser('Eier');
		const { u: kari } = makeUser('KariC');
		newFamily();
		const { u: outsider } = makeUser('Utenfor');
		const a = createItem(list, { title: 'Bok', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		addImportedReservation(a.id, { source: 'wishlistr', name: null, comment: null, reservedAt: null });
		const rid = buildWishlistView(kari, owner, list).reservations![a.id].others[0].reservationId;

		expect(() => clearImported(outsider, rid)).toThrow(/errors.notFamily/);
		clearImported(kari, rid);
		expect(buildWishlistView(kari, owner, list).reservations![a.id]).toBeUndefined();
		reserve(kari, a.id, {});
		expect(listMyGifts(kari)).toHaveLength(1);
	});

	it('vanish with the item when the owner removes it before anyone claimed them', async () => {
		const { addImportedReservation } = await import('./reservations');
		newFamily();
		const { u: owner, list } = makeUser('Fjerner');
		const { u: kari } = makeUser('KariD');
		const a = createItem(list, { title: 'Lampe', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
		addImportedReservation(a.id, { source: 'wishlistr', name: 'Elise', comment: null, reservedAt: null });
		await removeItem(getOwnedItem(a.id, list)!);
		expect(getOwnedItem(a.id, list)).toBeUndefined();
		expect(buildWishlistView(kari, owner, list).reservations).toEqual({});
	});
});

describe('site admins', () => {
	it('can make others admin but never change their own rights', async () => {
		const { setSiteAdmin, listUsersForAdmin } = await import('./site');
		const { eq } = await import('drizzle-orm');
		const { u: boss } = makeUser('Boss');
		const { u: friend } = makeUser('Friend');
		db.update(user).set({ isAdmin: true }).where(eq(user.id, boss.id)).run();

		expect(setSiteAdmin(boss.id, friend.id, true)).toBe(true);
		expect(listUsersForAdmin().find((u) => u.id === friend.id)?.isAdmin).toBe(true);
		expect(setSiteAdmin(boss.id, boss.id, false)).toBe(false);
		expect(setSiteAdmin(friend.id, boss.id, false)).toBe(true);
		expect(listUsersForAdmin().find((u) => u.id === boss.id)?.isAdmin).toBe(false);
	});
});
