import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { user } from './auth.schema';
import { newId } from '../id';

export * from './auth.schema';

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;
const createdAt = () => integer('created_at', { mode: 'timestamp_ms' }).default(now).notNull();

export const LAYOUTS = ['grid', 'ranked', 'tiers', 'pinboard'] as const;
export type Layout = (typeof LAYOUTS)[number];

/** Which of the owners' families see a list: all of them, or only the ones in `list_family`. */
export const AUDIENCES = ['all', 'some'] as const;
export type Audience = (typeof AUDIENCES)[number];

export const TILE_SIZES = ['s', 'm', 'l'] as const;
export type TileSize = (typeof TILE_SIZES)[number];

export const RESERVATION_VISIBILITIES = ['named', 'anonymous'] as const;
export type ReservationVisibility = (typeof RESERVATION_VISIBILITIES)[number];

export const ITEM_KINDS = ['product', 'experience', 'favour', 'other'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const LIST_THEMES = ['enkel', 'jul', 'bursdag', 'bryllup', 'dap'] as const;
export type ListTheme = (typeof LIST_THEMES)[number];

export const INVITE_KINDS = ['join', 'new_family'] as const;
export type InviteKind = (typeof INVITE_KINDS)[number];

/** A group of people who can see each other's lists and reservations. */
export const family = sqliteTable('family', {
	id: text('id').primaryKey().$defaultFn(newId),
	name: text('name').notNull(),
	createdAt: createdAt()
});

export const familyMember = sqliteTable(
	'family_member',
	{
		familyId: text('family_id')
			.notNull()
			.references(() => family.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		role: text('role', { enum: ['admin', 'member'] }).notNull().default('member'),
		joinedAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.userId] }), index('family_member_user_idx').on(t.userId)]
);

/** Site-wide settings the admin edits on /admin (key/value, e.g. operator, welcome_en). */
export const siteSetting = sqliteTable('site_setting', {
	key: text('key').primaryKey(),
	value: text('value').notNull()
});

export const invite = sqliteTable('invite', {
	code: text('code').primaryKey(),
	kind: text('kind', { enum: INVITE_KINDS }).notNull().default('join'),
	/** Family the invitee joins (kind = join). */
	familyId: text('family_id').references(() => family.id, { onDelete: 'cascade' }),
	createdById: text('created_by_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	maxUses: integer('max_uses').notNull().default(1),
	/** Who the invite is for (e.g. "Dad"); fills in the name on the sign-up form. */
	forName: text('for_name'),
	/** A Wishlistr username whose list is imported for the new member when they sign up. */
	wishlistrUser: text('wishlistr_user'),
	uses: integer('uses').notNull().default(0),
	expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
	revokedAt: integer('revoked_at', { mode: 'timestamp_ms' }),
	createdAt: createdAt()
});

export const wishlist = sqliteTable(
	'wishlist',
	{
		id: text('id').primaryKey().$defaultFn(newId),
		ownerId: text('owner_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		slug: text('slug').notNull(),
		description: text('description'),
		isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
		layout: text('layout', { enum: LAYOUTS }).notNull().default('grid'),
		/** Which families see it; with 'some', only the families in `list_family` (none left = owners only). */
		audience: text('audience', { enum: AUDIENCES }).notNull().default('all'),
		/** Secret code of the list's share link (/s/<code>); null = sharing off. */
		shareCode: text('share_code').unique(),
		theme: text('theme', { enum: LIST_THEMES }).notNull().default('enkel'),
		/** Font choice within the theme (see src/lib/fonts.ts); null = the theme's own font. */
		font: text('font'),
		/** A user-made theme pack; overrides `theme`'s colours and decoration when set. */
		themePackId: text('theme_pack_id').references(() => themePack.id, { onDelete: 'set null' }),
		/** Optional occasion for non-default lists (`YYYY-MM-DD`). The default list follows birthday + julaften. */
		eventDate: text('event_date'),
		position: integer('position').notNull().default(0),
		createdAt: createdAt()
	},
	(t) => [index('wishlist_owner_idx').on(t.ownerId)]
);

/**
 * User-made list themes. `config` is JSON validated by parsePackConfig (src/lib/themepack.ts)
 * on every write and again on every read; it never holds CSS.
 */
export const themePack = sqliteTable(
	'theme_pack',
	{
		id: text('id').primaryKey().$defaultFn(newId),
		ownerId: text('owner_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		description: text('description'),
		config: text('config').notNull(),
		backgroundPath: text('background_path'),
		createdAt: createdAt(),
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).default(now).notNull()
	},
	(t) => [index('theme_pack_owner_idx').on(t.ownerId)]
);

/**
 * Co-owners of a list (e.g. a couple's wedding list). They have the same rights as the
 * owner, except deleting the list, and like the owner never see reservations.
 */
export const wishlistOwner = sqliteTable(
	'wishlist_owner',
	{
		wishlistId: text('wishlist_id')
			.notNull()
			.references(() => wishlist.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		addedAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.wishlistId, t.userId] }), index('wishlist_owner_user_idx').on(t.userId)]
);

export const tier = sqliteTable(
	'tier',
	{
		id: text('id').primaryKey().$defaultFn(newId),
		wishlistId: text('wishlist_id')
			.notNull()
			.references(() => wishlist.id, { onDelete: 'cascade' }),
		name: text('name').notNull(),
		emoji: text('emoji').notNull().default(''),
		position: integer('position').notNull().default(0)
	},
	(t) => [index('tier_wishlist_idx').on(t.wishlistId)]
);

export const item = sqliteTable(
	'item',
	{
		id: text('id').primaryKey().$defaultFn(newId),
		wishlistId: text('wishlist_id')
			.notNull()
			.references(() => wishlist.id, { onDelete: 'cascade' }),
		title: text('title').notNull(),
		description: text('description'),
		url: text('url'),
		imagePath: text('image_path'),
		/** Prices are stored in minor units (øre / cents). */
		priceMin: integer('price_min'),
		priceMax: integer('price_max'),
		currency: text('currency').notNull().default('NOK'),
		kind: text('kind', { enum: ITEM_KINDS }).notNull().default('product'),
		quantity: integer('quantity').notNull().default(1),
		/** "As many as you like": never shows as fully reserved. */
		unlimited: integer('unlimited', { mode: 'boolean' }).notNull().default(false),
		/** The owner hopes several people go in on it together ("fellesgave"). */
		groupGift: integer('group_gift', { mode: 'boolean' }).notNull().default(false),
		/** The price was read from `url` and is refreshed from it every night (see prices.ts). */
		priceAutoUpdate: integer('price_auto_update', { mode: 'boolean' }).notNull().default(false),
		priceCheckedAt: integer('price_checked_at', { mode: 'timestamp_ms' }),
		/** When false nobody can reserve it (e.g. "just ideas"). */
		reservable: integer('reservable', { mode: 'boolean' }).notNull().default(true),
		/** Fractional index key; compare with plain `<`, never localeCompare. */
		position: text('position').notNull(),
		tierId: text('tier_id').references(() => tier.id, { onDelete: 'set null' }),
		tileSize: text('tile_size', { enum: TILE_SIZES }).notNull().default('m'),
		/** Set when the owner deletes an item that someone had reserved. */
		archivedAt: integer('archived_at', { mode: 'timestamp_ms' }),
		/**
		 * The owner got it: it leaves the list for their private "Received" archive. Who it was
		 * from is whatever the owner enters (item_giver), never read from reservations.
		 */
		receivedAt: integer('received_at', { mode: 'timestamp_ms' }),
		createdAt: createdAt()
	},
	(t) => [index('item_wishlist_idx').on(t.wishlistId)]
);

export const reservation = sqliteTable(
	'reservation',
	{
		id: text('id').primaryKey().$defaultFn(newId),
		itemId: text('item_id')
			.notNull()
			.references(() => item.id, { onDelete: 'cascade' }),
		/** Null only for an imported reservation nobody has claimed yet (see `importedFrom`). */
		reserverId: text('reserver_id').references(() => user.id, { onDelete: 'cascade' }),
		quantity: integer('quantity').notNull().default(1),
		visibility: text('visibility', { enum: RESERVATION_VISIBILITIES }).notNull().default('named'),
		purchasedAt: integer('purchased_at', { mode: 'timestamp_ms' }),
		/** "Jeg vil gjerne dele denne gaven med noen": invites others to join. */
		seekingPartners: integer('seeking_partners', { mode: 'boolean' }).notNull().default(false),
		/** Shown to the family while seeking partners, e.g. "Deler gjerne på 3". */
		note: text('note'),
		/**
		 * Brought over by an import (e.g. 'wishlistr'). Starts without a reserver; anyone in the
		 * family can claim it as theirs or clear it. The name and comment stay for context.
		 */
		importedFrom: text('imported_from'),
		importedName: text('imported_name'),
		importedComment: text('imported_comment'),
		/** When it was imported. Unclaimed, the name and comment are cleared after a while (see retention.ts). */
		importedAt: integer('imported_at', { mode: 'timestamp_ms' }),
		createdAt: createdAt()
	},
	(t) => [index('reservation_item_idx').on(t.itemId), index('reservation_reserver_idx').on(t.reserverId)]
);

/** Who a received gift was from, as the recipient remembers it. A person here, or just a name. */
export const itemGiver = sqliteTable(
	'item_giver',
	{
		id: text('id').primaryKey().$defaultFn(newId),
		itemId: text('item_id')
			.notNull()
			.references(() => item.id, { onDelete: 'cascade' }),
		/** Set when it's someone with an account; the name is kept if they later leave. */
		userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
		name: text('name').notNull(),
		addedAt: createdAt()
	},
	(t) => [index('item_giver_item_idx').on(t.itemId)]
);

/** The families that see a list whose audience is 'some'. */
export const listFamily = sqliteTable(
	'list_family',
	{
		wishlistId: text('wishlist_id')
			.notNull()
			.references(() => wishlist.id, { onDelete: 'cascade' }),
		familyId: text('family_id')
			.notNull()
			.references(() => family.id, { onDelete: 'cascade' })
	},
	(t) => [primaryKey({ columns: [t.wishlistId, t.familyId] })]
);

/**
 * People outside the list's families who opened its share link. Access only counts while
 * `shareCode` matches the list's current code, so turning sharing off or making a new link
 * cuts everyone off.
 */
export const listShareAccess = sqliteTable(
	'list_share_access',
	{
		wishlistId: text('wishlist_id')
			.notNull()
			.references(() => wishlist.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		shareCode: text('share_code').notNull(),
		addedAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.wishlistId, t.userId] }), index('list_share_access_user_idx').on(t.userId)]
);

/**
 * Someone in a family suggested adding a person who already has an account. They join only
 * once they accept, since joining shows their lists to new people.
 */
export const familyRequest = sqliteTable(
	'family_request',
	{
		familyId: text('family_id')
			.notNull()
			.references(() => family.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		invitedById: text('invited_by_id').references(() => user.id, { onDelete: 'set null' }),
		createdAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.familyId, t.userId] }), index('family_request_user_idx').on(t.userId)]
);

/** Co-givers who share a reservation ("Reservert av Kari og Ola"). */
export const reservationPartner = sqliteTable(
	'reservation_partner',
	{
		reservationId: text('reservation_id')
			.notNull()
			.references(() => reservation.id, { onDelete: 'cascade' }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		addedAt: createdAt()
	},
	(t) => [primaryKey({ columns: [t.reservationId, t.userId] }), index('reservation_partner_user_idx').on(t.userId)]
);

/**
 * One-time links an admin makes so someone can choose a new password. Only a SHA-256 of the
 * token is stored, so the database alone can't be used to sign in. One link per person.
 */
export const passwordReset = sqliteTable('password_reset', {
	tokenHash: text('token_hash').primaryKey(),
	userId: text('user_id')
		.notNull()
		.unique()
		.references(() => user.id, { onDelete: 'cascade' }),
	createdById: text('created_by_id').references(() => user.id, { onDelete: 'set null' }),
	expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
	createdAt: createdAt()
});

export type User = typeof user.$inferSelect;
export type Wishlist = typeof wishlist.$inferSelect;
export type Tier = typeof tier.$inferSelect;
export type Item = typeof item.$inferSelect;
export type Reservation = typeof reservation.$inferSelect;
export type Invite = typeof invite.$inferSelect;
export type Family = typeof family.$inferSelect;
export type ThemePack = typeof themePack.$inferSelect;
