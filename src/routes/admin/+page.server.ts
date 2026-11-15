import { error, fail, redirect } from '@sveltejs/kit';
import { AccountError, accountActivity, deleteAccount } from '#lib/server/accounts.ts';
import { deletionDate } from '#lib/retention.ts';
import { errMsg } from '#lib/server/i18n.ts';
import { getSiteSettings, listUsersForAdmin, saveSiteSettings, setSiteAdmin } from '#lib/server/site.ts';
import { msg } from '#lib/server/i18n.ts';
import type { Actions, PageServerLoad } from './$types';

function requireAdmin(locals: App.Locals) {
	if (!locals.user) redirect(303, '/login?next=/admin');
	if (!locals.user.isAdmin) error(403, msg('errors.notYourList'));
	return locals.user;
}

export const load: PageServerLoad = ({ locals, url }) => {
	requireAdmin(locals);
	const activity = accountActivity();
	const users = listUsersForAdmin().map((u) => {
		const a = activity.get(u.id)!;
		return { ...u, lastActiveAt: a.lastActiveAt, deletionSoon: a.deletionSoon, deletesOn: deletionDate(new Date(a.lastActiveAt)).getTime() };
	});
	return { site: getSiteSettings(), setup: url.searchParams.has('setup'), users, me: locals.user!.id };
};

export const actions: Actions = {
	setAdmin: async ({ locals, request }) => {
		const me = requireAdmin(locals);
		const form = await request.formData();
		if (!setSiteAdmin(me.id, String(form.get('userId')), form.get('admin') === 'true'))
			return fail(400, { adminError: msg('errors.cannotChangeOwnAdmin') });
		return { adminSaved: true };
	},

	/** For when someone asks to be deleted without doing it themselves. */
	deleteUser: async ({ locals, request }) => {
		const me = requireAdmin(locals);
		const userId = String((await request.formData()).get('userId'));
		if (userId === me.id) return fail(400, { adminError: msg('errors.deleteSelfInSettings') });
		try {
			await deleteAccount(userId);
		} catch (e) {
			if (e instanceof AccountError) return fail(400, { adminError: errMsg(e) });
			throw e;
		}
		return { deleted: true };
	},

	save: async ({ locals, request, url }) => {
		requireAdmin(locals);
		const form = await request.formData();
		saveSiteSettings({ operator: form.get('operator'), welcomeEn: form.get('welcomeEn'), welcomeNb: form.get('welcomeNb') });
		// First-time setup continues to the normal welcome flow.
		if (url.searchParams.has('setup')) redirect(303, '/welcome');
		return { saved: true };
	}
};
