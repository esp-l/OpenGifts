/** Usernames appear in addresses (/u/åshild), so letters from any language are fine. */
export const USERNAME_RE = /^[\p{L}\p{N}_.-]{2,30}$/u;
/** Same rule for the <input pattern> attribute (browsers compile it with the `v` flag). */
export const USERNAME_PATTERN = '[\\p{L}\\p{N}_.\\-]{2,30}';

/** NFC so "å" typed on a Mac (a + ring) and on a PC end up as the same username. */
export function normalizeUsername(name: string): string {
	return name.trim().normalize('NFC').toLowerCase();
}

/** Path to a profile or list. Encoded, because redirects can't carry raw "å" in headers. */
export function userPath(username: string, slug?: string): string {
	return `/u/${encodeURIComponent(username)}${slug ? `/${encodeURIComponent(slug)}` : ''}`;
}
