import { redirect } from '@sveltejs/kit';
import { familiesOf } from '#lib/server/families.ts';
import { familyOccasions } from '#lib/server/occasions.ts';
import { itemCount, publicUser } from '#lib/server/views.ts';
import { sharedWithMe } from '#lib/server/share.ts';
import { localizeDefaultName } from '#lib/server/defaultNames.ts';
import { userPath } from '#lib/username.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login?next=/people');
	return {
		occasions: familyOccasions(locals.user.id, locals.lang, new Date(), 8),
		families: familiesOf(locals.user.id).map((f) => ({
			id: f.id,
			name: f.name,
			members: f.members.map((m) => ({ ...publicUser(m), role: m.role, itemCount: itemCount(m.id) }))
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
