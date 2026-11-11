import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { eq } from 'drizzle-orm';
import { db } from './db';
import { themePack, user, wishlist } from './db/schema';
import { addMember, createFamily } from './families';
import { newId } from './id';
import { PackError, canUsePack, deletePack, getPack, savePack, usablePacks } from './themepacks';
import { createDefaultWishlist } from './wishlists';
import { DEFAULT_PACK } from '#lib/themepack.ts';

function person(name: string) {
	return db.insert(user).values({ id: newId(), name, email: `${newId()}@example.com`, username: name.toLowerCase() + newId(4).toLowerCase() }).returning().get();
}

const file = (buf: Buffer | string, type: string, name = 'x') => new File([typeof buf === 'string' ? buf : new Uint8Array(buf)], name, { type });

describe('theme packs on the server', () => {
	const a = person('PackA');
	const b = person('PackB');
	const outsider = person('PackOut');
	const fam = createFamily('Packs', a.id);
	addMember(fam.id, b.id);
	createFamily('Other', outsider.id);

	it('saves valid packs and refuses invalid ones', async () => {
		const p = await savePack(a.id, { name: 'Havblå', description: 'Kjølig', config: DEFAULT_PACK });
		expect(getPack(p.id)?.config).toEqual(DEFAULT_PACK);
		await expect(savePack(a.id, { name: 'X', description: null, config: { ...DEFAULT_PACK, accent: { light: 'red;}', dark: '#fff' } } })).rejects.toThrow(PackError);
		await expect(savePack(a.id, { name: '', description: null, config: DEFAULT_PACK })).rejects.toThrow(/errors.packNeedsName/);
	});

	it('is usable within the family only', async () => {
		const p = await savePack(a.id, { name: 'Familie', description: null, config: DEFAULT_PACK });
		expect(canUsePack(b.id, p.id)).toBe(true);
		expect(canUsePack(outsider.id, p.id)).toBe(false);
		expect(usablePacks(outsider.id).some((x) => x.id === p.id)).toBe(false);
		// Others can't edit or delete it.
		await expect(savePack(b.id, { id: p.id, name: 'Kapret', description: null, config: DEFAULT_PACK })).rejects.toThrow(/errors.packNotFound/);
		await expect(deletePack(b.id, p.id)).rejects.toThrow(/errors.packNotFound/);
	});

	it('never renders a tampered database row', async () => {
		const p = await savePack(a.id, { name: 'Tukla', description: null, config: DEFAULT_PACK });
		db.update(themePack)
			.set({ config: JSON.stringify({ ...DEFAULT_PACK, accent: { light: '#000;} body{display:none}', dark: '#fff' } }), backgroundPath: '/uploads/../../.env' })
			.where(eq(themePack.id, p.id))
			.run();
		expect(getPack(p.id)).toBeNull();
		db.update(themePack).set({ config: JSON.stringify(DEFAULT_PACK) }).where(eq(themePack.id, p.id)).run();
		expect(getPack(p.id)?.background).toBeNull();
	});

	it('accepts real pictures and rejects SVG or disguised files', async () => {
		const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#336699' } }).png().toBuffer();
		const ok = await savePack(a.id, { name: 'Bilde', description: null, config: DEFAULT_PACK, background: file(png, 'image/png') });
		expect(ok.backgroundPath).toMatch(/^\/uploads\/[\w-]+\.webp$/);
		const svg = '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>';
		await expect(savePack(a.id, { name: 'Svg', description: null, config: DEFAULT_PACK, background: file(svg, 'image/png') })).rejects.toThrow(/errors.notRaster/);
		await expect(savePack(a.id, { name: 'Tekst', description: null, config: DEFAULT_PACK, background: file('<html>', 'image/jpeg') })).rejects.toThrow(/errors.notRaster/);
	});

	it('deleting a pack sends lists back to their own theme', async () => {
		const p = await savePack(a.id, { name: 'Midlertidig', description: null, config: DEFAULT_PACK });
		const list = createDefaultWishlist(a.id);
		db.update(wishlist).set({ themePackId: p.id }).where(eq(wishlist.id, list.id)).run();
		await deletePack(a.id, p.id);
		expect(db.select().from(wishlist).where(eq(wishlist.id, list.id)).get()?.themePackId).toBeNull();
	});
});
