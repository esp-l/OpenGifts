import { defineMessages } from '../core';

export default defineMessages({
	en: {
		imported: ({ n, prices, avatar }: { n: number; prices: number; avatar?: number }) =>
			`Imported ${n} ${n === 1 ? 'wish' : 'wishes'}${prices ? `, ${prices} with a price` : ''}${avatar ? ' and your profile picture' : ''}.`,
		seeList: 'See the list',
		inputLabel: 'Wishlistr username or link',
		inputPlaceholder: 'Username, or a link like wishlistr.com/username',
		fetch: 'Fetch list',
		wishes: ({ n }: { n: number }) => `${n} ${n === 1 ? 'wish' : 'wishes'}`,
		isThisYou: 'Is this your list? Choose which wishes to bring along.',
		partial: ({ expected, read }: { expected: number; read: number }) => `Wishlistr says there are ${expected} wishes, but only ${read} could be read.`,
		noLink: 'No link',
		alreadyHave: 'You already have this',
		putIn: 'Put the wishes in',
		sharedList: 'shared',
		fetchPrices: 'Try to fetch prices from the shop links',
		fetchPricesHint: 'Takes a bit longer. Some shops block this.',
		useAvatar: 'Use the profile picture from wishlistr',
		noTags: "Tags from wishlistr aren't brought along, and links go straight to the shop.",
		importingPrices: 'Importing and fetching prices …',
		importing: 'Importing …',
		importN: ({ n }: { n: number }) => `Import ${n} ${n === 1 ? 'wish' : 'wishes'}`,
		cancel: 'Cancel',
		title: 'Import from Wishlistr',
		intro: 'Bring your wishes over from wishlistr.com. You see the list before anything is imported.'
	},
	nb: {
		imported: ({ n, prices, avatar }) =>
			`Importerte ${n} ${n === 1 ? 'ønske' : 'ønsker'}${prices ? `, ${prices} med pris` : ''}${avatar ? ' og profilbildet ditt' : ''}.`,
		seeList: 'Se listen',
		inputLabel: 'Wishlistr-brukernavn eller lenke',
		inputPlaceholder: 'Brukernavn, eller lenke som wishlistr.com/brukernavn',
		fetch: 'Hent liste',
		wishes: ({ n }) => `${n} ${n === 1 ? 'ønske' : 'ønsker'}`,
		isThisYou: 'Er dette din liste? Velg hvilke ønsker du vil ta med.',
		partial: ({ expected, read }) => `Wishlistr sier det er ${expected} ønsker, men bare ${read} kunne leses.`,
		noLink: 'Uten lenke',
		alreadyHave: 'Finnes allerede hos deg',
		putIn: 'Legg ønskene i',
		sharedList: 'delt',
		fetchPrices: 'Prøv å hente priser fra butikklenkene',
		fetchPricesHint: 'Tar litt lengre tid. Noen butikker blokkerer dette.',
		useAvatar: 'Bruk profilbildet fra wishlistr',
		noTags: 'Tagger fra wishlistr blir ikke tatt med, og lenkene går rett til butikken.',
		importingPrices: 'Importerer og henter priser …',
		importing: 'Importerer …',
		importN: ({ n }) => `Importer ${n} ${n === 1 ? 'ønske' : 'ønsker'}`,
		cancel: 'Avbryt',
		title: 'Importer fra Wishlistr',
		intro: 'Hent ønskene dine fra wishlistr.com. Du ser listen før noe blir importert.'
	}
});
