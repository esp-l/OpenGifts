import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import { familyOccasions } from '#lib/server/occasions.ts';
import { getUpdates } from '#lib/server/updates.ts';
import { listWishlists } from '#lib/server/wishlists.ts';
import { localizeDefaultName } from '#lib/server/defaultNames.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, url }) => {
	const u = locals.user;
	const lang = locals.lang;
	if (!u) return { lang, me: null, updates: null, nextOccasion: null, sharingQuestion: null };
	return {
		lang,
		me: { id: u.id, name: u.name, username: u.username ?? u.id, image: u.image ?? null, isAdmin: !!u.isAdmin },
		updates: getUpdates(u.id),
		nextOccasion: familyOccasions(u.id, lang, new Date(), 1)[0] ?? null,
		sharingQuestion: sharingQuestion(u.id, url.pathname)
	};
};

/**
 * People who haven't said who can see their lists (accounts from before share links) are
 * asked once, in a popup. New accounts answer on the welcome page instead.
 */
function sharingQuestion(userId: string, path: string) {
	if (path.startsWith('/welcome') || path.startsWith('/admin')) return null;
	const chosen = db.select({ at: user.sharingChosenAt }).from(user).where(eq(user.id, userId)).get()?.at;
	if (chosen) return null;
	return listWishlists(userId).map((l) => ({ id: l.id, title: localizeDefaultName(l.title), shareCode: l.shareCode }));
}
