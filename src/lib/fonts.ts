import type { ThemeKey } from './themes';

/**
 * Fonts a list can use. `display` is for headings; `body` (when set) also restyles the
 * running text on the list page, which suits plain reading fonts but not decorative ones.
 */
export const FONT_INFO = {
	nunito: { label: 'Nunito', display: "'Nunito Variable', ui-rounded, system-ui, sans-serif", body: true },
	opensans: { label: 'Open Sans', display: "'Open Sans Variable', system-ui, sans-serif", body: true },
	lora: { label: 'Lora', display: "'Lora Variable', Georgia, serif", body: true },
	quicksand: { label: 'Quicksand', display: "'Quicksand Variable', system-ui, sans-serif", body: true },
	fredoka: { label: 'Fredoka', display: "'Fredoka Variable', ui-rounded, sans-serif", body: false },
	cormorant: { label: 'Cormorant', display: "'Cormorant Garamond Variable', Georgia, serif", body: false },
	caveat: { label: 'Caveat', display: "'Caveat Variable', cursive", body: false },
	christmas: { label: 'Mountains of Christmas', display: "'Mountains of Christmas', serif", body: false }
} as const;

export type FontKey = keyof typeof FONT_INFO;

/** First entry is the theme's own font (stored as null). Open Sans is offered everywhere. */
export const THEME_FONTS: Record<ThemeKey, FontKey[]> = {
	enkel: ['nunito', 'opensans', 'lora', 'quicksand', 'caveat'],
	jul: ['christmas', 'opensans', 'lora', 'fredoka', 'caveat'],
	bursdag: ['fredoka', 'opensans', 'nunito', 'caveat'],
	bryllup: ['cormorant', 'opensans', 'lora', 'caveat'],
	dap: ['quicksand', 'opensans', 'cormorant', 'lora']
};

/** Fonts offered for a list: its theme's set, or for a theme pack the pack's font first and then all others. */
export function fontOptions(theme: ThemeKey, packFont?: FontKey | null): FontKey[] {
	if (packFont) return [packFont, ...(Object.keys(FONT_INFO) as FontKey[]).filter((f) => f !== packFont)];
	return THEME_FONTS[theme] ?? THEME_FONTS.enkel;
}

/** The font a list actually uses, falling back to the default if the choice isn't offered. */
export function resolveFont(options: FontKey[], font: string | null | undefined): FontKey {
	return font && (options as string[]).includes(font) ? (font as FontKey) : options[0];
}

/** Value to store: null for the default, so changing theme later picks the new theme's own font. */
export function fontToStore(options: FontKey[], font: string | null | undefined): FontKey | null {
	const resolved = resolveFont(options, font);
	return resolved === options[0] ? null : resolved;
}
