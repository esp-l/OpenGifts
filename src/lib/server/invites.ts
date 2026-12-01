import { randomBytes } from 'node:crypto';
import { and, count, desc, eq, isNull, lt, or, gt, sql } from 'drizzle-orm';
import { db } from './db';
import { family, invite, user, type InviteKind } from './db/schema';

export function userCount(): number {
	return db.select({ n: count() }).from(user).get()?.n ?? 0;
}

export function createInvite(
	createdById: string,
	opts: {
		kind: InviteKind;
		familyId: string | null;
		maxUses: number;
		expiresInDays: number | null;
		/** Who a personal invite is for; such an invite works once. */
		forName?: string | null;
		/** Imported for them on sign-up (personal invites only). */
		wishlistrUser?: string | null;
	}
) {
	const code = randomBytes(9).toString('base64url');
	return db
		.insert(invite)
		.values({
			code,
			createdById,
			kind: opts.kind,
			familyId: opts.kind === 'join' ? opts.familyId : null,
			maxUses: opts.forName || opts.wishlistrUser ? 1 : opts.maxUses,
			forName: opts.forName || null,
			wishlistrUser: opts.wishlistrUser || null,
			expiresAt: opts.expiresInDays ? new Date(Date.now() + opts.expiresInDays * 86_400_000) : null
		})
		.returning()
		.get();
}

function usableWhere(code: string) {
	return and(
		eq(invite.code, code),
		isNull(invite.revokedAt),
		lt(invite.uses, invite.maxUses),
		or(isNull(invite.expiresAt), gt(invite.expiresAt, new Date()))
	);
}

export function findUsableInvite(code: string) {
	return db.select().from(invite).where(usableWhere(code)).get();
}

/** Atomically takes one use of an invite. Returns false if it was not usable. */
export function claimInvite(code: string): boolean {
	const res = db
		.update(invite)
		.set({ uses: sql`${invite.uses} + 1` })
		.where(usableWhere(code))
		.run();
	return res.changes === 1;
}

export function releaseInvite(code: string) {
	db.update(invite).set({ uses: sql`max(${invite.uses} - 1, 0)` }).where(eq(invite.code, code)).run();
}

export function revokeInvite(code: string, userId: string) {
	db.update(invite)
		.set({ revokedAt: new Date() })
		.where(and(eq(invite.code, code), eq(invite.createdById, userId)))
		.run();
}

export function listInvites(userId: string) {
	return db
		.select({ invite, familyName: family.name })
		.from(invite)
		.leftJoin(family, eq(family.id, invite.familyId))
		.where(eq(invite.createdById, userId))
		// Same-second invites keep the order they were made in.
		.orderBy(desc(invite.createdAt), desc(sql`${invite}.rowid`))
		.all();
}

/** People who signed up through invites this user created. */
export function joinedThrough(userId: string) {
	return db.select({ name: user.name, username: user.username }).from(user).where(eq(user.invitedById, userId)).all();
}
