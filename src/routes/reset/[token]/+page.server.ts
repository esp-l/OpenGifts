import { fail, redirect } from '@sveltejs/kit';
import { APIError } from 'better-auth/api';
import { auth } from '#lib/server/auth.ts';
import { AdminError, MIN_PASSWORD, findPasswordReset, usePasswordReset } from '#lib/server/admin.ts';
import { errMsg, msg } from '#lib/server/i18n.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	const reset = findPasswordReset(params.token);
	return {
		reset: reset ? { name: reset.name, username: reset.username ?? reset.email } : null,
		minLength: MIN_PASSWORD
	};
};

export const actions: Actions = {
	default: async ({ params, request }) => {
		const form = await request.formData();
		const password = String(form.get('password') ?? '');
		if (password !== String(form.get('repeat') ?? '')) return fail(400, { message: msg('errors.passwordsDiffer') });
		let email: string;
		try {
			({ email } = await usePasswordReset(params.token, password));
		} catch (e) {
			if (e instanceof AdminError) return fail(400, { message: errMsg(e) });
			throw e;
		}
		// Straight in with the new password; the sveltekitCookies plugin sets the session cookie.
		try {
			await auth.api.signInEmail({ body: { email, password, rememberMe: true } });
		} catch (e) {
			if (e instanceof APIError) redirect(303, '/login');
			throw e;
		}
		redirect(303, '/');
	}
};
