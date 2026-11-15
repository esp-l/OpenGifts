import { fail, redirect } from '@sveltejs/kit';
import { USERNAME_RE } from '#lib/username.ts';
import { eq } from 'drizzle-orm';
import { APIError } from 'better-auth/api';
import { auth } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { family, user } from '#lib/server/db/schema.ts';
import { addMember, clearFamilyRequest, createFamily, membership } from '#lib/server/families.ts';
import { claimInvite, findUsableInvite, releaseInvite, userCount } from '#lib/server/invites.ts';
import { importForNewMember } from '#lib/server/import/invited.ts';
import { translator } from '#lib/i18n/index.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const code = url.searchParams.get('invite') ?? '';
	if (locals.user && !code) redirect(303, '/');
	const firstRun = userCount() === 0;
	const invite = code ? findUsableInvite(code) : undefined;
	const invitedBy = invite
		? (db.select({ name: user.name }).from(user).where(eq(user.id, invite.createdById)).get()?.name ?? null)
		: null;
	const familyName = invite?.familyId
		? (db.select({ name: family.name }).from(family).where(eq(family.id, invite.familyId)).get()?.name ?? null)
		: null;
	return {
		firstRun,
		code,
		inviteValid: !!invite,
		invitedBy,
		familyName,
		startsFamily: firstRun || invite?.kind === 'new_family',
		forName: invite?.forName ?? null,
		wishlistrUser: invite?.wishlistrUser ?? null,
		/** Someone who already has an account opened an invite: offer to join instead of signing up. */
		signedIn: !!locals.user,
		alreadyMember: !!(locals.user && invite?.familyId && membership(invite.familyId, locals.user.id))
	};
};

export const actions: Actions = {
	default: async ({ request, locals }) => {
		const t = translator(locals.lang);
		const form = await request.formData();
		const values = {
			name: String(form.get('name') ?? '').trim(),
			username: String(form.get('username') ?? '').trim().normalize('NFC'),
			email: String(form.get('email') ?? '').trim(),
			familyName: String(form.get('familyName') ?? '').trim().slice(0, 60),
			birthday: String(form.get('birthday') ?? '').trim(),
			code: String(form.get('invite') ?? '').trim()
		};
		const password = String(form.get('password') ?? '');

		if (!values.name || !values.username || !values.email) return fail(400, { ...values, message: t('errors.fillAll') });
		if (password.length < 8) return fail(400, { ...values, message: t('errors.passwordShort') });
		if (!USERNAME_RE.test(values.username)) return fail(400, { ...values, message: t('errors.invalidUsername', { hint: t('auth.usernameHint') }) });

		const firstRun = userCount() === 0;
		let invite: ReturnType<typeof findUsableInvite>;
		if (!firstRun) {
			invite = findUsableInvite(values.code);
			if (!invite || !claimInvite(values.code))
				return fail(400, { ...values, message: t('errors.inviteInvalid') });
		}
		const startsFamily = firstRun || invite?.kind === 'new_family';

		let userId: string;
		try {
			const res = await auth.api.signUpEmail({
				body: { name: values.name, email: values.email, password, username: values.username }
			});
			db.update(user)
				.set({
					isAdmin: firstRun,
					invitedById: invite?.createdById ?? null,
					birthday: /^\d{4}-\d{2}-\d{2}$/.test(values.birthday) ? values.birthday : null,
					language: locals.lang
				})
				.where(eq(user.id, res.user.id))
				.run();
			userId = res.user.id;
			if (startsFamily) createFamily(values.familyName || t('catalog.defaults.familyOf', { name: values.name }), res.user.id);
			else if (invite?.familyId) {
				addMember(invite.familyId, res.user.id);
				clearFamilyRequest(invite.familyId, res.user.id);
			}
		} catch (e) {
			if (invite) releaseInvite(values.code);
			if (e instanceof APIError) {
				const msg = /username/i.test(e.message)
					? t('errors.usernameTaken')
					: /email/i.test(e.message)
						? t('errors.emailTaken')
						: t('errors.couldNotCreate');
				return fail(400, { ...values, message: msg });
			}
			throw e;
		}
		// The list the inviter asked to bring over; the welcome page asks them to review it.
		if (invite?.wishlistrUser) await importForNewMember(userId, invite);
		// The very first account is the admin: set up the welcome page first.
		redirect(303, firstRun ? '/admin?setup=1' : '/welcome');
	}
};
