import { fail, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { APIError } from 'better-auth/api';
import { auth } from '#lib/server/auth.ts';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import {
	answerFamilyRequest,
	createFamily,
	familiesOf,
	familyRequestsFor,
	leaveFamily,
	membership,
	renameFamily,
	suggestMembers,
	suggestableFor
} from '#lib/server/families.ts';
import { deleteImage, saveImageFromFile } from '#lib/server/images.ts';
import { createInvite, joinedThrough, listInvites, revokeInvite } from '#lib/server/invites.ts';
import { WishlistrError, importTargets } from '#lib/server/import/run.ts';
import { fetchWishlistr, parseWishlistrInput } from '#lib/server/import/wishlistr.ts';
import { errMsg, msg } from '#lib/server/i18n.ts';
import { getSiteSettings } from '#lib/server/site.ts';
import { AccountError, deleteAccount } from '#lib/server/accounts.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login?next=/settings');
	const me = db.select().from(user).where(eq(user.id, locals.user.id)).get()!;
	const now = Date.now();
	return {
		profile: { name: me.name, email: me.email, username: me.username, birthday: me.birthday, location: me.location, image: me.image },
		families: familiesOf(me.id).map((f) => ({
			id: f.id,
			name: f.name,
			role: f.role,
			memberCount: f.members.length,
			suggestable: suggestableFor(f.id, me.id)
		})),
		familyRequests: familyRequestsFor(me.id).map((r) => ({ familyId: r.familyId, familyName: r.familyName, invitedBy: r.invitedBy })),
		invites: listInvites(me.id).map(({ invite: i, familyName }) => ({
			code: i.code,
			kind: i.kind,
			familyName,
			uses: i.uses,
			maxUses: i.maxUses,
			forName: i.forName,
			wishlistrUser: i.wishlistrUser,
			expiresAt: i.expiresAt?.getTime() ?? null,
			active: !i.revokedAt && i.uses < i.maxUses && (!i.expiresAt || i.expiresAt.getTime() > now)
		})),
		joined: joinedThrough(me.id),
		isAdmin: !!me.isAdmin,
		siteConfigured: getSiteSettings().configured,
		importLists: importTargets(me.id)
	};
};

const str = (form: FormData, key: string, max: number) => String(form.get(key) ?? '').trim().slice(0, max);

export const actions: Actions = {
	profile: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const name = str(form, 'name', 60);
		if (!name) return fail(400, { section: 'profile', message: msg('errors.nameEmpty') });
		const birthday = str(form, 'birthday', 10);
		if (birthday && !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return fail(400, { section: 'profile', message: msg('errors.invalidDate') });
		db.update(user)
			.set({ name, birthday: birthday || null, location: str(form, 'location', 60) || null })
			.where(eq(user.id, locals.user.id))
			.run();
		return { section: 'profile', ok: true };
	},

	avatar: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const file = form.get('avatar');
		const current = db.select({ image: user.image }).from(user).where(eq(user.id, locals.user.id)).get();
		let image: string | null = null;
		if (form.get('remove') !== '1') {
			if (!(file instanceof File) || file.size === 0) return fail(400, { section: 'avatar', message: msg('errors.chooseImage') });
			try {
				image = await saveImageFromFile(file, 320);
			} catch (e) {
				return fail(400, { section: 'avatar', message: errMsg(e) });
			}
		}
		db.update(user).set({ image }).where(eq(user.id, locals.user.id)).run();
		await deleteImage(current?.image);
		return { section: 'avatar', ok: true };
	},

	password: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const newPassword = String(form.get('newPassword') ?? '');
		if (newPassword.length < 8) return fail(400, { section: 'password', message: msg('errors.passwordShort') });
		try {
			await auth.api.changePassword({
				headers: request.headers,
				body: { currentPassword: String(form.get('currentPassword') ?? ''), newPassword, revokeOtherSessions: true }
			});
		} catch (e) {
			if (e instanceof APIError) return fail(400, { section: 'password', message: msg('errors.wrongPassword') });
			throw e;
		}
		return { section: 'password', ok: true };
	},

	createInvite: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const kind = form.get('kind') === 'new_family' ? 'new_family' : 'join';
		const familyId = String(form.get('familyId') ?? '');
		if (kind === 'join' && !membership(familyId, locals.user.id))
			return fail(400, { section: 'invites', personal: form.get('mode') === 'personal', message: msg('errors.chooseFamily') });
		const days = Number(form.get('expires'));
		// A personal invite is for one named person and carries their Wishlistr list, imported
		// for them when they sign up; it works once. A plain invite link can be shared.
		const personal = form.get('mode') === 'personal';
		const forName = personal ? str(form, 'forName', 60) : '';
		const wishlistrRaw = personal ? str(form, 'wishlistr', 300) : '';
		if (personal && !forName) return fail(400, { section: 'invites', personal, message: msg('errors.inviteNeedsName') });
		if (personal && !wishlistrRaw) return fail(400, { section: 'invites', personal, message: msg('errors.inviteNeedsWishlistr') });
		// Checked now, so a typo shows up here rather than as an empty list for the person invited.
		let wishlistrUser: string | null = null;
		if (wishlistrRaw) {
			try {
				wishlistrUser = parseWishlistrInput(wishlistrRaw);
				await fetchWishlistr(wishlistrUser);
			} catch (e) {
				if (e instanceof WishlistrError) return fail(400, { section: 'invites', personal, message: errMsg(e) });
				throw e;
			}
		}
		const invite = createInvite(locals.user.id, {
			kind,
			familyId: kind === 'join' ? familyId : null,
			maxUses: personal ? 1 : Math.min(50, Math.max(1, Math.floor(Number(form.get('maxUses')) || 1))),
			expiresInDays: days > 0 ? days : null,
			forName: forName || null,
			wishlistrUser
		});
		return { section: 'invites', personal, ok: true, created: invite.code };
	},

	/** Deletes the account for good, after checking the password once more. */
	deleteAccount: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		try {
			await auth.api.verifyPassword({ body: { password: String(form.get('password') ?? '') }, headers: request.headers });
		} catch (e) {
			if (e instanceof APIError) return fail(400, { section: 'delete', message: msg('errors.wrongPassword') });
			throw e;
		}
		try {
			await deleteAccount(locals.user.id);
		} catch (e) {
			if (e instanceof AccountError) return fail(400, { section: 'delete', message: errMsg(e) });
			throw e;
		}
		redirect(303, '/login?deleted=1');
	},

	revokeInvite: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		revokeInvite(String((await request.formData()).get('code')), locals.user.id);
	},

	createFamily: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const name = str(await request.formData(), 'name', 60);
		if (!name) return fail(400, { section: 'families', message: msg('errors.familyNeedsName') });
		createFamily(name, locals.user.id);
	},

	renameFamily: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const name = str(form, 'name', 60);
		if (!name || !renameFamily(String(form.get('familyId')), locals.user.id, name))
			return fail(400, { section: 'families', message: msg('errors.onlyAdminRename') });
	},

	leaveFamily: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		leaveFamily(String((await request.formData()).get('familyId')), locals.user.id);
	},

	/** Asks people the user already knows (from their other families) to join this one. */
	suggestMembers: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const n = suggestMembers(String(form.get('familyId')), locals.user.id, form.getAll('userId').map(String));
		return { section: 'families', ok: true, asked: n };
	},

	answerFamilyRequest: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		answerFamilyRequest(locals.user.id, String(form.get('familyId')), form.get('accept') === '1');
	}
};
