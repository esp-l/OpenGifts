import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import { isLang } from '#lib/i18n/index.ts';
import type { RequestHandler } from './$types';

/** Saves the chosen language on this device (cookie) and, when signed in, on the user. */
export const POST: RequestHandler = async ({ request, cookies, locals }) => {
	const { lang } = (await request.json().catch(() => ({}))) as { lang?: unknown };
	if (!isLang(lang)) error(400, 'Unknown language');
	cookies.set('lang', lang, { path: '/', maxAge: 60 * 60 * 24 * 400, httpOnly: false, sameSite: 'lax', secure: false });
	if (locals.user) db.update(user).set({ language: lang }).where(eq(user.id, locals.user.id)).run();
	return new Response(null, { status: 204 });
};
