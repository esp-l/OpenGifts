import { getRequestEvent } from '$app/server';
import { errorText, translator, type MessageKey, type Params } from '#lib/i18n/index.ts';

/** Translates in the current request's language (for load functions and form actions). */
export function msg(key: MessageKey, params?: Params): string {
	return translator(getRequestEvent().locals.lang)(key, params);
}

/** User-facing text for a caught error in the current request's language. */
export function errMsg(e: unknown): string {
	return errorText(e, getRequestEvent().locals.lang);
}
