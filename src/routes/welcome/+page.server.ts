import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { LAYOUTS, wishlist, type Layout } from '#lib/server/db/schema.ts';
import { ensureTiers, getDefaultWishlist } from '#lib/server/wishlists.ts';
import { userPath } from '#lib/username.ts';
import { importTargets } from '#lib/server/import/run.ts';
import { getImportNotice } from '#lib/server/import/invited.ts';
import { getSiteSettings } from '#lib/server/site.ts';
import { translator } from '#lib/i18n/index.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	const list = getDefaultWishlist(locals.user.id);
	return {
		layout: list?.layout ?? 'grid',
		name: locals.user.name.split(' ')[0],
		importLists: importTargets(locals.user.id),
		hasAvatar: !!locals.user.image,
		site: getSiteSettings(),
		imported: getImportNotice(locals.user.id),
		listHref: userPath(locals.user.username ?? locals.user.id)
	};
};

export const actions: Actions = {
	default: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const layout = String((await request.formData()).get('layout'));
		if (!(LAYOUTS as readonly string[]).includes(layout)) return fail(400, { message: translator(locals.lang)('errors.chooseLayout') });
		const list = getDefaultWishlist(locals.user.id);
		if (list) {
			if (layout === 'tiers') ensureTiers(list.id, locals.lang);
			db.update(wishlist).set({ layout: layout as Layout }).where(eq(wishlist.id, list.id)).run();
		}
		// Straight on to adding the first wish.
		redirect(303, `${userPath(locals.user.username ?? locals.user.id)}?add=1`);
	}
};
