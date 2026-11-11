import { and, asc, count, eq, inArray } from 'drizzle-orm';
import { AppError } from '#lib/i18n/index.ts';
import sharp from 'sharp';
import { db } from './db';
import { themePack, user, wishlist, type ThemePack } from './db/schema';
import { peerIds } from './families';
import { deleteImage, saveImage } from './images';
import { LIMITS, packVars, parsePackConfig, safeBackgroundPath, type PackConfig } from '#lib/themepack.ts';

export class PackError extends AppError {}

const RASTER_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'avif', 'heif', 'tiff']);
const MAX_BACKGROUND_BYTES = 8 * 1024 * 1024;

/** A pack ready for the browser: config re-validated, only safe values exposed. */
export function packView(p: ThemePack, ownerName?: string) {
	const parsed = parsePackConfig(safeJson(p.config));
	if (!parsed.ok) return null; // a tampered or outdated row is ignored rather than rendered
	return {
		id: p.id,
		name: p.name,
		description: p.description,
		ownerId: p.ownerId,
		ownerName: ownerName ?? null,
		config: parsed.value,
		vars: packVars(parsed.value),
		background: safeBackgroundPath(p.backgroundPath)
	};
}
export type PackView = NonNullable<ReturnType<typeof packView>>;

function safeJson(s: string): unknown {
	try {
		return JSON.parse(s);
	} catch {
		return null;
	}
}

/** Packs the user can use: their own and everyone's in their families. */
export function usablePacks(userId: string): PackView[] {
	const ids = [...peerIds(userId)];
	return db
		.select({ p: themePack, ownerName: user.name })
		.from(themePack)
		.innerJoin(user, eq(user.id, themePack.ownerId))
		.where(inArray(themePack.ownerId, ids))
		.orderBy(asc(user.name), asc(themePack.name))
		.all()
		.map((r) => packView(r.p, r.ownerName))
		.filter((p): p is PackView => !!p);
}

export function getPack(id: string | null | undefined): PackView | null {
	if (!id) return null;
	const row = db.select().from(themePack).where(eq(themePack.id, id)).get();
	return row ? packView(row) : null;
}

export function canUsePack(userId: string, packId: string): boolean {
	const row = db.select({ ownerId: themePack.ownerId }).from(themePack).where(eq(themePack.id, packId)).get();
	return !!row && peerIds(userId).has(row.ownerId);
}

function ownPack(userId: string, id: string) {
	const row = db.select().from(themePack).where(and(eq(themePack.id, id), eq(themePack.ownerId, userId))).get();
	if (!row) throw new PackError('errors.packNotFound');
	return row;
}

/** Re-encodes an uploaded picture to WebP. Only real raster images are accepted (no SVG). */
async function saveBackground(file: File): Promise<string> {
	if (file.size > MAX_BACKGROUND_BYTES) throw new PackError('errors.imageTooLarge', { mb: 8 });
	const buf = Buffer.from(await file.arrayBuffer());
	const meta = await sharp(buf, { failOn: 'error' })
		.metadata()
		.catch(() => null);
	if (!meta?.format || !RASTER_FORMATS.has(meta.format)) throw new PackError('errors.notRaster');
	return saveImage(buf, 1600);
}

function cleanText(v: unknown, max: number) {
	const s = typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : '';
	return s ? s.slice(0, max) : null;
}

export async function savePack(
	userId: string,
	input: { id?: string | null; name: unknown; description: unknown; config: unknown; background?: File | null; removeBackground?: boolean }
) {
	const name = cleanText(input.name, LIMITS.name);
	if (!name) throw new PackError('errors.packNeedsName');
	const parsed = parsePackConfig(input.config);
	if (!parsed.ok) throw new PackError(parsed.errors[0].key, parsed.errors[0].params);

	const existing = input.id ? ownPack(userId, input.id) : null;
	if (!existing) {
		const n = db.select({ n: count() }).from(themePack).where(eq(themePack.ownerId, userId)).get()?.n ?? 0;
		if (n >= LIMITS.packsPerUser) throw new PackError('errors.packLimit', { n: LIMITS.packsPerUser });
	}

	let backgroundPath = existing?.backgroundPath ?? null;
	if (input.background && input.background.size > 0) backgroundPath = await saveBackground(input.background);
	else if (input.removeBackground) backgroundPath = null;

	const values = {
		name,
		description: cleanText(input.description, LIMITS.description),
		config: JSON.stringify(parsed.value satisfies PackConfig),
		backgroundPath,
		updatedAt: new Date()
	};
	const row = existing
		? db.update(themePack).set(values).where(eq(themePack.id, existing.id)).returning().get()
		: db.insert(themePack).values({ ...values, ownerId: userId }).returning().get();
	if (existing?.backgroundPath && existing.backgroundPath !== backgroundPath) await deleteImage(existing.backgroundPath);
	return row;
}

export async function deletePack(userId: string, id: string) {
	const row = ownPack(userId, id);
	db.transaction(() => {
		// Lists using it fall back to their built-in theme.
		db.update(wishlist).set({ themePackId: null }).where(eq(wishlist.themePackId, row.id)).run();
		db.delete(themePack).where(eq(themePack.id, row.id)).run();
	});
	await deleteImage(row.backgroundPath);
}

export function myPack(userId: string, id: string) {
	return ownPack(userId, id);
}
