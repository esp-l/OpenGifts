/**
 * People can be in several families, and two people can share more than one family. None of
 * that should show things twice, and a family should never see people from a family it
 * isn't part of (beyond what the list owner's own family membership already shows).
 *
 *   Hjemme:   Mor, Kari, Ola
 *   Hytta:    Mor, Ola          (Mor and Ola share two families)
 *   Svigers:  Mor, Per          (Per only knows Mor)
 */
import { describe, expect, it } from 'vitest';
import { db } from './db';
import { user } from './db/schema';
import { newId } from './id';
import { createItem } from './items';
import { addMember, createFamily, familiesOf, leaveFamily, peerIds, sharesFamily } from './families';
import { familyOccasions } from './occasions';
import { addPartner, coGiverCandidates, joinReservation, listMyGifts, listSeekingGifts, reserve, updateReservation } from './reservations';
import { getUpdates } from './updates';
import { buildWishlistView, canViewList } from './views';
import { createDefaultWishlist, createWishlist } from './wishlists';

function person(name: string, birthday: string | null = null) {
	const u = db
		.insert(user)
		.values({ id: newId(), name, email: `${newId()}@example.com`, username: name.toLowerCase() + newId(4).toLowerCase(), birthday })
		.returning()
		.get();
	return { u, list: createDefaultWishlist(u.id) };
}
const wish = (list: Parameters<typeof createItem>[0], title: string) =>
	createItem(list, { title, description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });

function setup() {
	const mor = person('Mor', '1960-12-24');
	const kari = person('Kari');
	const ola = person('Ola');
	const per = person('Per');
	const hjemme = createFamily('Hjemme', mor.u.id).id;
	addMember(hjemme, kari.u.id);
	addMember(hjemme, ola.u.id);
	const hytta = createFamily('Hytta', mor.u.id).id;
	addMember(hytta, ola.u.id);
	const svigers = createFamily('Svigers', mor.u.id).id;
	addMember(svigers, per.u.id);
	return { mor, kari, ola, per, hjemme, hytta, svigers };
}

describe('people in several families', () => {
	it('are counted once wherever families overlap', () => {
		const { mor, kari, ola, per } = setup();
		expect([...peerIds(mor.u.id)].sort()).toEqual([mor.u.id, kari.u.id, ola.u.id, per.u.id].sort());
		expect(peerIds(ola.u.id).size).toBe(3); // Ola, Mor, Kari: Mor once despite two families
		expect(sharesFamily(per.u.id, kari.u.id)).toBe(false);

		// The family page lists each family with its own members.
		expect(familiesOf(ola.u.id).map((f) => [f.name, f.members.length])).toEqual([
			['Hjemme', 3],
			['Hytta', 2]
		]);

		// Mor's birthday shows up once for Ola.
		const birthdays = familyOccasions(ola.u.id, 'en', new Date(2026, 11, 1), 20)
			.flatMap((g) => g.items)
			.filter((o) => o.kind === 'birthday' && o.person?.name === 'Mor');
		expect(birthdays).toHaveLength(1);
	});

	it('get one "new wishes" notification per list, whatever the number of shared families', () => {
		const { mor, kari, ola, per } = setup();
		wish(mor.list, 'Sjal');
		wish(mor.list, 'Bok');
		for (const viewer of [kari, ola, per]) {
			const items = getUpdates(viewer.u.id).updates.filter((u) => u.kind === 'items' && u.names.includes('Mor'));
			expect(items).toHaveLength(1);
			expect(items[0]).toMatchObject({ count: 2 });
		}
		// Mor never gets notified about her own wishes.
		expect(getUpdates(mor.u.id).updates.some((u) => u.kind === 'items' && u.names.includes('Mor'))).toBe(false);
		// Per sees nothing from Kari, whom he shares no family with.
		wish(kari.list, 'Hansker');
		expect(getUpdates(per.u.id).updates.some((u) => u.kind === 'items' && u.names.includes('Kari'))).toBe(false);
		expect(getUpdates(ola.u.id).updates.some((u) => u.kind === 'items' && u.names.includes('Kari'))).toBe(true);
	});

	it('show "joined" once per family, only to that family', () => {
		const { mor, kari, ola, per, hytta } = setup();
		const lise = person('Lise');
		addMember(hytta, lise.u.id);
		const joinedFor = (id: string) => getUpdates(id).updates.filter((u) => u.kind === 'joined' && u.name === 'Lise');
		expect(joinedFor(ola.u.id)).toHaveLength(1);
		expect(joinedFor(mor.u.id)).toHaveLength(1);
		expect(joinedFor(kari.u.id)).toHaveLength(0);
		expect(joinedFor(per.u.id)).toHaveLength(0);
	});

	it("don't see the names of people from the owner's other families on reservations", () => {
		const { mor, kari, ola, per } = setup();
		const sjal = wish(mor.list, 'Sjal');
		reserve(kari.u, sjal.id, { visibility: 'named' });

		// Ola shares Hjemme with Kari and sees her name; Per only knows Mor.
		expect(buildWishlistView(ola.u, mor.u, mor.list).reservations![sjal.id].others[0].people).toMatchObject([{ name: 'Kari' }]);
		const perSees = buildWishlistView(per.u, mor.u, mor.list).reservations![sjal.id];
		expect(perSees).toMatchObject({ reservedQty: 1, others: [{ people: null }] });
		expect(JSON.stringify(perSees)).not.toContain('Kari');
		// He still can't double-book it, and can't join a group of strangers uninvited.
		expect(() => reserve(per.u, sjal.id, {})).toThrow(/errors.alreadyReserved/);
		const rid = perSees.others[0].reservationId;
		expect(() => joinReservation(per.u, rid)).toThrow(/errors.anonymousJoin/);
		// Kari can't add him either: they share no family.
		expect(coGiverCandidates(kari.u, mor.list)!.map((c) => c.name)).toEqual(['Ola']);
		expect(() => addPartner(kari.u, rid, per.u.id)).toThrow(/errors.notFamily/);
		addPartner(kari.u, rid, ola.u.id);
		expect(buildWishlistView(per.u, mor.u, mor.list).reservations![sjal.id].others[0].people).toBeNull();
	});

	it('can answer a call for co-givers across families, and then see each other', () => {
		const { mor, kari, per } = setup();
		const kåpe = wish(mor.list, 'Kåpe');
		reserve(kari.u, kåpe.id, { seeking: true, note: 'Deler gjerne' });
		const seeking = listSeekingGifts(per.u).find((g) => g.item.id === kåpe.id)!;
		expect(seeking.people).toBeNull();
		expect(JSON.stringify(seeking)).not.toContain('Kari');

		joinReservation(per.u, seeking.reservation.id);
		expect(buildWishlistView(per.u, mor.u, mor.list).reservations![kåpe.id].mine).toMatchObject({ with: [{ name: 'Kari' }] });
		expect(listMyGifts(per.u).map((g) => g.with.map((p) => p.name))).toEqual([['Kari']]);
		// The owner still sees nothing.
		expect(buildWishlistView(mor.u, mor.u, mor.list).reservations).toBeNull();
	});

	it('keep seeing a list as long as one shared family is left', () => {
		const { mor, ola, hjemme, hytta } = setup();
		const privat = { ...createWishlist(mor.u.id, { title: 'Privat' }), visibility: 'family' as const };
		const lue = wish(mor.list, 'Lue');
		reserve(ola.u, lue.id, {});
		updateReservation(ola.u, listMyGifts(ola.u)[0].reservation.id, { purchased: true });

		leaveFamily(hjemme, ola.u.id);
		expect(canViewList(ola.u, privat)).toBe(true);
		expect(buildWishlistView(ola.u, mor.u, mor.list).reservations![lue.id].mine).toMatchObject({ purchased: true });

		leaveFamily(hytta, ola.u.id);
		expect(canViewList(ola.u, privat)).toBe(false);
		expect(buildWishlistView(ola.u, mor.u, mor.list).reservations).toBeNull();
		// A gift already bought isn't lost: it stays under "My gifts".
		expect(listMyGifts(ola.u)).toHaveLength(1);
	});
});
