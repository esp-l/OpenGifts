import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { user } from '#lib/server/db/schema.ts';
import type { RequestHandler } from './$types';

/** The person has answered "who can see your wishlists" (welcome step or the one-time question). */
export const POST: RequestHandler = ({ locals }) => {
	if (!locals.user) error(401);
	db.update(user).set({ sharingChosenAt: new Date() }).where(eq(user.id, locals.user.id)).run();
	return new Response(null, { status: 204 });
};
