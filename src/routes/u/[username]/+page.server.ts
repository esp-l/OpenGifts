import { error, redirect } from '@sveltejs/kit';
import { msg } from '#lib/server/i18n.ts';
import { userPath } from '#lib/username.ts';
import { findUserByUsername, getDefaultWishlist } from '#lib/server/wishlists.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params, url }) => {
	const owner = findUserByUsername(params.username);
	if (!owner) error(404, msg('errors.personNotFound'));
	const list = getDefaultWishlist(owner.id);
	if (!list) error(404, msg('errors.noListsYet'));
	redirect(307, `${userPath(owner.username ?? owner.id, list.slug)}${url.search}`);
};
