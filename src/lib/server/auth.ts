import { ORIGIN, BETTER_AUTH_SECRET } from '$app/env/private';
import { USERNAME_RE, normalizeUsername } from '#lib/username.ts';
import { betterAuth } from 'better-auth/minimal';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { username } from 'better-auth/plugins';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import { db } from '#lib/server/db/index.ts';
import { createDefaultWishlist } from '#lib/server/wishlists.ts';

/** The current request's language, or English outside a request (scripts, tests). */
function requestLang() {
	try {
		return getRequestEvent().locals.lang ?? 'en';
	} catch {
		return 'en';
	}
}

export const auth = betterAuth({
	baseURL: ORIGIN,
	secret: BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, { provider: 'sqlite' }),
	emailAndPassword: { enabled: true, minPasswordLength: 8 },
	session: {
		expiresIn: 60 * 60 * 24 * 90,
		updateAge: 60 * 60 * 24
	},
	user: {
		additionalFields: {
			birthday: { type: 'string', required: false },
			location: { type: 'string', required: false },
			isAdmin: { type: 'boolean', required: false, defaultValue: false, input: false },
			invitedById: { type: 'string', required: false, input: false }
		}
	},
	databaseHooks: {
		user: {
			create: {
				after: async (user) => {
					// Named in the language the person signed up in.
					createDefaultWishlist(user.id, requestLang());
				}
			}
		}
	},
	plugins: [
		username({
			minUsernameLength: 2,
			maxUsernameLength: 30,
			usernameValidator: (name) => USERNAME_RE.test(name),
			usernameNormalization: normalizeUsername
		}),
		sveltekitCookies(getRequestEvent) // make sure this is the last plugin in the array
	]
});

export type SessionUser = typeof auth.$Infer.Session.user;
