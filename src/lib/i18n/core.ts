/**
 * Small typed i18n. Messages live per area in ./messages/*.ts with English and Norwegian side
 * by side; the Norwegian object must have exactly the same shape as the English one, so a
 * missing translation is a type error. Values are strings with {param} placeholders, or
 * functions for plurals and grammar that need logic.
 */
export const LANGUAGES = ['en', 'nb'] as const;
export type Lang = (typeof LANGUAGES)[number];

export const LANGUAGE_NAMES: Record<Lang, string> = { en: 'English', nb: 'Norsk' };
/** Locale used for numbers, prices and dates. */
export const LOCALES: Record<Lang, string> = { en: 'en-GB', nb: 'nb-NO' };

export type Params = Record<string, string | number>;
type Leaf = string | ((p: never) => string);
export type MessageTree = { [k: string]: Leaf | MessageTree };

/** Same keys as T; strings stay strings, functions keep their parameter types. */
export type Shape<T> = {
	[K in keyof T]: T[K] extends (p: infer P) => string ? (p: P) => string : T[K] extends string ? string : Shape<T[K]>;
};

export function defineMessages<T extends MessageTree>(m: { en: T; nb: Shape<T> }) {
	return m;
}

export function isLang(v: unknown): v is Lang {
	return typeof v === 'string' && (LANGUAGES as readonly string[]).includes(v);
}

/** Dot paths to every leaf of a message tree, e.g. "nav.myLists". */
export type Paths<T> = {
	[K in keyof T & string]: T[K] extends MessageTree ? `${K}.${Paths<T[K]>}` : K;
}[keyof T & string];

export function lookup(tree: MessageTree, key: string, params?: Params): string {
	let node: Leaf | MessageTree | undefined = tree;
	for (const part of key.split('.')) node = node && typeof node === 'object' ? (node as MessageTree)[part] : undefined;
	if (typeof node === 'function') return (node as (p: Params | undefined) => string)(params);
	if (typeof node !== 'string') return key; // missing: show the key rather than crash
	return params ? node.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m)) : node;
}
