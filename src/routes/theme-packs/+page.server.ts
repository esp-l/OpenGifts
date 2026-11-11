import { fail, redirect } from '@sveltejs/kit';
import { errMsg } from '#lib/server/i18n.ts';
import { PackError, deletePack, savePack, usablePacks } from '#lib/server/themepacks.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login?next=/theme-packs');
	const all = usablePacks(locals.user.id);
	return {
		mine: all.filter((p) => p.ownerId === locals.user!.id),
		family: all.filter((p) => p.ownerId !== locals.user!.id)
	};
};

function parseJson(raw: FormDataEntryValue | null): unknown {
	try {
		return JSON.parse(String(raw ?? ''));
	} catch {
		return null;
	}
}

export const actions: Actions = {
	save: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const background = form.get('background');
		try {
			const pack = await savePack(locals.user.id, {
				id: String(form.get('id') ?? '') || null,
				name: form.get('name'),
				description: form.get('description'),
				config: parseJson(form.get('config')),
				background: background instanceof File ? background : null,
				removeBackground: form.get('removeBackground') === '1'
			});
			return { saved: pack.id };
		} catch (e) {
			if (e instanceof PackError) return fail(400, { message: errMsg(e) });
			throw e;
		}
	},

	delete: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		try {
			await deletePack(locals.user.id, String((await request.formData()).get('id')));
		} catch (e) {
			if (e instanceof PackError) return fail(400, { message: errMsg(e) });
			throw e;
		}
	}
};
