import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { wishlist } from '#lib/server/db/schema.ts';
import { msg } from '#lib/server/i18n.ts';
import { isListOwner } from '#lib/server/owners.ts';
import { disableShare, enableShare, renewShare } from '#lib/server/share.ts';
import type { RequestHandler } from './$types';

/** Turns a list's share link on or off, or replaces it. Returns the current code (null = off). */
export const POST: RequestHandler = async ({ params, request, locals }) => {
	if (!locals.user) error(401, msg('errors.signInFirst'));
	const list = db.select().from(wishlist).where(eq(wishlist.id, params.id)).get();
	if (!list || !isListOwner(locals.user.id, list)) error(403, msg('errors.shareNotYours'));
	const { action } = (await request.json().catch(() => ({}))) as { action?: unknown };
	if (action === 'on') return json({ code: enableShare(list.id) });
	if (action === 'renew') return json({ code: renewShare(list.id) });
	if (action === 'off') {
		disableShare(list.id);
		return json({ code: null });
	}
	error(400, 'Unknown action');
};
