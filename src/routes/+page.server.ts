import { redirect } from '@sveltejs/kit';
import { userPath } from '#lib/username.ts';
import { userCount } from '#lib/server/invites.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (locals.user) redirect(303, userPath(locals.user.username ?? locals.user.id));
	return { firstRun: userCount() === 0 };
};
