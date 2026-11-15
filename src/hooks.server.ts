import type { Handle, ServerInit } from '@sveltejs/kit/hooks';

type Resolve = Parameters<Handle>[0]['resolve'];
import { building } from '$app/env';
import { auth } from '#lib/server/auth.ts';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { eq } from 'drizzle-orm';
import { DEFAULT_LANGUAGE } from '$app/env/private';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import { isLang, type Lang } from '#lib/i18n/index.ts';
import { startNightlyJobs } from '#lib/server/nightly.ts';
import { touchActivity } from '#lib/server/accounts.ts';

export const init: ServerInit = () => {
	if (!building) startNightlyJobs();
};

const SECURITY_HEADERS: Record<string, string> = {
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
	'Cross-Origin-Opener-Policy': 'same-origin'
};

const THEME_COLORS: Record<string, string> = { light: '#f5f8fa', dark: '#10171e', oled: '#000000' };

/**
 * Renders the page in this device's colour theme (cookie) and the request's language, so both
 * are right from the first paint and survive browsers that clear localStorage (iOS Safari).
 */
function withPageSettings(resolve: Resolve, theme: string | undefined, lang: Lang): Resolve {
	const themed = !!theme && theme !== 'dark' && theme in THEME_COLORS;
	return (event, opts) =>
		resolve(event, {
			...opts,
			transformPageChunk: ({ html, done }) => {
				let out = html.replace('<html lang="en"', `<html lang="${lang === 'nb' ? 'nb' : 'en'}"`);
				if (themed)
					out = out
						.replace('data-theme="dark"', `data-theme="${theme}"`)
						.replace('content="#10171e"', `content="${THEME_COLORS[theme!]}"`);
				return opts?.transformPageChunk ? opts.transformPageChunk({ html: out, done }) : out;
			}
		});
}

/** The user's saved language, else this device's cookie, else the site default. */
function pickLanguage(userId: string | undefined, cookie: string | undefined): Lang {
	if (userId) {
		const saved = db.select({ language: user.language }).from(user).where(eq(user.id, userId)).get()?.language;
		if (isLang(saved)) return saved;
	}
	if (isLang(cookie)) return cookie;
	return DEFAULT_LANGUAGE;
}

const handleBetterAuth: Handle = async ({ event, resolve }) => {
	// Sign-up only happens through /register, which enforces invite codes. Block the
	// raw better-auth endpoint so nobody can bypass that.
	if (event.url.pathname.startsWith('/api/auth/sign-up')) {
		return new Response('Not found', { status: 404 });
	}

	const session = await auth.api.getSession({ headers: event.request.headers });
	if (session) {
		event.locals.session = session.session;
		event.locals.user = session.user;
		// For deleting inactive accounts after the retention period (see retention.ts).
		touchActivity(session.user.id);
	}

	event.locals.lang = pickLanguage(event.locals.user?.id, event.cookies.get('lang'));

	const response = await svelteKitHandler({
		event,
		resolve: withPageSettings(resolve, event.cookies.get('theme'), event.locals.lang),
		auth,
		building
	});
	for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!response.headers.has(k)) response.headers.set(k, v);
	return response;
};

export const handle: Handle = handleBetterAuth;
