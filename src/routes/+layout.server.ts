import { familyOccasions } from '#lib/server/occasions.ts';
import { getUpdates } from '#lib/server/updates.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => {
	const u = locals.user;
	const lang = locals.lang;
	if (!u) return { lang, me: null, updates: null, nextOccasion: null };
	return {
		lang,
		me: { id: u.id, name: u.name, username: u.username ?? u.id, image: u.image ?? null, isAdmin: !!u.isAdmin },
		updates: getUpdates(u.id),
		nextOccasion: familyOccasions(u.id, lang, new Date(), 1)[0] ?? null
	};
};
