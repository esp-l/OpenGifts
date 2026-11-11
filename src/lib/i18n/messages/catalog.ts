import { defineMessages } from '../core';

/** Names for fixed menus: wish kinds, list themes, fonts, decorations, default content. */
export default defineMessages({
	en: {
		kind: {
			product: 'Thing',
			experience: 'Experience',
			favour: 'Favour',
			other: 'Other',
			productPlaceholder: 'e.g. Raspberry Pi 5 8GB',
			experiencePlaceholder: 'e.g. Concert tickets, a spa day',
			favourPlaceholder: 'e.g. Babysitting one evening, help painting',
			otherPlaceholder: 'Anything at all'
		},
		theme: {
			enkel: 'Simple',
			enkelDesc: 'Calm and clean',
			jul: 'Christmas',
			julDesc: 'Green, red and snow',
			bursdag: 'Birthday',
			bursdagDesc: 'Colourful with confetti',
			bryllup: 'Wedding',
			bryllupDesc: 'Elegant and light',
			dap: 'Christening',
			dapDesc: 'Soft and light'
		},
		handwriting: 'handwriting',
		decoration: {
			none: 'None',
			snow: 'Snow',
			confetti: 'Confetti',
			bunting: 'Bunting',
			lights: 'String lights',
			hearts: 'Hearts',
			stars: 'Stars',
			line: 'Thin line'
		},
		defaults: {
			listTitle: 'Wishlist',
			tierDream: 'Dream gift',
			tierLove: 'Would love',
			tierNice: 'Nice to have',
			tierSmall: 'Stocking stuffers',
			newTier: 'New tier',
			familyOf: ({ name }: { name: string }) => `${name}'s family`
		}
	},
	nb: {
		kind: {
			product: 'Ting',
			experience: 'Opplevelse',
			favour: 'Tjeneste',
			other: 'Annet',
			productPlaceholder: 'f.eks. Raspberry Pi 5 8GB',
			experiencePlaceholder: 'f.eks. Konsertbilletter, en spa-dag',
			favourPlaceholder: 'f.eks. Barnevakt en kveld, hjelp til å male',
			otherPlaceholder: 'Hva som helst'
		},
		theme: {
			enkel: 'Enkel',
			enkelDesc: 'Rolig og ren',
			jul: 'Jul',
			julDesc: 'Grønt, rødt og snø',
			bursdag: 'Bursdag',
			bursdagDesc: 'Fargerikt med konfetti',
			bryllup: 'Bryllup',
			bryllupDesc: 'Elegant og lyst',
			dap: 'Dåp/Konfirmasjon',
			dapDesc: 'Mykt og lyst'
		},
		handwriting: 'håndskrift',
		decoration: {
			none: 'Ingen',
			snow: 'Snø',
			confetti: 'Konfetti',
			bunting: 'Flaggranke',
			lights: 'Lyslenke',
			hearts: 'Hjerter',
			stars: 'Stjerner',
			line: 'Tynn linje'
		},
		defaults: {
			listTitle: 'Ønskeliste',
			tierDream: 'Drømmegave',
			tierLove: 'Ønsker meg veldig',
			tierNice: 'Hadde vært fint',
			tierSmall: 'Småtteri',
			newTier: 'Nytt nivå',
			familyOf: ({ name }) => `Familien til ${name}`
		}
	}
});
