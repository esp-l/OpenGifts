import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from './db';
import { family, familyMember, reservation, user, wishlist } from './db/schema';
import { newId } from './id';
import { createItem } from './items';
import { addMember, createFamily } from './families';
import { addCoOwner } from './owners';
import { addImportedReservation, addPartner, listMyGifts, reserve, scrubImportedNames } from './reservations';
import { buildWishlistView } from './views';
import { createDefaultWishlist, createWishlist } from './wishlists';
import { deleteAccount, exportAccount, purgeInactiveAccounts, touchActivity } from './accounts';
import { maybeRunNightly } from './nightly';

function makeUser(name: string, familyId?: string) {
	const u = db.insert(user).values({ id: newId(), name, email: `${newId()}@example.com`, username: name.toLowerCase() + newId(4).toLowerCase() }).returning().get();
	const fam = familyId ?? createFamily(`Fam ${name}`, u.id).id;
	if (familyId) addMember(familyId, u.id);
	return { u, fam, list: createDefaultWishlist(u.id) };
}
const wish = (list: { id: string } & Parameters<typeof createItem>[0], title: string) =>
	createItem(list, { title, description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });
const exists = (id: string) => !!db.select({ id: user.id }).from(user).where(eq(user.id, id)).get();

describe('deleting an account', () => {
	it('removes their things but hands shared lists, shared gifts and families over', async () => {
		const { u: kari, fam, list: kariList } = makeUser('Kari');
		const { u: ola } = makeUser('Ola', fam);
		const { u: mor, list: morList } = makeUser('Mor', fam);
		const { u: per } = makeUser('Per', fam);

		// Kari's own list, a wedding list shared with Ola, and gifts for Mor.
		wish(kariList, 'Kari sitt ønske');
		const wedding = createWishlist(kari.id, { title: 'Bryllup' });
		addCoOwner(wedding, kari.id, ola.id);
		wish(wedding, 'Servise');
		const sykkel = wish(morList, 'Sykkel');
		const bok = wish(morList, 'Bok');
		reserve(kari, sykkel.id, {});
		addPartner(kari, listMyGifts(kari)[0].reservation.id, per.id);
		reserve(kari, bok.id, {});

		await deleteAccount(kari.id);

		expect(exists(kari.id)).toBe(false);
		expect(db.select().from(wishlist).where(eq(wishlist.id, kariList.id)).get()).toBeUndefined();
		// The wedding list is now Ola's, with its wish.
		const moved = db.select().from(wishlist).where(eq(wishlist.id, wedding.id)).get()!;
		expect(moved).toMatchObject({ ownerId: ola.id, isDefault: false });
		expect(buildWishlistView(ola, ola, moved).items.map((i) => i.title)).toEqual(['Servise']);
		// Per keeps the bike they were going in on; the book is free again.
		const fromMor = buildWishlistView(per, mor, morList).reservations!;
		expect(fromMor[sykkel.id].mine?.isReserver).toBe(true);
		expect(fromMor[bok.id]).toBeUndefined();
		// The family got a new admin.
		expect(db.select().from(familyMember).where(eq(familyMember.familyId, fam)).all().some((m) => m.role === 'admin')).toBe(true);
		expect(db.select().from(family).where(eq(family.id, fam)).get()).toBeTruthy();
	});

	it("won't delete the site's only admin while others are left", async () => {
		const { u: admin } = makeUser('Admin');
		db.update(user).set({ isAdmin: true }).where(eq(user.id, admin.id)).run();
		const others = db.select({ id: user.id }).from(user).where(eq(user.isAdmin, true)).all().filter((u) => u.id !== admin.id);
		for (const o of others) db.update(user).set({ isAdmin: false }).where(eq(user.id, o.id)).run();
		await expect(deleteAccount(admin.id)).rejects.toThrow(/errors.lastAdmin/);
		expect(exists(admin.id)).toBe(true);
		db.update(user).set({ isAdmin: false }).where(eq(user.id, admin.id)).run();
	});
});

describe('exporting an account', () => {
	it('includes their own data but never reservations on their lists', () => {
		const { u: mor, fam, list } = makeUser('MorX');
		const { u: kari } = makeUser('KariX', fam);
		const a = wish(list, 'Strikkepinner');
		reserve(kari, a.id, { note: null });
		addImportedReservation(wish(list, 'Bok').id, { source: 'wishlistr', name: 'Elise', comment: 'Til mor', reservedAt: null });

		const out = exportAccount(mor.id)!;
		expect(out.profile).toMatchObject({ name: 'MorX', email: mor.email });
		expect(out.wishlists[0].wishes.map((w) => w.title)).toEqual(['Strikkepinner', 'Bok']);
		expect(out.yourReservations).toEqual([]);
		expect(JSON.stringify(out)).not.toMatch(/KariX|Elise|Til mor/);

		expect(exportAccount(kari.id)!.yourReservations).toMatchObject([{ wish: 'Strikkepinner', for: 'MorX' }]);
	});
});

describe('retention', () => {
	it('deletes accounts unused for five years', async () => {
		const now = new Date('2032-06-01T12:00:00Z');
		const { u: old } = makeUser('Gammel');
		const { u: recent } = makeUser('Fersk');
		db.update(user).set({ lastActiveAt: new Date('2027-05-01T00:00:00Z') }).where(eq(user.id, old.id)).run();
		touchActivity(recent.id, new Date('2031-01-01T00:00:00Z'));
		await purgeInactiveAccounts(now);
		expect(exists(old.id)).toBe(false);
		expect(exists(recent.id)).toBe(true);
	});

	it('clears names and comments on old unclaimed imports, keeping the reservation', () => {
		const { list } = makeUser('Importert');
		const a = wish(list, 'A');
		addImportedReservation(a.id, { source: 'wishlistr', name: 'Stein', comment: 'Luksusyachten', reservedAt: null });
		const r = () => db.select().from(reservation).where(eq(reservation.itemId, a.id)).get()!;
		scrubImportedNames(new Date(Date.now() - 60_000));
		expect(r().importedName).toBe('Stein');
		scrubImportedNames(new Date(Date.now() + 60_000));
		expect(r()).toMatchObject({ importedName: null, importedComment: null, importedFrom: 'wishlistr' });
	});

	it('runs the night jobs once a night, between 03:00 and 06:00', async () => {
		const none = async () => ({ priceMin: null, priceMax: null, currency: null });
		expect(await maybeRunNightly(new Date(2026, 10, 16, 2, 59), none)).toBeNull();
		expect(await maybeRunNightly(new Date(2026, 10, 15, 14, 0), none)).toBeNull();
		expect(await maybeRunNightly(new Date(2026, 10, 16, 3, 0), none)).not.toBeNull();
		expect(await maybeRunNightly(new Date(2026, 10, 16, 5, 45), none)).toBeNull();
		expect(await maybeRunNightly(new Date(2026, 10, 17, 3, 15), none)).not.toBeNull();
	});
});
