import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { redirect } from '@sveltejs/kit';

type Resolve = Parameters<Handle>[0]['resolve'];
type RequestEvent = Parameters<Handle>[0]['event'];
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
import { COUNTRY_HEADERS, detectLanguage } from '#lib/server/language.ts';

export const init: ServerInit = () => {
	if (!building) startNightlyJobs();
};

const SECURITY_HEADERS: Record<string, string> = {
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'strict-origin-when-cross-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
	'Cross-Origin-Opener-Policy': 'same-origin'
};

/** Renders the page in the request's language, so <html lang> is right from the first paint. */
function withPageSettings(resolve: Resolve, lang: Lang): Resolve {
	return (event, opts) =>
		resolve(event, {
			...opts,
			transformPageChunk: ({ html, done }) => {
				const out = html.replace('<html lang="en"', `<html lang="${lang === 'nb' ? 'nb' : 'en'}"`);
				return opts?.transformPageChunk ? opts.transformPageChunk({ html: out, done }) : out;
			}
		});
}

/** The user's saved language, else this device's choice (cookie), else a guess from where they are. */
function pickLanguage(userId: string | undefined, event: RequestEvent): Lang {
	if (userId) {
		const saved = db.select({ language: user.language }).from(user).where(eq(user.id, userId)).get()?.language;
		if (isLang(saved)) return saved;
	}
	const cookie = event.cookies.get('lang');
	if (isLang(cookie)) return cookie;
	const headers = event.request.headers;
	return detectLanguage({
		acceptLanguage: headers.get('accept-language'),
		country: COUNTRY_HEADERS.map((h) => headers.get(h)).find(Boolean) ?? null,
		timeZone: event.cookies.get('tz') ?? null,
		fallback: DEFAULT_LANGUAGE
	});
}

const PUBLIC_PATHS = new Set(['/', '/login', '/logout', '/register', '/join', '/privacy', '/healthz', '/api/language']);
const PUBLIC_PREFIXES = ['/reset/', '/api/auth/', '/_app/'];

/** Pages people need before they have signed in. Everything else (lists, pictures, APIs) needs a login. */
function isPublic(path: string): boolean {
	return PUBLIC_PATHS.has(path) || PUBLIC_PREFIXES.some((p) => path.startsWith(p));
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

	event.locals.lang = pickLanguage(event.locals.user?.id, event);

	// Everything needs a login except the pages for getting in (and the landing page).
	if (!event.locals.user && !isPublic(event.url.pathname)) {
		if (event.request.method === 'GET' && !event.url.pathname.startsWith('/api/')) {
			redirect(303, `/login?next=${encodeURIComponent(event.url.pathname + event.url.search)}`);
		}
		return new Response('Sign in first', { status: 401 });
	}

	const response = await svelteKitHandler({
		event,
		resolve: withPageSettings(resolve, event.locals.lang),
		auth,
		building
	});
	for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!response.headers.has(k)) response.headers.set(k, v);
	return response;
};

export const handle: Handle = handleBetterAuth;
