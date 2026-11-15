import { error, json, redirect } from '@sveltejs/kit';
import { exportAccount } from '#lib/server/accounts.ts';
import type { RequestHandler } from './$types';

/** "Download my data": everything stored about the signed-in user, as a JSON file. */
export const GET: RequestHandler = ({ locals }) => {
	if (!locals.user) redirect(303, '/login?next=/settings');
	const data = exportAccount(locals.user.id);
	if (!data) error(404);
	const day = new Date().toISOString().slice(0, 10);
	return json(data, {
		headers: {
			'content-disposition': `attachment; filename="opengifts-${locals.user.username ?? 'data'}-${day}.json"`,
			'cache-control': 'no-store'
		}
	});
};
