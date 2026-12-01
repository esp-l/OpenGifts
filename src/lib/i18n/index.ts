import { LANGUAGES, LANGUAGE_NAMES, LOCALES, isLang, lookup, type Lang, type Params, type Paths } from './core';
import admin from './messages/admin';
import auth from './messages/auth';
import catalog from './messages/catalog';
import errors from './messages/errors';
import importer from './messages/importer';
import invite from './messages/invite';
import item from './messages/item';
import list from './messages/list';
import listSettings from './messages/listSettings';
import nav from './messages/nav';
import occasion from './messages/occasion';
import pack from './messages/pack';
import packs from './messages/packs';
import pages from './messages/pages';
import preview from './messages/preview';
import privacy from './messages/privacy';
import received from './messages/received';
import reserve from './messages/reserve';
import settings from './messages/settings';
import share from './messages/share';
import time from './messages/time';
import welcome from './messages/welcome';

export { LANGUAGES, LANGUAGE_NAMES, LOCALES, isLang, type Lang, type Params };

const areas = { admin, auth, catalog, errors, importer, invite, item, list, listSettings, nav, occasion, pack, packs, pages, preview, privacy, received, reserve, settings, share, time, welcome };
type Areas = typeof areas;
type EnTree = { [K in keyof Areas]: Areas[K]['en'] };

function pick(lang: Lang) {
	return Object.fromEntries(Object.entries(areas).map(([k, v]) => [k, v[lang]])) as unknown as EnTree;
}
const messages: Record<Lang, EnTree> = { en: pick('en'), nb: pick('nb') };

export type MessageKey = Paths<EnTree>;
export type T = (key: MessageKey, params?: Params) => string;

export function translator(lang: Lang): T {
	return (key, params) => lookup(messages[lang] as never, key, params);
}

/** An error whose message is a translation key, translated where it's shown to the user. */
export class AppError extends Error {
	constructor(
		public key: MessageKey,
		public params?: Params
	) {
		super(key);
	}
}

/** Text for any thrown value: AppErrors are translated, anything else becomes a generic message. */
export function errorText(e: unknown, lang: Lang): string {
	const t = translator(lang);
	if (!(e instanceof AppError)) return t('errors.generic');
	// A parameter can itself be a key (e.g. the reason behind a failed fetch).
	const params = e.params && Object.fromEntries(Object.entries(e.params).map(([k, v]) => [k, typeof v === 'string' && v.startsWith('errors.') ? t(v as MessageKey) : v]));
	return t(e.key, params);
}
