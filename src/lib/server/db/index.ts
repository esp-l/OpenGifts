import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { building } from '$app/env';
import { DATA_DIR, DATABASE_URL } from '$app/env/private';
import * as schema from './schema';

const file = DATABASE_URL ?? join(DATA_DIR, 'wishlist.db');
mkdirSync(dirname(file), { recursive: true });

const client = new Database(building ? ':memory:' : file);
client.pragma('journal_mode = WAL');
client.pragma('busy_timeout = 5000');

export const db = drizzle(client, { schema });

if (!building) {
	// Migrations that rebuild a table (drop + rename) must run with foreign keys off, or the
	// drop cascades into the rows that point at it. The pragma is ignored inside the
	// migrator's transaction, so it has to be switched off around it.
	client.pragma('foreign_keys = OFF');
	migrate(db, { migrationsFolder: join(process.cwd(), 'drizzle') });
	const broken = client.pragma('foreign_key_check') as unknown[];
	if (broken.length) throw new Error(`Database migration left ${broken.length} broken foreign keys`);
}
client.pragma('foreign_keys = ON');
