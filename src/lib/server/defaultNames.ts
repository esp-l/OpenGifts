/**
 * The default list title and tier names are stored in the language that was active when they
 * were created. As long as nobody has renamed them, show them in the viewer's language
 * instead, so switching language switches them too. Names someone chose are left alone.
 */
import { getRequestEvent } from '$app/server';
import { LANGUAGES, translator, type Lang } from '#lib/i18n/index.ts';

const KEYS = ['listTitle', 'tierDream', 'tierLove', 'tierNice', 'tierSmall', 'newTier'] as const;

/** Default name (in any language) → its message key. */
const byName = new Map(
	KEYS.flatMap((k) => LANGUAGES.map((l) => [translator(l)(`catalog.defaults.${k}`), k] as const))
);

function requestLang(): Lang {
	try {
		return getRequestEvent().locals.lang ?? 'en';
	} catch {
		return 'en';
	}
}

export function localizeDefaultName(name: string, lang: Lang = requestLang()): string {
	const key = byName.get(name);
	return key ? translator(lang)(`catalog.defaults.${key}`) : name;
}
