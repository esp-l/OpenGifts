import { db } from '#lib/server/db/index.ts';
import { sql } from 'drizzle-orm';

export const GET = () => {
	db.run(sql`select 1`);
	return new Response('ok');
};
