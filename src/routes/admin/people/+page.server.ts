import { requireAdmin } from '#lib/server/adminGuard.ts';
import { listFamilies, listPeople } from '#lib/server/admin.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	const me = requireAdmin(locals, '/admin/people');
	return { people: listPeople(), familyCount: listFamilies().length, me: me.id };
};
