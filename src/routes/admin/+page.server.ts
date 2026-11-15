import { error, fail, redirect } from '@sveltejs/kit';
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
	return { site: getSiteSettings(), setup: url.searchParams.has('setup'), users: listUsersForAdmin(), me: locals.user!.id };
};

export const actions: Actions = {
	setAdmin: async ({ locals, request }) => {
		const me = requireAdmin(locals);
		const form = await request.formData();
		if (!setSiteAdmin(me.id, String(form.get('userId')), form.get('admin') === 'true'))
			return fail(400, { adminError: msg('errors.cannotChangeOwnAdmin') });
		return { adminSaved: true };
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
