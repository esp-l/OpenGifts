import { defineMessages } from '../core';

/** Theme pack validation (shared by editor and server). */
export default defineMessages({
	en: {
		badColor: ({ field }: { field: string }) => `${field}: must be a colour like #a1b2c3`,
		emoji: 'Icon: pick one emoji',
		font: 'Font: pick one of the fonts in the list',
		decoration: 'Decoration: pick one of the decorations in the list',
		opacity: 'Background picture: strength must be between 0 and 40%',
		accentLight: 'Main colour',
		accentDark: 'Main colour (dark mode)',
		glowLight: 'Background glow',
		glowDark: 'Background glow (dark mode)',
		warnAccentLight: 'The main colour is too light against the background. Pick a darker colour.',
		warnGlowLight: 'The glow is too dark; text becomes hard to read. Pick a lighter colour.'
	},
	nb: {
		badColor: ({ field }) => `${field}: må være en farge på formen #a1b2c3`,
		emoji: 'Ikon: velg én emoji',
		font: 'Skrift: velg en av skriftene i listen',
		decoration: 'Pynt: velg en av pyntene i listen',
		opacity: 'Bakgrunnsbilde: styrken må være mellom 0 og 40 %',
		accentLight: 'Hovedfarge',
		accentDark: 'Hovedfarge (mørk modus)',
		glowLight: 'Bakgrunnsglød',
		glowDark: 'Bakgrunnsglød (mørk modus)',
		warnAccentLight: 'Hovedfargen er for lys mot bakgrunnen. Velg en mørkere farge.',
		warnGlowLight: 'Gløden er for mørk; teksten blir vanskelig å lese. Velg en lysere farge.'
	}
});
