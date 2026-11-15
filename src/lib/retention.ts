/**
 * How long personal data is kept. Shared by the clean-up jobs and the privacy page, so the
 * page always states what actually happens.
 */

/** Accounts nobody has signed in to for this long are deleted, with everything in them. */
export const INACTIVE_YEARS = 5;

/** Admins see accounts this close to the cut-off on the admin page. */
export const INACTIVE_WARN_DAYS = 90;

/**
 * Names and comments that came with imported reservations belong to people who may not have
 * an account here. If nobody claims the reservation, they are cleared after this many days;
 * the reservation itself stays, so the gift is still held.
 */
export const IMPORTED_NAMES_DAYS = 180;

const DAY = 86_400_000;

export function inactiveCutoff(now: Date) {
	const d = new Date(now);
	d.setFullYear(d.getFullYear() - INACTIVE_YEARS);
	return d;
}

/** When an account last active at `lastActive` will be deleted. */
export function deletionDate(lastActive: Date) {
	const d = new Date(lastActive);
	d.setFullYear(d.getFullYear() + INACTIVE_YEARS);
	return d;
}

export function importedNamesCutoff(now: Date) {
	return new Date(now.getTime() - IMPORTED_NAMES_DAYS * DAY);
}

export function inactiveWarnFrom(now: Date) {
	return new Date(inactiveCutoff(now).getTime() + INACTIVE_WARN_DAYS * DAY);
}

/** Reservations older than this get a gentle "still on?" hint for the family. */
export const OLD_RESERVATION_DAYS = 365;

export function oldReservationCutoff(now: Date) {
	return new Date(now.getTime() - OLD_RESERVATION_DAYS * DAY);
}
