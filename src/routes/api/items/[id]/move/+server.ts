import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { item } from '#lib/server/db/schema.ts';
import { getOwnedItem, moveItem } from '#lib/server/items.ts';
import { getWishlistById } from '#lib/server/wishlists.ts';
import { isListOwner } from '#lib/server/owners.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, locals, request }) => {
	if (!locals.user) error(401);
	const row = db.select({ wishlistId: item.wishlistId }).from(item).where(eq(item.id, params.id)).get();
	const list = row && getWishlistById(row.wishlistId);
	if (!list || !isListOwner(locals.user.id, list)) error(404);
	const existing = getOwnedItem(params.id, list);
	if (!existing) error(404);

	const body = (await request.json()) as { prevId?: string | null; nextId?: string | null; tierId?: string | null };
	moveItem(list, existing, {
		prevId: body.prevId ?? null,
		nextId: body.nextId ?? null,
		...('tierId' in body ? { tierId: body.tierId ?? null } : {})
	});
	return json({ ok: true });
};
