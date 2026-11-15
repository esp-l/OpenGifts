import { fail, redirect } from '@sveltejs/kit';
import { addMember, clearFamilyRequest, membership } from '#lib/server/families.ts';
import { claimInvite, findUsableInvite } from '#lib/server/invites.ts';
import { msg } from '#lib/server/i18n.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => redirect(303, '/');

/** Someone who already has an account joins a family through an invite link. */
export const actions: Actions = {
	default: async ({ locals, request }) => {
		const code = String((await request.formData()).get('invite') ?? '');
		if (!locals.user) redirect(303, `/login?next=${encodeURIComponent(`/register?invite=${code}`)}`);
		const invite = findUsableInvite(code);
		if (!invite || invite.kind !== 'join' || !invite.familyId) return fail(400, { message: msg('errors.inviteInvalid') });
		if (!membership(invite.familyId, locals.user.id)) {
			if (!claimInvite(code)) return fail(400, { message: msg('errors.inviteInvalid') });
			addMember(invite.familyId, locals.user.id);
		}
		clearFamilyRequest(invite.familyId, locals.user.id);
		redirect(303, '/people');
	}
};
