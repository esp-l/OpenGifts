import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { auth } from '#lib/server/auth.ts';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import { isLang, translator } from '#lib/i18n/index.ts';
import { listForCode } from '#lib/server/share.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user) redirect(303, '/');
	// Arriving from a share link or a list link: say whose list it is and what to do without an account.
	const next = url.searchParams.get('next') ?? '';
	const share = next.startsWith('/s/') ? listForCode(decodeURIComponent(next.slice(3).split(/[?#]/)[0])) : null;
	return {
		sharedBy: share ? share.owner.name : null,
		toList: next.startsWith('/u/')
	};
};

export const actions: Actions = {
	default: async ({ request, url, locals, cookies }) => {
		const t = translator(locals.lang);
		const form = await request.formData();
		const identifier = String(form.get('identifier') ?? '').trim();
		const password = String(form.get('password') ?? '');
		if (!identifier || !password) return fail(400, { identifier, message: t('errors.fillBoth') });

		let userId: string | undefined;
		try {
			const res = identifier.includes('@')
				? await auth.api.signInEmail({ body: { email: identifier, password, rememberMe: true } })
				: await auth.api.signInUsername({ body: { username: identifier, password, rememberMe: true } });
			userId = res?.user?.id;
		} catch (e) {
			if (e instanceof APIError) return fail(400, { identifier, message: t('errors.wrongCredentials') });
			throw e;
		}
		// A language explicitly picked on this device (the picker sets the cookie) is the most
		// recent choice, so the account adopts it. Otherwise only fill in a missing preference.
		const picked = cookies.get('lang');
		if (userId && isLang(picked)) db.update(user).set({ language: picked }).where(eq(user.id, userId)).run();
		else if (userId)
			db.update(user)
				.set({ language: locals.lang })
				.where(and(eq(user.id, userId), isNull(user.language)))
				.run();
		const next = url.searchParams.get('next');
		redirect(303, next?.startsWith('/') && !next.startsWith('//') ? next : '/');
	}
};
