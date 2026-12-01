/**
 * Who sees a list: the families it's shown to (all of the owner's, or some), plus people who
 * opened its share link. Nobody else, and never the owner's reservations.
 *
 *   Familie:  Mor, Kari
 *   Venner:   Mor, Per
 *   Ola:      in no family with Mor
 */
import { describe, expect, it } from 'vitest';
import { db } from './db';
import { user } from './db/schema';
import { newId } from './id';
import { createItem } from './items';
import { addMember, createFamily } from './families';
import { familyOccasions } from './occasions';
import { OwnerError, inListAudience, setListAudience } from './owners';
import { reserve } from './reservations';
import { canReserveOn, disableShare, enableShare, grantFromCode, hasShareAccess, renewShare, sharedWithMe } from './share';
import { getUpdates } from './updates';
import { buildWishlistView, canViewList } from './views';
import { createDefaultWishlist, createWishlist } from './wishlists';

function person(name: string) {
	const u = db
		.insert(user)
		.values({ id: newId(), name, email: `${newId()}@example.com`, username: name.toLowerCase() + newId(4).toLowerCase() })
		.returning()
		.get();
	return { u, list: createDefaultWishlist(u.id) };
}
const wish = (list: Parameters<typeof createItem>[0], title: string) =>
	createItem(list, { title, description: null, url: null, priceMin: null, priceMax: null, currency: 'NOK', quantity: 1, tierId: null });

function setup() {
	const mor = person('Mor');
	const kari = person('Kari');
	const per = person('Per');
	const ola = person('Ola');
	const familie = createFamily('Familie', mor.u.id).id;
	addMember(familie, kari.u.id);
	const venner = createFamily('Venner', mor.u.id).id;
	addMember(venner, per.u.id);
	return { mor, kari, per, ola, familie, venner };
}

describe('share links', () => {
	it('let someone outside the families see and reserve, until the link is turned off', () => {
		const { mor, kari, ola } = setup();
		const sokk = wish(mor.list, 'Sokker');
		expect(canViewList(ola.u, mor.list)).toBe(false);
		expect(() => reserve(ola.u, sokk.id, {})).toThrow(/errors.notFamily/);

		const code = enableShare(mor.list.id);
		expect(enableShare(mor.list.id)).toBe(code); // turning it on again keeps the link
		expect(canViewList(ola.u, mor.list)).toBe(false); // the link must be opened first
		expect(grantFromCode(ola.u.id, code)?.list.id).toBe(mor.list.id);
		expect(canViewList(ola.u, mor.list)).toBe(true);
		expect(sharedWithMe(ola.u.id).map((l) => l.id)).toEqual([mor.list.id]);

		// Ola reserves; the family sees "someone", Ola sees the family's reservations the same way.
		reserve(ola.u, sokk.id, {});
		const lue = wish(mor.list, 'Lue');
		reserve(kari.u, lue.id, {});
		expect(buildWishlistView(kari.u, mor.u, mor.list).reservations![sokk.id].others[0].people).toBeNull();
		expect(buildWishlistView(ola.u, mor.u, mor.list).reservations![lue.id].others[0].people).toBeNull();
		// The owner still sees nothing.
		expect(buildWishlistView(mor.u, mor.u, mor.list).reservations).toBeNull();

		disableShare(mor.list.id);
		expect(canViewList(ola.u, mor.list)).toBe(false);
		expect(grantFromCode(ola.u.id, code)).toBeNull();
		expect(sharedWithMe(ola.u.id)).toEqual([]);
	});

	it('stop working for everyone when a new link is made', () => {
		const { mor, ola } = setup();
		const old = enableShare(mor.list.id);
		grantFromCode(ola.u.id, old);
		const fresh = renewShare(mor.list.id);
		expect(fresh).not.toBe(old);
		expect(hasShareAccess(ola.u.id, mor.list)).toBe(false);
		expect(grantFromCode(ola.u.id, old)).toBeNull();
		grantFromCode(ola.u.id, fresh);
		expect(hasShareAccess(ola.u.id, mor.list)).toBe(true);
	});

	it("don't give the owner reservations or record access for family", () => {
		const { mor, kari } = setup();
		const code = enableShare(mor.list.id);
		grantFromCode(mor.u.id, code);
		grantFromCode(kari.u.id, code);
		expect(canReserveOn(mor.u.id, mor.list)).toBe(false);
		expect(hasShareAccess(kari.u.id, mor.list)).toBe(false); // already sees it as family
		expect(canViewList(kari.u, mor.list)).toBe(true);
	});
});

describe('lists shown to only some families', () => {
	it('are hidden everywhere from the other families', () => {
		const { mor, kari, per, venner } = setup();
		const list = createWishlist(mor.u.id, { title: 'Vennegaver', eventDate: '2027-03-01' });
		const bok = wish(list, 'Bok');
		setListAudience(list, 'some', [venner]);

		expect(canViewList(per.u, list)).toBe(true);
		expect(canViewList(kari.u, list)).toBe(false);
		expect(() => reserve(kari.u, bok.id, {})).toThrow(/errors.notFamily/);
		// Nor through the side doors: profile tabs, the bell and list dates.
		expect(buildWishlistView(kari.u, mor.u, mor.list).wishlists.map((w) => w.title)).not.toContain('Vennegaver');
		expect(getUpdates(kari.u.id).updates.some((u) => u.kind === 'items' && u.listSlug === list.slug)).toBe(false);
		expect(familyOccasions(kari.u.id, 'en', new Date('2027-02-01')).flatMap((g) => g.items.map((o) => o.title))).not.toContain('Vennegaver');
		expect(familyOccasions(per.u.id, 'en', new Date('2027-02-01')).flatMap((g) => g.items.map((o) => o.title))).toContain('Vennegaver');

		reserve(per.u, bok.id, {});
		setListAudience(list, 'all');
		expect(canViewList(kari.u, list)).toBe(true);
	});

	it("don't widen back to all families when the chosen one is gone", () => {
		const { mor, kari, per, venner } = setup();
		const list = createWishlist(mor.u.id, { title: 'Hemmelig' });
		setListAudience(list, 'some', [venner]);
		db.$client.prepare('delete from family where id = ?').run(venner);
		expect(inListAudience(per.u.id, list)).toBe(false);
		expect(inListAudience(kari.u.id, list)).toBe(false);
		expect(canViewList(mor.u, list)).toBe(true);
	});

	it('need at least one of the owners’ own families', () => {
		const { mor, ola } = setup();
		const olasFamily = createFamily('Olas', ola.u.id).id;
		const list = createWishlist(mor.u.id, { title: 'X' });
		expect(() => setListAudience(list, 'some', [])).toThrow(OwnerError);
		expect(() => setListAudience(list, 'some', [olasFamily])).toThrow(OwnerError);
	});
});
