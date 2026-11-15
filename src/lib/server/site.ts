import { asc, eq } from 'drizzle-orm';
import { db } from './db';
import { siteSetting, user } from './db/schema';
import type { Lang } from '#lib/i18n/index.ts';

export interface SiteSettings {
	/** Who runs this instance ("This site is run by …"). */
	operator: string | null;
	/** Optional personal welcome message per language. */
	welcome: Record<Lang, string | null>;
	/** Set once the admin has saved the setup page. */
	configured: boolean;
}

const KEYS = ['operator', 'welcome_en', 'welcome_nb', 'configured_at'] as const;

export function getSiteSettings(): SiteSettings {
	const rows = new Map(
		db
			.select()
			.from(siteSetting)
			.all()
			.map((r) => [r.key, r.value])
	);
	return {
		operator: rows.get('operator') || null,
		welcome: { en: rows.get('welcome_en') || null, nb: rows.get('welcome_nb') || null },
		configured: rows.has('configured_at')
	};
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim().slice(0, max) : '');

export function saveSiteSettings(input: { operator: unknown; welcomeEn: unknown; welcomeNb: unknown }) {
	const values: Record<(typeof KEYS)[number], string> = {
		operator: clean(input.operator, 80),
		welcome_en: clean(input.welcomeEn, 1000),
		welcome_nb: clean(input.welcomeNb, 1000),
		configured_at: String(Date.now())
	};
	db.transaction(() => {
		for (const key of KEYS) {
			db.delete(siteSetting).where(eq(siteSetting.key, key)).run();
			if (values[key]) db.insert(siteSetting).values({ key, value: values[key] }).run();
		}
	});
}

/** Everyone with an account, for the admin page. Site admins can make others admins. */
export function listUsersForAdmin() {
	return db
		.select({ id: user.id, name: user.name, username: user.username, image: user.image, isAdmin: user.isAdmin })
		.from(user)
		.orderBy(asc(user.name))
		.all()
		.map((u) => ({ ...u, isAdmin: !!u.isAdmin }));
}

/** Grants or removes site admin. Nobody can remove their own, so there's always one admin left. */
export function setSiteAdmin(actorId: string, userId: string, isAdmin: boolean) {
	if (actorId === userId) return false;
	return db.update(user).set({ isAdmin }).where(eq(user.id, userId)).run().changes > 0;
}
