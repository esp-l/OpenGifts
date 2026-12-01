import { describe, expect, it } from 'vitest';
import { db } from './db';
import { user } from './db/schema';
import { newId } from './id';
import { createFamily } from './families';
import { claimInvite, createInvite, findUsableInvite } from './invites';

function makeUser(name: string) {
	return db.insert(user).values({ id: newId(), name, email: `${newId()}@example.com`, username: name.toLowerCase() + newId(4).toLowerCase() }).returning().get();
}

describe('invites', () => {
	it('a personal invite works once, with or without a Wishlistr list', () => {
		const kari = makeUser('Kari');
		const fam = createFamily('Nordmann', kari.id);
		for (const wishlistrUser of [null, 'pappa']) {
			const inv = createInvite(kari.id, { kind: 'join', familyId: fam.id, maxUses: 20, expiresInDays: null, forName: 'Ola', wishlistrUser });
			expect(inv.maxUses).toBe(1);
			expect(inv.familyId).toBe(fam.id);
			expect(claimInvite(inv.code)).toBe(true);
			expect(claimInvite(inv.code)).toBe(false);
			expect(findUsableInvite(inv.code)).toBeUndefined();
		}
	});

	it('a link invite can be shared up to its limit', () => {
		const kari = makeUser('Kari');
		const inv = createInvite(kari.id, { kind: 'new_family', familyId: null, maxUses: 2, expiresInDays: 7 });
		expect(claimInvite(inv.code)).toBe(true);
		expect(claimInvite(inv.code)).toBe(true);
		expect(claimInvite(inv.code)).toBe(false);
	});
});
