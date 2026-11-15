import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from './db';
import { familyMember, reservation, user } from './db/schema';
import { newId } from './id';
import { createItem } from './items';
import { addMember, answerFamilyRequest, createFamily, familyRequestsFor, suggestMembers, suggestableFor } from './families';
import { addImportedReservation, listMyGifts, reserve } from './reservations';
import { addGivers, giverCandidates, listReceived, markReceived, removeGiver, unreceive } from './received';
import { buildWishlistView } from './views';
import { createDefaultWishlist } from './wishlists';
import { exportAccount } from './accounts';

function makeUser(name: string, familyId?: string) {
	const u = db.insert(user).values({ id: newId(), name, email: `${newId()}@example.com`, username: name.toLowerCase() + newId(4).toLowerCase() }).returning().get();
	const fam = familyId ?? createFamily(`Fam ${name}`, u.id).id;
	if (familyId) addMember(familyId, u.id);
	return { u, fam, list: createDefaultWishlist(u.id) };
}
const wish = (list: Parameters<typeof createItem>[0], title: string) =>
	createItem(list, { title, description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });

describe('received gifts', () => {
	it('move to a private archive with the givers the owner names, never the reservers', () => {
		const { u: mor, fam, list } = makeUser('Mor');
		const { u: kari } = makeUser('Kari', fam);
		const { u: ola } = makeUser('Ola', fam);
		const a = wish(list, 'Sykkel');
		wish(list, 'Bok');
		reserve(kari, a.id, {});

		// Mor names only Ola and "Tante Grete"; Kari reserved it but isn't named.
		markReceived(mor.id, a.id, [{ userId: ola.id }, { name: ' Tante  Grete ' }, { userId: 'not-family' }]);
		const archive = listReceived(mor.id);
		expect(archive).toHaveLength(1);
		expect(archive[0].givers.map((g) => g.name)).toEqual(['Ola', 'Tante Grete']);
		expect(JSON.stringify(archive[0].givers)).not.toMatch(/Kari/);
		expect(archive[0].candidates.map((c) => c.name).sort()).toEqual(['Kari', 'Ola']);

		// Gone from the list for everyone; the giver sees it was received.
		expect(buildWishlistView(mor, mor, list).items.map((i) => i.title)).toEqual(['Bok']);
		expect(buildWishlistView(ola, mor, list).items.map((i) => i.title)).toEqual(['Bok']);
		expect(listMyGifts(kari)[0].item.receivedAt).toBeTruthy();

		// Editable: add Kari, remove Ola.
		addGivers(mor.id, a.id, [{ userId: kari.id }, { userId: kari.id }]);
		removeGiver(mor.id, listReceived(mor.id)[0].givers.find((g) => g.name === 'Ola')!.id);
		expect(listReceived(mor.id)[0].givers.map((g) => g.name)).toEqual(['Tante Grete', 'Kari']);
		expect(exportAccount(mor.id)!.receivedGifts).toMatchObject([{ title: 'Sykkel', from: ['Tante Grete', 'Kari'] }]);

		// Nobody else can touch it.
		expect(() => markReceived(kari.id, a.id, [])).toThrow(/errors/);
		expect(listReceived(kari.id)).toEqual([]);

		// Back on the list, givers cleared.
		unreceive(mor.id, a.id);
		expect(listReceived(mor.id)).toEqual([]);
		expect(buildWishlistView(mor, mor, list).items.map((i) => i.title)).toContain('Sykkel');
		void giverCandidates;
	});
});

describe('old reservations', () => {
	it('are flagged for the family, including imported ones, never for the owner', () => {
		const { u: mor, fam, list } = makeUser('MorO');
		const { u: kari } = makeUser('KariO', fam);
		const { u: ola } = makeUser('OlaO', fam);
		const a = wish(list, 'Gammel');
		const b = wish(list, 'Ny');
		const c = wish(list, 'Importert');
		reserve(kari, a.id, {});
		reserve(kari, b.id, {});
		db.update(reservation).set({ createdAt: new Date(Date.now() - 400 * 86_400_000) }).where(eq(reservation.itemId, a.id)).run();
		addImportedReservation(c.id, { source: 'wishlistr', name: null, comment: null, reservedAt: new Date('2023-12-12T12:00:00Z') });

		const seen = buildWishlistView(ola, mor, list).reservations!;
		expect(seen[a.id].others[0].old).toBe(true);
		expect(seen[b.id].others[0].old).toBe(false);
		expect(seen[c.id].others[0]).toMatchObject({ old: true, unclaimed: true });
		expect(buildWishlistView(kari, mor, list).reservations![a.id].mine!.old).toBe(true);
		expect(buildWishlistView(mor, mor, list).reservations).toBeNull();
	});
});

describe('asking people you know to join a family', () => {
	it('suggests people from your other families, and they join only by accepting', () => {
		const { u: espen, fam: mors } = makeUser('Espen');
		const { u: bene } = makeUser('Benedikte', mors);
		const { u: stranger } = makeUser('Fremmed');
		const pappas = createFamily('Pappas side', espen.id).id;

		expect(suggestableFor(pappas, espen.id).map((s) => s.name)).toEqual(['Benedikte']);
		expect(suggestMembers(pappas, espen.id, [bene.id, stranger.id])).toBe(1);
		expect(suggestableFor(pappas, espen.id)).toMatchObject([{ name: 'Benedikte', pending: true }]);
		expect(familyRequestsFor(stranger.id)).toEqual([]);

		const isMember = () => !!db.select().from(familyMember).where(eq(familyMember.userId, bene.id)).all().find((m) => m.familyId === pappas);
		expect(isMember()).toBe(false);
		expect(familyRequestsFor(bene.id)).toMatchObject([{ familyName: 'Pappas side', invitedBy: 'Espen' }]);

		answerFamilyRequest(bene.id, pappas, true);
		expect(isMember()).toBe(true);
		expect(familyRequestsFor(bene.id)).toEqual([]);
		expect(suggestableFor(pappas, espen.id)).toEqual([]);
		// Only members can suggest.
		expect(suggestMembers(pappas, stranger.id, [espen.id])).toBe(0);
	});
});
