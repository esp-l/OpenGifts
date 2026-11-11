import { inArray, isNotNull } from 'drizzle-orm';
import { userPath } from '#lib/username.ts';
import { db } from './db';
import { user, wishlist, type User, type Wishlist } from './db/schema';
import { peerIds } from './families';
import { isListOwner, ownerUsers, sharesFamilyWithOwners } from './owners';
import { joinNames } from '#lib/dates.ts';
import type { Lang } from '#lib/i18n/index.ts';
import { birthdayOccasion, christmasOccasion, eventOccasion, groupByDate, type OccasionGroup } from '#lib/occasions.ts';

const who = (u: User) => ({ name: u.name, username: u.username ?? u.id, image: u.image, birthday: u.birthday });

/** Countdown for one list: the default list follows the owner's birthday and julaften, others their own date. */
export function listOccasions(owner: User, list: Wishlist, today = new Date()): OccasionGroup[] {
	if (list.isDefault) {
		return groupByDate([birthdayOccasion(who(owner), today), christmasOccasion(today)]);
	}
	return groupByDate([eventOccasion(list, who(owner), today)]);
}

/** Everything coming up across all of the user's families, soonest first. */
export function familyOccasions(userId: string, lang: Lang, today = new Date(), limit = 6): OccasionGroup[] {
	const ids = [...peerIds(userId)];
	const people = db.select().from(user).where(inArray(user.id, ids)).all();
	const byId = new Map(people.map((p) => [p.id, p]));
	// Dated lists the user owns, co-owns, or can see through any owner's family.
	const lists = db
		.select()
		.from(wishlist)
		.where(isNotNull(wishlist.eventDate))
		.all()
		.filter((l) => isListOwner(userId, l) || sharesFamilyWithOwners(userId, l));

	return groupByDate([
		christmasOccasion(today),
		...people.map((p) => {
			const o = birthdayOccasion(who(p), today, userPath(p.username ?? p.id));
			if (o && p.id === userId) o.isYou = true;
			return o;
		}),
		...lists
			.filter((l) => !l.isDefault)
			.map((l) => {
				const owners = ownerUsers(l);
				const creator = byId.get(l.ownerId) ?? owners[0];
				const o = eventOccasion(
					l,
					{ name: joinNames(owners.map((x) => x.name), lang), username: creator.username ?? creator.id, image: creator.image },
					today,
					userPath(creator.username ?? creator.id, l.slug)
				);
				if (o && isListOwner(userId, l)) o.isYou = true;
				return o;
			})
	]).slice(0, limit);
}
