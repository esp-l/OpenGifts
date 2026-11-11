#!/usr/bin/env node
// Usage: node scripts/reset-password.mjs <username> [new-password]
// Sets a new password (random if not given) and signs the user out everywhere.
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { hashPassword } from 'better-auth/crypto';

const [username, given] = process.argv.slice(2);
if (!username) {
	console.error('Usage: node scripts/reset-password.mjs <username> [new-password]');
	process.exit(1);
}
const file = process.env.DATABASE_URL || join(process.env.DATA_DIR || './data', 'wishlist.db');
const db = new Database(file);
const user = db.prepare('select id, name from user where username = ?').get(username.toLowerCase());
if (!user) {
	console.error(`No user called "${username}" in ${file}`);
	process.exit(1);
}
const password = given || randomBytes(6).toString('base64url');
if (password.length < 8 && given) {
	console.error('Password must be at least 8 characters');
	process.exit(1);
}
const hash = await hashPassword(password);
const res = db
	.prepare(`update account set password = ?, updated_at = ? where user_id = ? and provider_id = 'credential'`)
	.run(hash, Date.now(), user.id);
if (res.changes === 0) {
	console.error('That user has no password login');
	process.exit(1);
}
db.prepare('delete from session where user_id = ?').run(user.id);
console.log(`New password for ${user.name} (${username}): ${password}`);
