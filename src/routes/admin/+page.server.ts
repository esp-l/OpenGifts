import { error, redirect } from '@sveltejs/kit';
import { getSiteSettings, saveSiteSettings } from '#lib/server/site.ts';
import { msg } from '#lib/server/i18n.ts';
import type { Actions, PageServerLoad } from './$types';

function requireAdmin(locals: App.Locals) {
	if (!locals.user) redirect(303, '/login?next=/admin');
	if (!locals.user.isAdmin) error(403, msg('errors.notYourList'));
}

export const load: PageServerLoad = ({ locals, url }) => {
	requireAdmin(locals);
	return { site: getSiteSettings(), setup: url.searchParams.has('setup') };
};

export const actions: Actions = {
	default: async ({ locals, request, url }) => {
		requireAdmin(locals);
		const form = await request.formData();
		saveSiteSettings({ operator: form.get('operator'), welcomeEn: form.get('welcomeEn'), welcomeNb: form.get('welcomeNb') });
		// First-time setup continues to the normal welcome flow.
		if (url.searchParams.has('setup')) redirect(303, '/welcome');
		return { saved: true };
	}
};
