import { error } from '@sveltejs/kit';
import { markUpdatesSeen } from '#lib/server/updates.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ locals }) => {
	if (!locals.user) error(401);
	markUpdatesSeen(locals.user.id);
	return new Response(null, { status: 204 });
};
