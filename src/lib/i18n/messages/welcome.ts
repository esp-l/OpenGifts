import { defineMessages } from '../core';

export default defineMessages({
	en: {
		title: 'Welcome',
		aboutTitle: 'About OpenGifts:',
		about:
			'OpenGifts is an open-source, self-hosted alternative to Wishlistr and other wishlist sites. It collects no data about you beyond what you enter yourself, has no tracking or ads, and makes no money from being used.',
		operator: ({ name }: { name: string }) => `This site is run by ${name}.`,
		source: 'Source code and setup guide:',
		fromOperator: ({ name }: { name: string }) => `A note from ${name}`,
		fromAdmin: 'A note from the site admin',
		familiesTitle: 'Families and groups',
		families1:
			"Everyone belongs to one or more families (or groups, such as close friends). You see the wishlists of the people who share a family with you, and nobody else's.",
		families2:
			"You can be part of several families at once, for example your own and your partner's. Each family only sees its own members and their lists; two families you're both in don't see each other.",
		families3: 'You are welcome to set up more families or groups and invite others, under Settings.',
		hello: ({ name }: { name: string }) => `Welcome, ${name}!`,
		heading: 'How would you like to arrange your wishlist?',
		intro: 'Pick what suits you. You move wishes around by dragging them, and you can switch layouts at any time.',
		importSummary: 'Already have a wishlist on Wishlistr? Bring it here',
		importedTitle: ({ who }: { who: string }) => `${who} filled in your Wishlistr account for you`,
		importedText: ({ who, n, username }: { who: string; n: number; username: string }) =>
			`When ${who} invited you, they filled in your Wishlistr account (${username}), so ${n === 1 ? '1 wish has' : `${n} wishes have`} already been added to your wishlist here, with pictures and links.`,
		importedMissing: ({ expected, n }: { expected: number; n: number }) => `Wishlistr listed ${expected} wishes, but only ${n} came over. Check whether something is missing.`,
		importedReview: 'Have a look and check that everything came over correctly. You can change, reorder or remove anything. Prices are being filled in from the shops over the next few minutes.',
		importedOpen: 'Review my wishlist',
		importFailed: ({ who, username }: { who: string; username: string }) =>
			`${who} asked for your Wishlistr list (${username}) to be brought over, but it couldn't be read just now. You can try again here.`,
		layoutLegend: 'Layout',
		grid: 'Grid',
		gridText: 'Every wish as a card with a picture. Simple and clear.',
		ranked: 'Ranked',
		rankedText: 'A numbered list with what you want most at the top.',
		tiers: 'Tiers',
		tiersText: 'Sort wishes into groups, from “Dream gift” to “Stocking stuffers”.',
		pinboard: 'Pinboard',
		pinboardText: 'Notes in different sizes. The bigger the note, the more you want it.',
		continue: 'Continue and add your first wish',
		skip: 'Skip'
	},
	nb: {
		title: 'Velkommen',
		aboutTitle: 'Om OpenGifts:',
		about:
			'OpenGifts er et alternativ til Wishlistr og andre ønskelistesider, med åpen kildekode og driftet privat. Siden samler ikke inn data om deg utover det du selv legger inn, har ingen sporing eller reklame, og tjener ingen penger på at du bruker den.',
		operator: ({ name }) => `Denne siden driftes av ${name}.`,
		source: 'Kildekode og oppsettsguide:',
		fromOperator: ({ name }) => `En hilsen fra ${name}`,
		fromAdmin: 'En hilsen fra administratoren',
		familiesTitle: 'Familier og grupper',
		families1:
			'Alle er med i én eller flere familier (eller grupper, for eksempel en vennegjeng). Du ser ønskelistene til dem du deler en familie med, og ingen andres.',
		families2:
			'Du kan være med i flere familier samtidig, for eksempel din egen og kjærestens. Hver familie ser bare sine egne medlemmer og deres lister; to familier du er med i ser ikke hverandre.',
		families3: 'Du er velkommen til å opprette flere familier eller grupper og invitere andre, under Innstillinger.',
		hello: ({ name }) => `Velkommen, ${name}!`,
		heading: 'Hvordan vil du ordne ønskelisten din?',
		intro: 'Velg det som passer deg. Du flytter ønskene rundt ved å dra dem, og du kan bytte visning når som helst.',
		importSummary: 'Har du allerede en ønskeliste på Wishlistr? Ta den med hit',
		importedTitle: ({ who }) => `${who} har fylt inn Wishlistr-kontoen din for deg`,
		importedText: ({ who, n, username }) =>
			`Da ${who} inviterte deg, fylte de inn Wishlistr-kontoen din (${username}), så ${n === 1 ? '1 ønske er' : `${n} ønsker er`} allerede lagt inn i ønskelisten din her, med bilder og lenker.`,
		importedMissing: ({ expected, n }) => `Wishlistr viste ${expected} ønsker, men bare ${n} kom med. Sjekk om noe mangler.`,
		importedReview: 'Ta en titt og sjekk at alt kom riktig med. Du kan endre, flytte eller fjerne hva som helst. Prisene fylles inn fra butikkene i løpet av noen minutter.',
		importedOpen: 'Se over ønskelisten min',
		importFailed: ({ who, username }) => `${who} ba om å få hentet Wishlistr-listen din (${username}), men den kunne ikke leses akkurat nå. Du kan prøve igjen her.`,
		layoutLegend: 'Visning',
		grid: 'Rutenett',
		gridText: 'Alle ønskene som kort med bilde. Enkelt og oversiktlig.',
		ranked: 'Rangert',
		rankedText: 'En nummerert liste med det du ønsker deg mest øverst.',
		tiers: 'Nivåer',
		tiersText: 'Sorter ønskene i grupper, fra «Drømmegave» til «Småtteri».',
		pinboard: 'Oppslagstavle',
		pinboardText: 'Lapper i ulike størrelser. Jo større lapp, jo mer ønsker du det.',
		continue: 'Fortsett og legg til første ønske',
		skip: 'Hopp over'
	}
});
