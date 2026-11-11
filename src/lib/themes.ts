/** Built-in list themes. Names: t(`catalog.theme.${key}`), descriptions: t(`catalog.theme.${key}Desc`). */
export const THEME_INFO = {
	enkel: { emoji: '🎁' },
	jul: { emoji: '🎄' },
	bursdag: { emoji: '🎂' },
	bryllup: { emoji: '💍' },
	dap: { emoji: '🕊️' }
} as const;

export type ThemeKey = keyof typeof THEME_INFO;
export const THEMES = Object.keys(THEME_INFO) as ThemeKey[];
