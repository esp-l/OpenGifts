import { getContext, setContext } from 'svelte';
import { translator, type Lang, type T } from './index';

const KEY = Symbol('i18n');

/** Called once in the root layout with a getter for the current language. */
export function provideI18n(getLang: () => Lang) {
	setContext(KEY, {
		get lang() {
			return getLang();
		}
	});
}

/**
 * In components: `const { t } = useI18n()`, then `{t('nav.myLists')}`. `t` reads the language
 * on every call, so text updates as soon as the language changes.
 */
export function useI18n(): { readonly lang: Lang; t: T } {
	const ctx = getContext<{ lang: Lang }>(KEY);
	return {
		get lang() {
			return ctx.lang;
		},
		t: (key, params) => translator(ctx.lang)(key, params)
	};
}
