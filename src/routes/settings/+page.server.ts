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
	renameFamily,
	suggestMembers,
	suggestableFor
} from '#lib/server/families.ts';
import { deleteImage, saveImageFromFile } from '#lib/server/images.ts';
import { importTargets } from '#lib/server/import/run.ts';
import { errMsg, msg } from '#lib/server/i18n.ts';
import { getSiteSettings } from '#lib/server/site.ts';
import { AccountError, deleteAccount } from '#lib/server/accounts.ts';
import { listWishlists } from '#lib/server/wishlists.ts';
import { localizeDefaultName } from '#lib/server/defaultNames.ts';
import { userPath } from '#lib/username.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login?next=/settings');
	const me = db.select().from(user).where(eq(user.id, locals.user.id)).get()!;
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
		isAdmin: !!me.isAdmin,
		siteConfigured: getSiteSettings().configured,
		importLists: importTargets(me.id),
		/** "Sharing": each of the user's own lists with its share link. */
		sharing: listWishlists(me.id).map((l) => ({
			id: l.id,
			title: localizeDefaultName(l.title),
			href: userPath(me.username ?? me.id, l.slug),
			shareCode: l.shareCode,
			someFamilies: l.audience === 'some'
		}))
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
