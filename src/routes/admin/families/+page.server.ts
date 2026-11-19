import { requireAdmin } from '#lib/server/adminGuard.ts';
import { listFamilies } from '#lib/server/admin.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	requireAdmin(locals, '/admin/families');
	return { families: listFamilies() };
};
