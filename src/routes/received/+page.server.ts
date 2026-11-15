import { fail, redirect } from '@sveltejs/kit';
import { errMsg } from '#lib/server/i18n.ts';
import {
	ReceivedError,
	addGivers,
	deleteReceived,
	giversFromForm,
	listReceived,
	removeGiver,
	unreceive
} from '#lib/server/received.ts';
import type { Actions, PageServerLoad } from './$types';

/** The private archive of received gifts. Only ever the signed-in user's own. */
export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login?next=/received');
	return { gifts: listReceived(locals.user.id) };
};

async function run(locals: App.Locals, fn: (userId: string) => unknown) {
	if (!locals.user) redirect(303, '/login?next=/received');
	try {
		await fn(locals.user.id);
		return { ok: true };
	} catch (e) {
		if (e instanceof ReceivedError) return fail(400, { message: errMsg(e) });
		throw e;
	}
}

export const actions: Actions = {
	addGivers: async ({ locals, request }) => {
		const form = await request.formData();
		return run(locals, (me) => addGivers(me, String(form.get('itemId')), giversFromForm(form)));
	},
	removeGiver: async ({ locals, request }) => {
		const form = await request.formData();
		return run(locals, (me) => removeGiver(me, String(form.get('giverId'))));
	},
	unreceive: async ({ locals, request }) => {
		const form = await request.formData();
		return run(locals, (me) => unreceive(me, String(form.get('itemId'))));
	},
	delete: async ({ locals, request }) => {
		const form = await request.formData();
		return run(locals, (me) => deleteReceived(me, String(form.get('itemId'))));
	}
};
