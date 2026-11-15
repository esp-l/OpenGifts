import { fail, redirect } from '@sveltejs/kit';
import {
	ReservationError,
	joinReservation,
	listMyGifts,
	listSeekingGifts,
	unreserve,
	updateReservation
} from '#lib/server/reservations.ts';
import { errMsg } from '#lib/server/i18n.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login?next=/gifts');
	const gifts = listMyGifts(locals.user).map((g) => ({
		reservationId: g.reservation.id,
		quantity: g.reservation.quantity,
		purchased: !!g.reservation.purchasedAt,
		anonymous: g.reservation.visibility === 'anonymous',
		seeking: g.reservation.seekingPartners,
		isReserver: g.reservation.reserverId === locals.user!.id,
		with: g.with.map((p) => p.name),
		removed: !!g.item.archivedAt,
		received: !!g.item.receivedAt,
		item: {
			id: g.item.id,
			title: g.item.title,
			url: g.item.url,
			imagePath: g.item.imagePath,
			priceMin: g.item.priceMin,
			priceMax: g.item.priceMax,
			currency: g.item.currency,
			kind: g.item.kind,
			unlimited: g.item.unlimited,
			quantity: g.item.quantity
		},
		wishlist: g.wishlist,
		owner: g.owner,
		owners: g.owners
	}));
	const seeking = listSeekingGifts(locals.user).map((g) => ({
		reservationId: g.reservation.id,
		note: g.reservation.note,
		people: g.people,
		item: {
			id: g.item.id,
			title: g.item.title,
			imagePath: g.item.imagePath,
			priceMin: g.item.priceMin,
			priceMax: g.item.priceMax,
			currency: g.item.currency,
			kind: g.item.kind
		},
		wishlist: g.wishlist,
		owner: g.owner,
		ownerNames: g.ownerNames
	}));
	return { gifts, seeking };
};

export const actions: Actions = {
	join: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		try {
			joinReservation(locals.user, String((await request.formData()).get('reservationId')));
		} catch (e) {
			if (e instanceof ReservationError) return fail(400, { message: errMsg(e) });
			throw e;
		}
	},

	update: async ({ locals, request }) => {
		if (!locals.user) redirect(303, '/login');
		const form = await request.formData();
		const id = String(form.get('reservationId'));
		try {
			if (form.get('cancel')) unreserve(locals.user, id);
			else updateReservation(locals.user, id, { purchased: form.get('purchased') === 'true' });
		} catch (e) {
			if (e instanceof ReservationError) return fail(400, { message: errMsg(e) });
			throw e;
		}
	}
};
