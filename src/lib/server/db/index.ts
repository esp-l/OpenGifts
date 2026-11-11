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
client.pragma('foreign_keys = ON');
client.pragma('busy_timeout = 5000');

export const db = drizzle(client, { schema });

if (!building) {
	migrate(db, { migrationsFolder: join(process.cwd(), 'drizzle') });
}
