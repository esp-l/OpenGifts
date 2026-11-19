import { error, fail, redirect } from '@sveltejs/kit';
import { AccountError, deleteAccount } from '#lib/server/accounts.ts';
import { requireAdmin } from '#lib/server/adminGuard.ts';
import {
	AdminError,
	RESET_LINK_DAYS,
	addPlaceholderReservation,
	cancelPasswordReset,
	createPasswordReset,
	personDetail,
	signOutEverywhere
} from '#lib/server/admin.ts';
import { db } from '#lib/server/db/index.ts';
import { item } from '#lib/server/db/schema.ts';
import { errMsg, msg } from '#lib/server/i18n.ts';
import { setSiteAdmin } from '#lib/server/site.ts';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, params }) => {
	const me = requireAdmin(locals, `/admin/people/${params.id}`);
	const detail = personDetail(params.id);
	if (!detail) error(404, msg('errors.personNotFound'));
	return { ...detail, me: me.id, resetDays: RESET_LINK_DAYS };
};

export const actions: Actions = {
	makeLink: async ({ locals, params, url }) => {
		const me = requireAdmin(locals);
		try {
			const { token, expiresAt } = createPasswordReset(params.id, me.id);
			return { resetLink: new URL(`/reset/${token}`, url.origin).toString(), expiresAt };
		} catch (e) {
			if (e instanceof AdminError) return fail(400, { accountError: errMsg(e) });
			throw e;
		}
	},

	cancelLink: async ({ locals, params }) => {
		requireAdmin(locals);
		cancelPasswordReset(params.id);
		return { linkCancelled: true };
	},

	signOut: async ({ locals, params }) => {
		const me = requireAdmin(locals);
		const n = signOutEverywhere(params.id);
		// Signing yourself out ends this session too.
		if (params.id === me.id) redirect(303, '/login');
		return { signedOut: n };
	},

	setAdmin: async ({ locals, params, request }) => {
		const me = requireAdmin(locals);
		const form = await request.formData();
		if (!setSiteAdmin(me.id, params.id, form.get('admin') === 'true')) return fail(400, { accountError: msg('errors.cannotChangeOwnAdmin') });
		return { adminSaved: true };
	},

	/** For when someone asks to be deleted without doing it themselves. */
	deleteUser: async ({ locals, params }) => {
		const me = requireAdmin(locals);
		if (params.id === me.id) return fail(400, { accountError: msg('errors.deleteSelfInSettings') });
		try {
			await deleteAccount(params.id);
		} catch (e) {
			if (e instanceof AccountError) return fail(400, { accountError: errMsg(e) });
			throw e;
		}
		redirect(303, '/admin/people');
	},

	placeholder: async ({ locals, params, request }) => {
		requireAdmin(locals);
		const form = await request.formData();
		const itemId = String(form.get('itemId') ?? '');
		// Only wishes shown on this person's page.
		const listIds = new Set(personDetail(params.id)?.lists.map((l) => l.id) ?? []);
		const it = db.select({ id: item.id, title: item.title, wishlistId: item.wishlistId }).from(item).where(eq(item.id, itemId)).get();
		if (!it || !listIds.has(it.wishlistId)) return fail(404, { itemId, placeholderError: msg('errors.itemGone') });
		try {
			addPlaceholderReservation(it.id, { source: form.get('source'), name: form.get('name'), comment: form.get('comment') });
		} catch (e) {
			if (e instanceof AdminError) return fail(400, { itemId, placeholderError: errMsg(e) });
			throw e;
		}
		return { itemId, placeholderAdded: it.title };
	}
};
