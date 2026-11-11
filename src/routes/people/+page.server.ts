import { redirect } from '@sveltejs/kit';
import { familiesOf } from '#lib/server/families.ts';
import { familyOccasions } from '#lib/server/occasions.ts';
import { itemCount, publicUser } from '#lib/server/views.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login?next=/people');
	return {
		occasions: familyOccasions(locals.user.id, locals.lang, new Date(), 8),
		families: familiesOf(locals.user.id).map((f) => ({
			id: f.id,
			name: f.name,
			members: f.members.map((m) => ({ ...publicUser(m), role: m.role, itemCount: itemCount(m.id) }))
		}))
	};
};
