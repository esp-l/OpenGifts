import { fail, redirect } from '@sveltejs/kit';
import { familiesOf, membership } from '#lib/server/families.ts';
import { createInvite, joinedThrough, listInvites, revokeInvite } from '#lib/server/invites.ts';
import { WishlistrError } from '#lib/server/import/run.ts';
import { fetchWishlistr, parseWishlistrInput } from '#lib/server/import/wishlistr.ts';
import { errMsg, msg } from '#lib/server/i18n.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login?next=/invite');
	const me = locals.user.id;
	const now = Date.now();
	// Used-up, expired and revoked invites are left out: there's nothing left to do with them.
	const invites = listInvites(me)
		.filter(({ invite: i }) => !i.revokedAt && i.uses < i.maxUses && (!i.expiresAt || i.expiresAt.getTime() > now))
		.map(({ invite: i, familyName }) => ({
		code: i.code,
		kind: i.kind,
		familyName,
		uses: i.uses,
		maxUses: i.maxUses,
		forName: i.forName,
		wishlistrUser: i.wishlistrUser,
		expiresAt: i.expiresAt?.getTime() ?? null
	}));
	return {
		families: familiesOf(me).map((f) => ({ id: f.id, name: f.name, memberNames: f.members.map((m) => m.name.split(' ')[0]) })),
		// Invites for one named person; everything else is a shareable link.
		personal: invites.filter((i) => i.forName),
		links: invites.filter((i) => !i.forName),
		joined: joinedThrough(me)
	};
};

const str = (form: FormData, key: string, max: number) =>
	String(form.get(key) ?? '')
		.trim()
		.slice(0, max);

/** The "Which family?" choice: one of the user's families, or a new family of their own. */
function target(form: FormData, userId: string) {
	const value = String(form.get('family') ?? '');
	if (value === 'new') return { kind: 'new_family' as const, familyId: null };
	if (value && membership(value, userId)) return { kind: 'join' as const, familyId: value };
	return null;
}

function expiresInDays(form: FormData) {
	const days = Number(form.get('expires'));
	return days > 0 ? days : null;
}

export const actions: Actions = {
	/** For one named person, optionally with their Wishlistr list ready for them. Works once. */
	personal: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const to = target(form, locals.user.id);
		if (!to) return fail(400, { section: 'personal', message: msg('errors.chooseFamily') });
		const forName = str(form, 'forName', 60);
		if (!forName) return fail(400, { section: 'personal', message: msg('errors.inviteNeedsName') });
		const wishlistrRaw = str(form, 'wishlistr', 300);
		// Checked now, so a typo shows up here rather than as an empty list for the person invited.
		let wishlistrUser: string | null = null;
		if (wishlistrRaw) {
			try {
				wishlistrUser = parseWishlistrInput(wishlistrRaw);
				await fetchWishlistr(wishlistrUser);
			} catch (e) {
				if (e instanceof WishlistrError) return fail(400, { section: 'personal', message: errMsg(e) });
				throw e;
			}
		}
		const invite = createInvite(locals.user.id, { ...to, maxUses: 1, expiresInDays: expiresInDays(form), forName, wishlistrUser });
		return { section: 'personal', created: invite.code };
	},

	/** A link to share with several people, e.g. in a group chat. */
	link: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const to = target(form, locals.user.id);
		if (!to) return fail(400, { section: 'link', message: msg('errors.chooseFamily') });
		const maxUses = Math.min(50, Math.max(1, Math.floor(Number(form.get('maxUses')) || 1)));
		const invite = createInvite(locals.user.id, { ...to, maxUses, expiresInDays: expiresInDays(form) });
		return { section: 'link', created: invite.code };
	},

	revoke: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		revokeInvite(String((await request.formData()).get('code')), locals.user.id);
	}
};
