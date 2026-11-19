import { redirect } from '@sveltejs/kit';
import { requireAdmin } from '#lib/server/adminGuard.ts';
import { getSiteSettings, saveSiteSettings } from '#lib/server/site.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireAdmin(locals);
	return { site: getSiteSettings(), setup: url.searchParams.has('setup') };
};

export const actions: Actions = {
	save: async ({ locals, request, url }) => {
		requireAdmin(locals);
		const form = await request.formData();
		saveSiteSettings({ operator: form.get('operator'), welcomeEn: form.get('welcomeEn'), welcomeNb: form.get('welcomeNb') });
		// First-time setup continues to the normal welcome flow.
		if (url.searchParams.has('setup')) redirect(303, '/welcome');
		return { saved: true };
	}
};
