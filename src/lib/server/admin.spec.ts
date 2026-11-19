import { describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { db } from './db';
import { account, passwordReset, session, user } from './db/schema';
import { newId } from './id';
import { createItem } from './items';
import { addMember, createFamily } from './families';
import { claimImported, reserve } from './reservations';
import { buildWishlistView } from './views';
import { createDefaultWishlist } from './wishlists';
import { deleteAccount } from './accounts';
import {
	addPlaceholderReservation,
	createPasswordReset,
	findPasswordReset,
	listFamilies,
	listPeople,
	personDetail,
	purgeExpiredResets,
	signOutEverywhere,
	usePasswordReset
} from './admin';

function makeUser(name: string, familyId?: string) {
	const u = db.insert(user).values({ id: newId(), name, email: `${newId()}@example.com`, username: name.toLowerCase() + newId(4).toLowerCase() }).returning().get();
	const fam = familyId ?? createFamily(`Fam ${name}`, u.id).id;
	if (familyId) addMember(familyId, u.id);
	return { u, fam, list: createDefaultWishlist(u.id) };
}
const wish = (list: Parameters<typeof createItem>[0], title: string) =>
	createItem(list, { title, description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });

async function withPassword(userId: string, password: string) {
	db.insert(account)
		.values({ id: newId(), accountId: userId, providerId: 'credential', userId, password: await hashPassword(password), updatedAt: new Date() })
		.run();
}
function addSession(userId: string) {
	db.insert(session)
		.values({ id: newId(), token: newId(32), userId, expiresAt: new Date(Date.now() + 86_400_000), updatedAt: new Date() })
		.run();
}
const sessions = (userId: string) => db.select().from(session).where(eq(session.userId, userId)).all().length;
const storedHash = (userId: string) =>
	db.select({ p: account.password }).from(account).where(and(eq(account.userId, userId), eq(account.providerId, 'credential'))).get()?.p;

describe('placeholder reservations', () => {
	it('work like an imported reservation: hidden from the owner, claimable by the family', () => {
		const { u: owner, fam, list } = makeUser('Mor');
		const { u: kari } = makeUser('Kari', fam);
		const { u: ola } = makeUser('Ola', fam);
		const sykkel = wish(list, 'Sykkel');
		const ownerBefore = JSON.stringify(buildWishlistView(owner, owner, list));
		const anonBefore = JSON.stringify(buildWishlistView(null, owner, list));

		addPlaceholderReservation(sykkel.id, { source: 'WISHLISTR', name: '  Kari  ', comment: 'Kjøpt i fjor' });

		// The owner (and visitors) can't tell anything changed.
		expect(JSON.stringify(buildWishlistView(owner, owner, list))).toBe(ownerBefore);
		expect(JSON.stringify(buildWishlistView(null, owner, list))).toBe(anonBefore);

		const seen = buildWishlistView(ola, owner, list).reservations![sykkel.id];
		expect(seen.reservedQty).toBe(1);
		expect(seen.others[0]).toMatchObject({ unclaimed: true, people: null, imported: { source: 'wishlistr', name: 'Kari', comment: 'Kjøpt i fjor' } });
		expect(() => reserve(ola, sykkel.id, {})).toThrow(/errors.alreadyReserved/);

		claimImported(kari, seen.others[0].reservationId);
		expect(buildWishlistView(kari, owner, list).reservations![sykkel.id].mine).toMatchObject({ isReserver: true });
		expect(JSON.stringify(buildWishlistView(owner, owner, list))).toBe(ownerBefore);
	});

	it('keep a custom source, default to Wishlistr, and refuse wishes that cannot be reserved', () => {
		const { u: owner, fam, list } = makeUser('Far');
		const { u: kari } = makeUser('KariB', fam);
		const a = wish(list, 'Bok');
		const b = createItem(list, { title: 'Ideer', description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null, reservable: false });

		addPlaceholderReservation(a.id, { source: 'Finn.no' });
		addPlaceholderReservation(a.id, {});
		const others = buildWishlistView(kari, owner, list).reservations![a.id].others;
		expect(others.map((o) => o.imported?.source)).toEqual(['Finn.no', 'wishlistr']);
		expect(others.every((o) => o.imported?.name === null && o.imported?.comment === null)).toBe(true);

		expect(() => addPlaceholderReservation(b.id, {})).toThrow(/errors.notReservable/);
		expect(() => addPlaceholderReservation('nope', {})).toThrow(/errors.itemGone/);
	});
});

describe('admin overview', () => {
	it('shows everyone in every family, and nothing about reservations', () => {
		const { u: mor, fam: a, list } = makeUser('MorO');
		const { u: kari } = makeUser('KariO', a);
		const b = createFamily('Svigers', mor.id).id;
		const { u: per } = makeUser('PerO', b);
		const lamp = wish(list, 'Lampe');

		const people = listPeople();
		expect(people.find((p) => p.id === mor.id)?.families.map((f) => f.name).sort()).toEqual(['Fam MorO', 'Svigers']);
		expect(people.find((p) => p.id === per.id)).toMatchObject({ lists: 1, wishes: 0, families: [{ name: 'Svigers', role: 'member' }] });
		expect(people.find((p) => p.id === mor.id)?.wishes).toBe(1);

		const svigers = listFamilies().find((f) => f.id === b)!;
		expect(svigers.members.map((m) => [m.name, m.role, m.otherFamilies])).toEqual([
			['MorO', 'admin', 1],
			['PerO', 'member', 0]
		]);

		// Reserving changes nothing an admin can see.
		const before = JSON.stringify(personDetail(mor.id));
		reserve(kari, lamp.id, {});
		addPlaceholderReservation(lamp.id, {});
		expect(JSON.stringify(personDetail(mor.id))).toBe(before);
		expect(personDetail(mor.id)!.lists[0].items.map((i) => i.title)).toEqual(['Lampe']);
	});
});

describe('password links', () => {
	it('set a new password once, and sign the person out everywhere', async () => {
		const { u: ola } = makeUser('OlaP');
		const { u: admin } = makeUser('AdminP');
		await withPassword(ola.id, 'gammelt-passord');
		addSession(ola.id);
		addSession(ola.id);

		const { token } = createPasswordReset(ola.id, admin.id);
		expect(findPasswordReset(token)).toMatchObject({ userId: ola.id, name: 'OlaP' });
		// Only a hash is stored.
		expect(db.select().from(passwordReset).all().some((r) => r.tokenHash === token)).toBe(false);

		await expect(usePasswordReset(token, 'kort')).rejects.toThrow(/errors.passwordTooShort/);
		expect(findPasswordReset(token)).not.toBeNull(); // a failed try doesn't use it up

		const res = await usePasswordReset(token, 'nytt-passord-123');
		expect(res.username).toBe(ola.username);
		expect(await verifyPassword({ hash: storedHash(ola.id)!, password: 'nytt-passord-123' })).toBe(true);
		expect(sessions(ola.id)).toBe(0);
		expect(findPasswordReset(token)).toBeNull();
		await expect(usePasswordReset(token, 'enda-et-passord')).rejects.toThrow(/errors.resetLinkInvalid/);
	});

	it('replace earlier links, expire, and creates a login if there was none', async () => {
		const { u: per } = makeUser('PerP');
		const first = createPasswordReset(per.id, per.id).token;
		const second = createPasswordReset(per.id, per.id).token;
		expect(findPasswordReset(first)).toBeNull();
		expect(findPasswordReset(second)).not.toBeNull();

		const later = new Date(Date.now() + 8 * 86_400_000);
		expect(findPasswordReset(second, later)).toBeNull();
		await expect(usePasswordReset(second, 'nytt-passord-123', later)).rejects.toThrow(/errors.resetLinkInvalid/);

		await usePasswordReset(second, 'nytt-passord-123');
		expect(await verifyPassword({ hash: storedHash(per.id)!, password: 'nytt-passord-123' })).toBe(true);

		const third = createPasswordReset(per.id, per.id).token;
		expect(purgeExpiredResets(later)).toBeGreaterThanOrEqual(1);
		expect(findPasswordReset(third)).toBeNull();
	});

	it('go away with the account, and signing out everywhere ends every session', async () => {
		const { u: lise } = makeUser('LiseP');
		addSession(lise.id);
		addSession(lise.id);
		expect(signOutEverywhere(lise.id)).toBe(2);
		expect(sessions(lise.id)).toBe(0);

		const { token } = createPasswordReset(lise.id, lise.id);
		await deleteAccount(lise.id);
		expect(findPasswordReset(token)).toBeNull();
		expect(db.select().from(passwordReset).where(eq(passwordReset.userId, lise.id)).all()).toEqual([]);
	});
});
