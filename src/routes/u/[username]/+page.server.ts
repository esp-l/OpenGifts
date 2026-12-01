import { error, redirect } from '@sveltejs/kit';
import { msg } from '#lib/server/i18n.ts';
import { userPath } from '#lib/username.ts';
import { findUserByUsername, getDefaultWishlist, listWishlists } from '#lib/server/wishlists.ts';
import { canViewList } from '#lib/server/views.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url, locals }) => {
	const owner = findUserByUsername(params.username);
	if (!owner) error(404, msg('errors.personNotFound'));
	// Their main list, or the first one this viewer may see (a list can be shown to only some families).
	const list = listWishlists(owner.id).find((l) => canViewList(locals.user, l)) ?? getDefaultWishlist(owner.id);
	if (!list) error(404, msg('errors.noListsYet'));
	redirect(307, `${userPath(owner.username ?? owner.id, list.slug)}${url.search}`);
};
