import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from './db';
import { family, familyMember, familyRequest, user } from './db/schema';
import { alias } from 'drizzle-orm/sqlite-core';

export function createFamily(name: string, adminId: string) {
	return db.transaction(() => {
		const f = db.insert(family).values({ name }).returning().get();
		db.insert(familyMember).values({ familyId: f.id, userId: adminId, role: 'admin' }).run();
		return f;
	});
}

export function addMember(familyId: string, userId: string, role: 'admin' | 'member' = 'member') {
	db.insert(familyMember).values({ familyId, userId, role }).onConflictDoNothing().run();
}

export function membership(familyId: string, userId: string) {
	return db
		.select()
		.from(familyMember)
		.where(and(eq(familyMember.familyId, familyId), eq(familyMember.userId, userId)))
		.get();
}

/** Ids of everyone who shares at least one family with the user (including the user). */
export function peerIds(userId: string): Set<string> {
	const mine = db.select({ id: familyMember.familyId }).from(familyMember).where(eq(familyMember.userId, userId));
	const rows = db
		.selectDistinct({ id: familyMember.userId })
		.from(familyMember)
		.where(inArray(familyMember.familyId, mine))
		.all();
	return new Set([userId, ...rows.map((r) => r.id)]);
}

export function sharesFamily(a: string, b: string): boolean {
	if (a === b) return true;
	const aFamilies = db.select({ id: familyMember.familyId }).from(familyMember).where(eq(familyMember.userId, a));
	return !!db
		.select({ id: familyMember.familyId })
		.from(familyMember)
		.where(and(eq(familyMember.userId, b), inArray(familyMember.familyId, aFamilies)))
		.get();
}

/** The user's families with their members. */
export function familiesOf(userId: string) {
	const mine = db
		.select({ family, role: familyMember.role })
		.from(familyMember)
		.innerJoin(family, eq(family.id, familyMember.familyId))
		.where(eq(familyMember.userId, userId))
		.orderBy(asc(family.createdAt))
		.all();
	if (!mine.length) return [];
	const members = db
		.select({ familyId: familyMember.familyId, role: familyMember.role, user })
		.from(familyMember)
		.innerJoin(user, eq(user.id, familyMember.userId))
		.where(
			inArray(
				familyMember.familyId,
				mine.map((m) => m.family.id)
			)
		)
		.orderBy(asc(user.name))
		.all();
	return mine.map((m) => ({
		...m.family,
		role: m.role,
		members: members.filter((x) => x.familyId === m.family.id).map((x) => ({ ...x.user, role: x.role }))
	}));
}

export function renameFamily(familyId: string, userId: string, name: string) {
	if (membership(familyId, userId)?.role !== 'admin') return false;
	db.update(family).set({ name }).where(eq(family.id, familyId)).run();
	return true;
}

/** Leaves a family. The last member leaving deletes it; if the last admin leaves, the oldest member is promoted. */
export function leaveFamily(familyId: string, userId: string) {
	db.transaction(() => {
		db.delete(familyMember).where(and(eq(familyMember.familyId, familyId), eq(familyMember.userId, userId))).run();
		const rest = db
			.select()
			.from(familyMember)
			.where(eq(familyMember.familyId, familyId))
			.orderBy(asc(familyMember.joinedAt))
			.all();
		if (rest.length === 0) db.delete(family).where(eq(family.id, familyId)).run();
		else if (!rest.some((m) => m.role === 'admin'))
			db.update(familyMember)
				.set({ role: 'admin' })
				.where(and(eq(familyMember.familyId, familyId), eq(familyMember.userId, rest[0].userId)))
				.run();
	});
}

export function familyIdsOf(userId: string) {
	return db
		.select({ id: familyMember.familyId })
		.from(familyMember)
		.where(eq(familyMember.userId, userId))
		.all()
		.map((r) => r.id);
}


/**
 * People the user could suggest for one of their families: anyone they share another family
 * with who isn't in it yet. `pending` marks those already asked.
 */
export function suggestableFor(familyId: string, userId: string) {
	if (!membership(familyId, userId)) return [];
	const members = new Set(
		db.select({ id: familyMember.userId }).from(familyMember).where(eq(familyMember.familyId, familyId)).all().map((m) => m.id)
	);
	const ids = [...peerIds(userId)].filter((id) => id !== userId && !members.has(id));
	if (!ids.length) return [];
	const pending = new Set(
		db.select({ id: familyRequest.userId }).from(familyRequest).where(eq(familyRequest.familyId, familyId)).all().map((r) => r.id)
	);
	return db
		.select({ id: user.id, name: user.name, image: user.image })
		.from(user)
		.where(inArray(user.id, ids))
		.orderBy(asc(user.name))
		.all()
		.map((u) => ({ ...u, pending: pending.has(u.id) }));
}

/** Asks people the user already knows to join one of their families. They decide. */
export function suggestMembers(familyId: string, actorId: string, userIds: string[]) {
	const allowed = new Set(suggestableFor(familyId, actorId).filter((s) => !s.pending).map((s) => s.id));
	const rows = [...new Set(userIds)].filter((id) => allowed.has(id)).map((userId) => ({ familyId, userId, invitedById: actorId }));
	if (rows.length) db.insert(familyRequest).values(rows).onConflictDoNothing().run();
	return rows.length;
}

/** Families the user has been asked to join. */
export function familyRequestsFor(userId: string) {
	const inviter = alias(user, 'inviter');
	return db
		.select({ familyId: family.id, familyName: family.name, invitedBy: inviter.name, at: familyRequest.createdAt })
		.from(familyRequest)
		.innerJoin(family, eq(family.id, familyRequest.familyId))
		.leftJoin(inviter, eq(inviter.id, familyRequest.invitedById))
		.where(eq(familyRequest.userId, userId))
		.orderBy(asc(familyRequest.createdAt))
		.all();
}

export function answerFamilyRequest(userId: string, familyId: string, accept: boolean) {
	db.transaction(() => {
		const req = db
			.delete(familyRequest)
			.where(and(eq(familyRequest.familyId, familyId), eq(familyRequest.userId, userId)))
			.returning()
			.get();
		if (req && accept) addMember(familyId, userId);
	});
}

/** Joining through an invite link answers any open request for the same family. */
export function clearFamilyRequest(familyId: string, userId: string) {
	db.delete(familyRequest).where(and(eq(familyRequest.familyId, familyId), eq(familyRequest.userId, userId))).run();
}
