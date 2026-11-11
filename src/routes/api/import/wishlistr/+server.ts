import { error, json } from '@sveltejs/kit';
import { errMsg } from '#lib/server/i18n.ts';
import { WishlistrError, importWishlistr, previewWishlistr } from '#lib/server/import/run.ts';
import { getWishlistById } from '#lib/server/wishlists.ts';
import { findUserByIdForPath } from '#lib/server/views.ts';
import type { RequestHandler } from './$types';

/** { mode: 'preview', input } or { mode: 'import', input, indices, listId, fetchPrices, useAvatar } */
export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) error(401);
	const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
	const input = String(body.input ?? '').slice(0, 300);
	try {
		if (body.mode === 'preview') return json(await previewWishlistr(locals.user.id, input));
		if (body.mode === 'import') {
			const result = await importWishlistr(locals.user.id, {
				input,
				indices: Array.isArray(body.indices) ? body.indices.filter((n): n is number => Number.isInteger(n)).slice(0, 500) : [],
				listId: String(body.listId ?? ''),
				fetchPrices: body.fetchPrices === true,
				useAvatar: body.useAvatar === true
			});
			const list = getWishlistById(result.listId)!;
			return json({ ...result, href: findUserByIdForPath(list.ownerId, list.slug) });
		}
		error(400, 'Unknown mode');
	} catch (e) {
		if (e instanceof WishlistrError) return json({ error: errMsg(e) }, { status: 422 });
		throw e;
	}
};
