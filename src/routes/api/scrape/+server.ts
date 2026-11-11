import { error, json } from '@sveltejs/kit';
import { errMsg, msg } from '#lib/server/i18n.ts';
import { FetchError, scrapeProduct } from '#lib/server/scrape/index.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) error(401);
	const { url } = (await request.json()) as { url?: string };
	if (!url) error(400, 'Missing url');
	const normalised = /^[a-z]+:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
	try {
		return json(await scrapeProduct(normalised));
	} catch (e) {
		const message = e instanceof FetchError ? errMsg(e) : msg('errors.couldNotRead');
		if (!(e instanceof FetchError)) console.error('scrape failed', normalised, e);
		return json({ error: message }, { status: 422 });
	}
};
