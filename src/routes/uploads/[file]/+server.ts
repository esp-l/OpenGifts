import { error } from '@sveltejs/kit';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { UPLOAD_DIR } from '#lib/server/images.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, setHeaders }) => {
	if (!/^[\w-]+\.webp$/.test(params.file)) error(404);
	const body = await readFile(join(UPLOAD_DIR, params.file)).catch(() => null);
	if (!body) error(404);
	// File names are random and never reused, so they can be cached forever.
	setHeaders({ 'content-type': 'image/webp', 'cache-control': 'public, max-age=31536000, immutable' });
	return new Response(body);
};
