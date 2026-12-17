import { redirect } from '@sveltejs/kit';
import { familiesOf, suggestMembers, suggestableFor } from '#lib/server/families.ts';
import { familyOccasions } from '#lib/server/occasions.ts';
import { itemCount, publicUser } from '#lib/server/views.ts';
import { sharedWithMe } from '#lib/server/share.ts';
import { localizeDefaultName } from '#lib/server/defaultNames.ts';
import { userPath } from '#lib/username.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login?next=/people');
	return {
		occasions: familyOccasions(locals.user.id, locals.lang, new Date(), 8),
		families: familiesOf(locals.user.id).map((f) => ({
			id: f.id,
			name: f.name,
			members: f.members.map((m) => ({ ...publicUser(m), role: m.role, itemCount: itemCount(m.id) })),
			/** People from the user's other families who aren't in this one yet. */
			suggestable: suggestableFor(f.id, locals.user!.id)
		})),
		/** Lists outside the user's families that were shared with them by link. */
		shared: sharedWithMe(locals.user.id).map((l) => ({
			id: l.id,
			title: localizeDefaultName(l.title),
			href: userPath(l.ownerUsername ?? '', l.slug),
			ownerName: l.ownerName,
			ownerImage: l.ownerImage
		}))
	};
};

export const actions: Actions = {
	/** Asks people the user already knows (from their other families) to join this one. They decide. */
	suggestMembers: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const familyId = String(form.get('familyId'));
		return { familyId, asked: suggestMembers(familyId, locals.user.id, form.getAll('userId').map(String)) };
	}
};
