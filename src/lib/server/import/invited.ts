/**
 * Invites can carry a Wishlistr username: the inviter fills it in, and the list is imported
 * into the new member's own list as their account is created. They're then asked to review it.
 *
 * Privacy: the new member owns the list, so like any owner they must never learn what is
 * reserved. The notice only counts wishes; reservations come over silently (see run.ts).
 */
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { user, type Invite } from '../db/schema';
import { getDefaultWishlist } from '../wishlists';
import { importWishlistr } from './run';

export interface ImportNotice {
	/** The inviter's name. */
	by: string;
	source: 'wishlistr';
	username: string;
	listId: string | null;
	imported: number;
	/** What Wishlistr said the list holds, so the member can tell if something is missing. */
	expected: number | null;
	failed: boolean;
}

function saveNotice(userId: string, notice: ImportNotice) {
	db.update(user).set({ importNotice: JSON.stringify(notice) }).where(eq(user.id, userId)).run();
}

/** Runs the import an invite asked for. Never throws: a failed import must not block signing up. */
export async function importForNewMember(userId: string, inv: Pick<Invite, 'createdById' | 'wishlistrUser'>) {
	if (!inv.wishlistrUser) return null;
	const by = db.select({ name: user.name }).from(user).where(eq(user.id, inv.createdById)).get()?.name ?? '';
	const list = getDefaultWishlist(userId);
	const base = { by, source: 'wishlistr' as const, username: inv.wishlistrUser, listId: list?.id ?? null };
	let notice: ImportNotice;
	try {
		if (!list) throw new Error('no default list');
		const res = await importWishlistr(userId, {
			input: inv.wishlistrUser,
			indices: 'all',
			listId: list.id,
			fetchPrices: 'later',
			useAvatar: true
		});
		notice = { ...base, imported: res.imported, expected: res.expected, failed: false };
	} catch (e) {
		console.error('invite import failed', inv.wishlistrUser, e);
		notice = { ...base, imported: 0, expected: null, failed: true };
	}
	saveNotice(userId, notice);
	return notice;
}

export function getImportNotice(userId: string): ImportNotice | null {
	const raw = db.select({ n: user.importNotice }).from(user).where(eq(user.id, userId)).get()?.n;
	if (!raw) return null;
	try {
		return JSON.parse(raw) as ImportNotice;
	} catch {
		return null;
	}
}

/** "Looks good": the member has reviewed the imported list. */
export function dismissImportNotice(userId: string) {
	db.update(user).set({ importNotice: null }).where(eq(user.id, userId)).run();
}
