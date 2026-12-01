import { error, fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { errMsg, msg } from '#lib/server/i18n.ts';
import { userPath } from '#lib/username.ts';
import { and, eq, max } from 'drizzle-orm';
import { db } from '#lib/server/db/index.ts';
import { ITEM_KINDS, LAYOUTS, LIST_THEMES, TILE_SIZES, tier, wishlist, type Item, type Wishlist } from '#lib/server/db/schema.ts';
import { saveImageFromFile, saveImageFromUrl } from '#lib/server/images.ts';
import { createItem, getOwnedItem, removeItem, setTileSize, updateItem, type ItemInput } from '#lib/server/items.ts';
import {
	ReservationError,
	addPartner,
	claimImported,
	clearImported,
	joinReservation,
	reserve,
	unreserve,
	updateReservation
} from '#lib/server/reservations.ts';
import { buildWishlistView, canViewList } from '#lib/server/views.ts';
import { dismissImportNotice, getImportNotice } from '#lib/server/import/invited.ts';
import { localizeDefaultName } from '#lib/server/defaultNames.ts';
import { ReceivedError, giverCandidates, giversFromForm, markReceived } from '#lib/server/received.ts';
import { OwnerError, addCoOwner, chosenFamilyIds, coOwnerIds, isListOwner, removeCoOwner, setListAudience } from '#lib/server/owners.ts';
import { audienceChoices } from '#lib/server/share.ts';
import {
	createWishlist,
	ensureTiers,
	findUserByUsername,
	flattenTierOrder,
	getWishlist,
	listWishlists,
	makeDefault,
	updateWishlist
} from '#lib/server/wishlists.ts';
import { CURRENCIES, parsePrice } from '#lib/price.ts';
import { fontOptions, fontToStore } from '#lib/fonts.ts';
import { canUsePack, getPack } from '#lib/server/themepacks.ts';
import type { Actions, PageServerLoad } from './$types';

function resolve(params: { username: string; slug: string }) {
	const owner = findUserByUsername(params.username);
	if (!owner) error(404, msg('errors.personNotFound'));
	const list = getWishlist(owner.id, params.slug);
	if (!list) error(404, msg('errors.listNotFound'));
	return { owner, list };
}

export const load: PageServerLoad = ({ params, locals, url }) => {
	const { owner, list } = resolve(params);
	if (!canViewList(locals.user, list)) {
		if (!locals.user) redirect(303, `/login?next=${encodeURIComponent(url.pathname)}`);
		error(403, msg('errors.listFamilyOnly', { name: owner.name, first: owner.name.split(' ')[0] }));
	}
	// Only the person it was imported for, on that list. Counts wishes, never reservations.
	const notice = locals.user ? getImportNotice(locals.user.id) : null;
	const owns = !!locals.user && isListOwner(locals.user.id, list);
	return {
		...buildWishlistView(locals.user, owner, list),
		giverCandidates: owns ? giverCandidates(list) : null,
		/** For the owners' "Who can see it" settings. */
		sharing: owns ? { audience: list.audience, chosen: chosenFamilyIds(list.id), shareCode: list.shareCode, families: audienceChoices(list) } : null,
		importNotice: notice && !notice.failed && notice.listId === list.id && list.ownerId === locals.user!.id ? notice : null
	};
};

type Event = RequestEvent<{ username: string; slug: string }>;

/** The list settings' "Which families" choice; null when the form doesn't have it (one family). */
function parseAudience(form: FormData) {
	const audience = form.get('audience');
	if (audience !== 'all' && audience !== 'some') return null;
	return { audience: audience as 'all' | 'some', families: form.getAll('families').map(String) };
}

function applyAudience(list: Pick<Wishlist, 'id' | 'ownerId'>, a: { audience: 'all' | 'some'; families: string[] }) {
	try {
		setListAudience(list, a.audience, a.families);
	} catch (e) {
		if (e instanceof OwnerError) return fail(400, { message: errMsg(e) });
		throw e;
	}
	return null;
}

function requireOwner(event: Event) {
	const me = event.locals.user;
	if (!me) error(401, msg('errors.signInFirst'));
	const ctx = resolve(event.params);
	if (!isListOwner(me.id, ctx.list)) error(403, msg('errors.notYourList'));
	return { ...ctx, me };
}

/** Only the person who created the list (not co-owners). */
function requireCreator(event: Event) {
	const ctx = requireOwner(event);
	if (ctx.list.ownerId !== ctx.me.id) error(403, msg('errors.onlyCreator'));
	return ctx;
}

function requireViewer(event: Event) {
	const me = event.locals.user;
	if (!me) error(401, msg('errors.signInToReserve'));
	return me;
}

const text = (form: FormData, key: string, maxLen: number) => {
	const v = String(form.get(key) ?? '').trim();
	return v ? v.slice(0, maxLen) : null;
};

function parseDate(raw: FormDataEntryValue | null) {
	const v = String(raw ?? '').trim();
	return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

type ThemeKey = (typeof LIST_THEMES)[number];

/**
 * Theme, theme pack and font from the list settings form. `theme` is either a built-in theme
 * or "pack:<id>"; packs must belong to someone in the user's families.
 */
function parseLook(form: FormData, userId: string, fallback: ThemeKey) {
	const raw = String(form.get('theme') ?? '');
	let theme: ThemeKey = fallback;
	let themePackId: string | null = null;
	let packFont = null;
	if (raw.startsWith('pack:')) {
		themePackId = raw.slice(5);
		const pack = getPack(themePackId);
		if (!pack || !canUsePack(userId, themePackId)) return { error: msg('errors.packNoAccess') };
		packFont = pack.config.font;
	} else if ((LIST_THEMES as readonly string[]).includes(raw)) {
		theme = raw as ThemeKey;
	}
	const font = fontToStore(fontOptions(theme, packFont), String(form.get('font') ?? ''));
	return { theme, themePackId, font };
}

function parseUrl(raw: string | null) {
	if (!raw) return null;
	try {
		const u = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`);
		return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
	} catch {
		return null;
	}
}

async function resolveImage(form: FormData, existing?: Item): Promise<string | null | undefined> {
	const file = form.get('imageFile');
	if (file instanceof File && file.size > 0) return saveImageFromFile(file);
	const chosen = String(form.get('imageUrl') ?? '').trim();
	if (chosen === (existing?.imagePath ?? '')) return undefined; // unchanged
	if (!chosen) return null; // removed
	if (chosen.startsWith('/')) return undefined; // never adopt another item's local file
	return saveImageFromUrl(chosen);
}

export const actions: Actions = {
	saveItem: async (event) => {
		const { list } = requireOwner(event);
		const form = await event.request.formData();
		const id = text(form, 'id', 40);
		const existing = id ? getOwnedItem(id, list) : undefined;
		if (id && !existing) return fail(404, { message: msg('errors.itemNotFound') });

		const title = text(form, 'title', 200);
		if (!title) return fail(400, { message: msg('errors.wishNeedsName') });

		let priceMin = parsePrice(text(form, 'priceMin', 40));
		let priceMax = parsePrice(text(form, 'priceMax', 40));
		if (priceMin == null && priceMax != null) [priceMin, priceMax] = [priceMax, null];
		if (priceMin != null && priceMax != null && priceMax < priceMin) [priceMin, priceMax] = [priceMax, priceMin];
		if (priceMax === priceMin) priceMax = null;

		const currencyRaw = (text(form, 'currency', 3) ?? 'NOK').toUpperCase();
		const currency = (CURRENCIES as readonly string[]).includes(currencyRaw) ? currencyRaw : 'NOK';
		const quantity = Math.min(99, Math.max(1, Math.floor(Number(form.get('quantity')) || 1)));
		const kindRaw = String(form.get('kind'));
		const kind = (ITEM_KINDS as readonly string[]).includes(kindRaw) ? (kindRaw as (typeof ITEM_KINDS)[number]) : 'product';

		let imagePath: string | null | undefined;
		let imageWarning: string | null = null;
		try {
			imagePath = await resolveImage(form, existing);
		} catch (e) {
			imagePath = existing ? undefined : null;
			imageWarning = msg('errors.imageNotUsed', { reason: errMsg(e) });
		}

		const data: ItemInput = {
			title,
			description: text(form, 'description', 2000),
			url: parseUrl(text(form, 'url', 2000)),
			priceMin,
			priceMax,
			currency,
			quantity,
			kind,
			unlimited: form.get('unlimited') === 'on',
			reservable: form.get('reservable') === 'on',
			groupGift: form.get('groupGift') === 'on',
			// Only a price that came from the link can follow it.
			priceAutoUpdate: form.get('priceAutoUpdate') === 'on' && priceMin != null && !!parseUrl(text(form, 'url', 2000)),
			tierId: form.has('tierId') ? text(form, 'tierId', 40) : (existing?.tierId ?? null),
			...(imagePath !== undefined ? { imagePath } : {})
		};

		if (existing) await updateItem(list, existing, data);
		else createItem(list, data);
		return { saved: true, warning: imageWarning };
	},

	deleteItem: async (event) => {
		const { list } = requireOwner(event);
		const form = await event.request.formData();
		const existing = getOwnedItem(String(form.get('id')), list);
		if (existing) await removeItem(existing);
		return { deleted: true };
	},

	setTileSize: async (event) => {
		const { list } = requireOwner(event);
		const form = await event.request.formData();
		const existing = getOwnedItem(String(form.get('id')), list);
		const size = String(form.get('size'));
		if (existing && (TILE_SIZES as readonly string[]).includes(size)) setTileSize(existing, size as (typeof TILE_SIZES)[number]);
	},

	setLayout: async (event) => {
		const { list } = requireOwner(event);
		const layout = String((await event.request.formData()).get('layout'));
		if (!(LAYOUTS as readonly string[]).includes(layout)) return fail(400, { message: msg('errors.unknownLayout') });
		if (layout === 'tiers') ensureTiers(list.id, event.locals.lang);
		if (list.layout === 'tiers' && layout !== 'tiers') flattenTierOrder(list.id);
		db.update(wishlist)
			.set({ layout: layout as (typeof LAYOUTS)[number] })
			.where(eq(wishlist.id, list.id))
			.run();
	},

	updateList: async (event) => {
		const { list, owner, me } = requireOwner(event);
		const form = await event.request.formData();
		const title = text(form, 'title', 80);
		if (!title) return fail(400, { message: msg('errors.listNeedsName') });
		const look = parseLook(form, me.id, list.theme);
		if ('error' in look) return fail(400, { message: look.error });
		// Checked and saved first, so a refused family choice leaves the rest unsaved too.
		const audience = parseAudience(form);
		if (audience) {
			const res = applyAudience(list, audience);
			if (res) return res;
		}
		const updated = updateWishlist(list, {
			...look,
			eventDate: list.isDefault ? null : parseDate(form.get('eventDate')),
			// The default title is shown translated; saving it as shown isn't a rename (and mustn't change the link).
			title: title === localizeDefaultName(list.title) ? list.title : title,
			description: text(form, 'description', 500)
		});
		if (updated.slug !== list.slug) redirect(303, userPath(owner.username!, updated.slug));
	},

	createList: async (event) => {
		// A new list always belongs to whoever creates it, even from a shared list's page.
		const { me } = requireOwner(event);
		const form = await event.request.formData();
		const title = text(form, 'title', 80);
		if (!title) return fail(400, { message: msg('errors.listNeedsName') });
		const look = parseLook(form, me.id, 'enkel');
		if ('error' in look) return fail(400, { message: look.error });
		const audience = parseAudience(form);
		if (audience?.audience === 'some' && !audience.families.length) return fail(400, { message: msg('errors.chooseListFamily') });
		const created = createWishlist(me.id, {
			...look,
			title,
			description: text(form, 'description', 500),
			eventDate: parseDate(form.get('eventDate'))
		});
		if (audience) applyAudience(created, audience);
		redirect(303, userPath(me.username!, created.slug));
	},

	deleteList: async (event) => {
		const { list, owner } = requireCreator(event);
		const lists = listWishlists(owner.id);
		if (lists.length <= 1) return fail(400, { message: msg('errors.needOneList') });
		db.delete(wishlist).where(eq(wishlist.id, list.id)).run();
		if (list.isDefault) makeDefault(lists.find((l) => l.id !== list.id)!);
		redirect(303, userPath(owner.username!));
	},

	makeDefault: async (event) => {
		const { list } = requireCreator(event);
		if (coOwnerIds(list.id).length) return fail(400, { message: msg('errors.sharedCantBeDefault') });
		makeDefault(list);
	},

	addCoOwner: async (event) => {
		const { list, me } = requireOwner(event);
		const form = await event.request.formData();
		try {
			addCoOwner(list, me.id, String(form.get('userId')));
		} catch (e) {
			if (e instanceof OwnerError) return fail(400, { message: errMsg(e) });
			throw e;
		}
	},

	removeCoOwner: async (event) => {
		const { list, me } = requireOwner(event);
		const userId = String((await event.request.formData()).get('userId'));
		try {
			removeCoOwner(list, me.id, userId);
		} catch (e) {
			if (e instanceof OwnerError) return fail(400, { message: errMsg(e) });
			throw e;
		}
		if (userId === me.id) redirect(303, userPath(me.username!));
	},

	addTier: async (event) => {
		const { list } = requireOwner(event);
		const form = await event.request.formData();
		const [{ pos }] = db.select({ pos: max(tier.position) }).from(tier).where(eq(tier.wishlistId, list.id)).all();
		db.insert(tier)
			.values({
				wishlistId: list.id,
				name: text(form, 'name', 40) ?? msg('catalog.defaults.newTier'),
				emoji: text(form, 'emoji', 8) ?? '✨',
				position: (pos ?? -1) + 1
			})
			.run();
	},

	updateTier: async (event) => {
		const { list } = requireOwner(event);
		const form = await event.request.formData();
		const name = text(form, 'name', 40);
		if (!name) return fail(400, { message: msg('errors.tierNeedsName') });
		db.update(tier)
			.set({ name, emoji: text(form, 'emoji', 8) ?? '' })
			.where(and(eq(tier.id, String(form.get('id'))), eq(tier.wishlistId, list.id)))
			.run();
	},

	moveTier: async (event) => {
		const { list } = requireOwner(event);
		const form = await event.request.formData();
		const tiers = db.select().from(tier).where(eq(tier.wishlistId, list.id)).orderBy(tier.position).all();
		const i = tiers.findIndex((t) => t.id === form.get('id'));
		const j = i + (form.get('dir') === 'up' ? -1 : 1);
		if (i < 0 || j < 0 || j >= tiers.length) return;
		[tiers[i], tiers[j]] = [tiers[j], tiers[i]];
		db.transaction(() => tiers.forEach((t, n) => db.update(tier).set({ position: n }).where(eq(tier.id, t.id)).run()));
	},

	deleteTier: async (event) => {
		const { list } = requireOwner(event);
		const form = await event.request.formData();
		db.delete(tier)
			.where(and(eq(tier.id, String(form.get('id'))), eq(tier.wishlistId, list.id)))
			.run();
	},

	markReceived: async (event) => {
		const me = event.locals.user;
		if (!me) error(401, msg('errors.signInFirst'));
		const form = await event.request.formData();
		try {
			markReceived(me.id, String(form.get('itemId')), giversFromForm(form));
		} catch (e) {
			if (e instanceof ReceivedError) return fail(400, { message: errMsg(e) });
			throw e;
		}
		return { received: true };
	},

	dismissImportNotice: async (event) => {
		const me = event.locals.user;
		if (!me) error(401, msg('errors.signInFirst'));
		dismissImportNotice(me.id);
	},

	reserve: async (event) => {
		const me = requireViewer(event);
		const form = await event.request.formData();
		try {
			reserve(me, String(form.get('itemId')), {
				quantity: Number(form.get('quantity')) || 1,
				visibility: form.get('anonymous') === 'on' ? 'anonymous' : 'named',
				seeking: form.get('seeking') === 'on',
				note: text(form, 'note', 200)
			});
		} catch (e) {
			if (e instanceof ReservationError) return fail(400, { message: errMsg(e) });
			throw e;
		}
	},

	joinReservation: async (event) => {
		const me = requireViewer(event);
		const form = await event.request.formData();
		try {
			joinReservation(me, String(form.get('reservationId')));
		} catch (e) {
			if (e instanceof ReservationError) return fail(400, { message: errMsg(e) });
			throw e;
		}
	},

	addPartner: async (event) => {
		const me = requireViewer(event);
		const form = await event.request.formData();
		try {
			addPartner(me, String(form.get('reservationId')), String(form.get('userId')));
		} catch (e) {
			if (e instanceof ReservationError) return fail(400, { message: errMsg(e) });
			throw e;
		}
	},

	/** An imported reservation: "this was me" (claim) or "nobody here" (clear). */
	importedReservation: async (event) => {
		const me = requireViewer(event);
		const form = await event.request.formData();
		const id = String(form.get('reservationId'));
		try {
			if (form.get('clear')) clearImported(me, id);
			else claimImported(me, id);
		} catch (e) {
			if (e instanceof ReservationError) return fail(400, { message: errMsg(e) });
			throw e;
		}
	},

	updateReservation: async (event) => {
		const me = requireViewer(event);
		const form = await event.request.formData();
		try {
			if (form.get('cancel')) unreserve(me, String(form.get('reservationId')));
			else
				updateReservation(me, String(form.get('reservationId')), {
					...(form.has('visibility') ? { visibility: form.get('visibility') === 'anonymous' ? 'anonymous' : 'named' } : {}),
					...(form.has('purchased') ? { purchased: form.get('purchased') === 'true' } : {}),
					...(form.has('seeking') ? { seeking: form.get('seeking') === 'true' } : {}),
					...(form.has('note') ? { note: text(form, 'note', 200) } : {})
				});
		} catch (e) {
			if (e instanceof ReservationError) return fail(400, { message: errMsg(e) });
			throw e;
		}
	}
};
