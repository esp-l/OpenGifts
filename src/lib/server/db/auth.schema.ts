import { sql } from 'drizzle-orm';
import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';

// Mirrors the tables better-auth expects (core + username plugin + our additionalFields).
// Keep in sync with src/lib/server/auth.ts.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

export const user = sqliteTable('user', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: integer('email_verified', { mode: 'boolean' }).default(false).notNull(),
	image: text('image'),
	createdAt: integer('created_at', { mode: 'timestamp_ms' }).default(now).notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
		.default(now)
		.$onUpdate(() => new Date())
		.notNull(),
	username: text('username').unique(),
	displayUsername: text('display_username'),
	birthday: text('birthday'),
	location: text('location'),
	isAdmin: integer('is_admin', { mode: 'boolean' }).default(false),
	invitedById: text('invited_by_id'),
	/** For the "new since last time" bell. Not exposed to better-auth. */
	lastSeenUpdatesAt: integer('last_seen_updates_at', { mode: 'timestamp_ms' }),
	/** Preferred UI language ('en' | 'nb'); null = follow the device / site default. */
	language: text('language'),
	/**
	 * JSON (ImportNotice in import/invited.ts): a list imported for this person when they
	 * signed up, shown on the welcome page and their list until they've reviewed it.
	 */
	importNotice: text('import_notice'),
	/** Last time they used the site (updated at most twice a day); inactive accounts are deleted. */
	lastActiveAt: integer('last_active_at', { mode: 'timestamp_ms' }),
	/** When they chose who can see their lists (welcome step or the one-time question); null = ask. */
	sharingChosenAt: integer('sharing_chosen_at', { mode: 'timestamp_ms' })
});

export const session = sqliteTable(
	'session',
	{
		id: text('id').primaryKey(),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
		token: text('token').notNull().unique(),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).default(now).notNull(),
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
			.$onUpdate(() => new Date())
			.notNull(),
		ipAddress: text('ip_address'),
		userAgent: text('user_agent'),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' })
	},
	(table) => [index('session_userId_idx').on(table.userId)]
);

export const account = sqliteTable(
	'account',
	{
		id: text('id').primaryKey(),
		accountId: text('account_id').notNull(),
		providerId: text('provider_id').notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		accessToken: text('access_token'),
		refreshToken: text('refresh_token'),
		idToken: text('id_token'),
		accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp_ms' }),
		refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp_ms' }),
		scope: text('scope'),
		password: text('password'),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).default(now).notNull(),
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
			.$onUpdate(() => new Date())
			.notNull()
	},
	(table) => [index('account_userId_idx').on(table.userId)]
);

export const verification = sqliteTable(
	'verification',
	{
		id: text('id').primaryKey(),
		identifier: text('identifier').notNull(),
		value: text('value').notNull(),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).default(now).notNull(),
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
			.default(now)
			.$onUpdate(() => new Date())
			.notNull()
	},
	(table) => [index('verification_identifier_idx').on(table.identifier)]
);
