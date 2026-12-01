import { error, redirect } from '@sveltejs/kit';
import { msg } from '#lib/server/i18n.ts';
import { grantFromCode } from '#lib/server/share.ts';
import { userPath } from '#lib/username.ts';
import type { PageServerLoad } from './$types';

/** Opening a share link: remember the access, then show the list. Signed-out visitors are sent to log in first (hooks). */
export const load: PageServerLoad = ({ params, locals }) => {
	if (!locals.user) redirect(303, `/login?next=${encodeURIComponent(`/s/${params.code}`)}`);
	const found = grantFromCode(locals.user.id, params.code);
	if (!found) error(404, msg('errors.shareLinkOff'));
	redirect(303, userPath(found.owner.username ?? found.owner.id, found.list.slug));
};
