/**
 * Reads a public wishlistr.com wishlist.
 *
 * Each wish links to wishlistr's own /dp/<id>/ page, which redirects through an affiliate
 * service before reaching the shop. The direct shop URL is in the link's `title` attribute,
 * so that is used; for items without it the /dp/ redirect is followed one step and the shop
 * URL is unwrapped from the affiliate link. Tags are ignored on purpose.
 *
 * Lists with reserving switched on show every visitor who reserved each item and their
 * comment. Those are read too, so the family's reservations survive the move; the importer
 * never shows them to the person importing (see run.ts).
 */
import * as cheerio from 'cheerio';
import { AppError } from '#lib/i18n/index.ts';
import { FetchError, guardedFetch } from '../scrape/fetch';
import { decodeHtml } from '../scrape/extract';

const BASE = 'https://www.wishlistr.com';

export interface WishlistrItem {
	title: string;
	description: string | null;
	imageUrl: string | null;
	url: string | null;
	reservation: WishlistrReservation | null;
}

export interface WishlistrReservation {
	name: string | null;
	comment: string | null;
	reservedAt: Date | null;
}

export interface WishlistrList {
	username: string;
	name: string | null;
	avatarUrl: string | null;
	listTitle: string | null;
	/** What wishlistr says the count is, to spot items we couldn't read. */
	expectedCount: number | null;
	items: WishlistrItem[];
}

export class WishlistrError extends AppError {}

/** Accepts "kari", "@kari", "wishlistr.com/kari" or any wishlistr URL for the user. */
export function parseWishlistrInput(input: string): string {
	const raw = input.trim();
	if (!raw) throw new WishlistrError('errors.wishlistrEmpty');
	if (/^@?[\w.-]{2,40}$/.test(raw) && !raw.includes('.com')) return raw.replace(/^@/, '').toLowerCase();

	let url: URL;
	try {
		url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`);
	} catch {
		throw new WishlistrError('errors.wishlistrNotLink');
	}
	if (!/(^|\.)wishlistr\.com$/i.test(url.hostname)) throw new WishlistrError('errors.wishlistrWrongSite');
	const parts = url.pathname.split('/').filter(Boolean);
	// /kari/, /profile/kari/, /kari/tag/x/, /reserve/kari/...
	const skip = new Set(['profile', 'reserve', 'rss', 'following', 'followers']);
	const name = parts.find((p) => !skip.has(p.toLowerCase()));
	if (!name || !/^[\w.-]{2,40}$/.test(name)) throw new WishlistrError('errors.wishlistrNoUser');
	return name.toLowerCase();
}

function absolute(src: string | undefined): string | null {
	if (!src) return null;
	try {
		const u = new URL(src.trim(), BASE);
		return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
	} catch {
		return null;
	}
}

const clean = (s: string | undefined | null) => {
	const t = (s ?? '').replace(/\s+/g, ' ').trim();
	return t || null;
};

/** Pulls the real destination out of affiliate/redirect wrappers (skimresources, awin, …). */
export function unwrapRedirect(raw: string | null): string | null {
	let url = raw;
	for (let i = 0; url && i < 4; i++) {
		let u: URL;
		try {
			u = new URL(url);
		} catch {
			return null;
		}
		const inner = ['url', 'u', 'ued', 'murl', 'dest', 'destination', 'target', 'redirect', 'r']
			.map((k) => u.searchParams.get(k))
			.find((v) => v && /^https?:\/\//i.test(v));
		if (!inner) break;
		url = inner;
	}
	if (!url) return null;
	try {
		return /(^|\.)wishlistr\.com$/i.test(new URL(url).hostname) ? null : url;
	} catch {
		return null;
	}
}

/** "Reserved on Oct 19, 2026 by …" → noon UTC that day, so it's the same date everywhere. */
function parseReservedDate(heading: string | null): Date | null {
	const date = heading?.match(/\bon\s+([A-Za-z]{3,9} \d{1,2}, \d{4})/)?.[1];
	const d = date ? new Date(`${date} 12:00 UTC`) : null;
	return d && !Number.isNaN(d.getTime()) ? d : null;
}

/** Parses a wishlistr profile page. Pure, so it can be tested with saved HTML. */
export function parseWishlistrPage(html: string, username: string): WishlistrList & { pendingLinks: Map<number, string> } {
	const $ = cheerio.load(html);
	const pendingLinks = new Map<number, string>();
	const items: WishlistrItem[] = [];

	$('ul#wishlist > li').each((_, li) => {
		const el = $(li);
		const title = clean(el.find('.info h3').first().text());
		if (!title) return;
		const link = el.find('.item-link a').first();
		const direct = link.attr('title');
		let url = direct && /^https?:\/\//i.test(direct) ? unwrapRedirect(direct) : null;
		if (!url) {
			const href = absolute(link.attr('href'));
			if (href && /(^|\.)wishlistr\.com$/i.test(new URL(href).hostname)) pendingLinks.set(items.length, href);
			else url = unwrapRedirect(href);
		}
		// "Reserved on Oct 19, 2026 by <strong>Elise</strong>" plus an optional comment.
		const reserved = el.children('.reserved').first();
		const note = reserved.find('.note h5').first();
		items.push({
			title,
			// Only the description paragraph; tags live in their own div and are skipped.
			description: clean(el.find('.info > p').first().text()),
			imageUrl: absolute(el.find('.image img').first().attr('src')),
			url,
			reservation: reserved.length
				? {
						name: clean(note.find('strong').first().text())?.slice(0, 100) ?? null,
						comment: clean(reserved.find('.note .comment').first().text())?.slice(0, 500) ?? null,
						reservedAt: parseReservedDate(clean(note.text()))
					}
				: null
		});
	});

	const count = Number(clean($('#itemCount').first().text()));
	return {
		username,
		name: clean($('.profile-header h2').first().text()),
		avatarUrl: absolute($('.profile-header .avatar img').first().attr('src')),
		listTitle: clean($('#wishlist-title').first().text()),
		expectedCount: Number.isFinite(count) && count > 0 ? count : null,
		items,
		pendingLinks
	};
}

/** Follows one /dp/ redirect (without visiting the shop) and unwraps the affiliate link. */
async function resolveDpLink(dpUrl: string): Promise<string | null> {
	try {
		const res = await fetch(dpUrl, { redirect: 'manual', signal: AbortSignal.timeout(6000) });
		await res.body?.cancel();
		return unwrapRedirect(res.headers.get('location'));
	} catch {
		return null;
	}
}

export async function fetchWishlistr(input: string): Promise<WishlistrList> {
	const username = parseWishlistrInput(input);
	let res;
	try {
		res = await guardedFetch(`${BASE}/${encodeURIComponent(username)}/`);
	} catch (e) {
		throw e instanceof FetchError ? new WishlistrError('errors.wishlistrFetch', { reason: e.key }) : new WishlistrError('errors.wishlistrNoContact');
	}
	if (/404/.test(new URL(res.url).pathname)) throw new WishlistrError('errors.wishlistrUnknown', { name: username });

	const page = parseWishlistrPage(decodeHtml(res.body, res.contentType), username);
	if (!page.name && page.items.length === 0) throw new WishlistrError('errors.wishlistrNoList');

	await Promise.all(
		[...page.pendingLinks].map(async ([i, dp]) => {
			page.items[i].url = await resolveDpLink(dp);
		})
	);
	const { pendingLinks: _, ...list } = page;
	return list;
}
