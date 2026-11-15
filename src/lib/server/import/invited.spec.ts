import { describe, expect, it, vi } from 'vitest';
import type { WishlistrList } from './wishlistr';

// The invitee's Wishlistr list, as read from the site: one of the two wishes is reserved.
const LIST: WishlistrList = {
	username: 'pappa',
	name: 'Pappa',
	avatarUrl: null,
	listTitle: 'Ønskeliste',
	expectedCount: 2,
	items: [
		{ title: 'Tannbørste', description: 'Den nye', imageUrl: null, url: null, reservation: { name: 'Elise', comment: 'Reserverer for mor', reservedAt: new Date('2026-10-19T12:00:00Z') } },
		{ title: 'Skotørker', description: null, imageUrl: null, url: null, reservation: null }
	]
};

vi.mock('./wishlistr', async (orig) => ({
	...(await orig<typeof import('./wishlistr')>()),
	fetchWishlistr: vi.fn(async () => structuredClone(LIST))
}));

const { db } = await import('../db');
const { reservation, user } = await import('../db/schema');
const { eq } = await import('drizzle-orm');
const { newId } = await import('../id');
const { addMember, createFamily } = await import('../families');
const { createDefaultWishlist } = await import('../wishlists');
const { buildWishlistView } = await import('../views');
const { getImportNotice, importForNewMember } = await import('./invited');

function makeUser(name: string) {
	const u = db.insert(user).values({ id: newId(), name, email: `${newId()}@example.com`, username: name.toLowerCase() + newId(4).toLowerCase() }).returning().get();
	return { u, list: createDefaultWishlist(u.id) };
}

describe('wishlist imported for someone through their invite', () => {
	it('fills their list and keeps reservations hidden from them, visible to the family', async () => {
		const { u: espen } = makeUser('Espen');
		const { u: pappa, list } = makeUser('Pappa');
		const { u: elise } = makeUser('Elise');
		const fam = createFamily('Familien', espen.id).id;
		addMember(fam, pappa.id);
		addMember(fam, elise.id);

		const notice = await importForNewMember(pappa.id, { createdById: espen.id, wishlistrUser: 'pappa' });

		// What Pappa is told: who did it and how many wishes. Nothing about reservations.
		expect(notice).toEqual({ by: 'Espen', source: 'wishlistr', username: 'pappa', listId: list.id, imported: 2, expected: 2, failed: false });
		expect(getImportNotice(pappa.id)).toEqual(notice);

		const own = buildWishlistView(pappa, pappa, list);
		expect(own.items.map((i) => i.title)).toEqual(['Tannbørste', 'Skotørker']);
		expect(own.reservations).toBeNull();
		expect(JSON.stringify({ own, notice })).not.toMatch(/Elise|Reserverer|unclaimed|importedFrom|reservedQty/);

		// The family sees the imported reservation and can claim it.
		const fromFamily = buildWishlistView(elise, pappa, list).reservations!;
		const toothbrush = own.items[0].id;
		expect(fromFamily[toothbrush].others[0]).toMatchObject({ unclaimed: true, imported: { name: 'Elise', comment: 'Reserverer for mor' } });
		expect(fromFamily[own.items[1].id]).toBeUndefined();

		// Pappa's page is exactly what it would be with no reservations at all.
		db.delete(reservation).where(eq(reservation.itemId, toothbrush)).run();
		expect(JSON.stringify(buildWishlistView(pappa, pappa, list))).toBe(JSON.stringify(own));
	});

	it('does not block signing up when Wishlistr cannot be read', async () => {
		const { fetchWishlistr } = await import('./wishlistr');
		vi.mocked(fetchWishlistr).mockRejectedValueOnce(new Error('down'));
		const { u: espen } = makeUser('Espen2');
		const { u: mor } = makeUser('Mor');
		const notice = await importForNewMember(mor.id, { createdById: espen.id, wishlistrUser: 'mor' });
		expect(notice).toMatchObject({ failed: true, imported: 0, username: 'mor' });
	});
});
