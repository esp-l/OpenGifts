import { defineMessages } from '../core';

/** The privacy page (/privacy). Retention periods come from src/lib/retention.ts. */
export default defineMessages({
	en: {
		title: 'Privacy',
		intro: 'OpenGifts is a small wishlist site for families and friends. It stores only what you put into it, and only to run the site.',
		whoTitle: 'Who runs this site',
		who: ({ operator }: { operator: string }) =>
			`This site is run privately by ${operator}, who is responsible for the data stored here. Questions about your data go to them, or to whoever invited you.`,
		whoUnknown: 'This site is run privately by its admin, who is responsible for the data stored here. Questions about your data go to them, or to whoever invited you.',
		whatTitle: 'What is stored',
		whatAccount:
			'Your account: name, username, email address and password. The password is never stored itself, only a one-way scrambled version (a salted scrypt hash) that can check a password but not reveal it. Optionally your birthday, where you live and a profile picture, plus your chosen language.',
		whatContent:
			'What you add: your wishlists and wishes, with links, pictures and prices; the gifts you reserve and any messages you write with them; your families, invites and theme packs.',
		whatActivity: 'When you last used the site, so that unused accounts can be deleted (see below).',
		whatCookies:
			'Cookies: one that keeps you signed in, and ones that remember your language and your device’s time zone. Until you pick a language, it is chosen from your browser’s language setting and that time zone; neither is saved on the server, only the language itself. There are no tracking, advertising or analytics cookies, and nothing is shared with anyone else.',
		whoSeesTitle: 'Who sees what',
		whoSees1: 'You must be logged in to see anything. People in your families see your wishlists (or, if you choose, only some of your families). If you turn on a list’s share link, people with an account here who open it can see that list and reserve gifts too, until you turn the link off.',
		whoSees2: 'Reservations are seen by the people who can see the list, but never by the person whose list it is. Names are only shown to people who share a family with whoever reserved.',
		whoSees3: 'The person running the site has technical access to the database, like any host. Passwords can’t be read from it. Site admins see everyone’s name, username, email address, families, lists and wishes in the admin pages, but never reservations.',
		outsideTitle: 'Other websites',
		outside1:
			'When you paste a shop link, this server fetches that page to fill in the name, picture and price, and checks the price again at night. The shop sees this server, not you.',
		outside2:
			'Importing from Wishlistr reads your public Wishlistr page, including the names and comments of people who reserved things there. No other outside services are used.',
		keepTitle: 'How long data is kept',
		keepAccount: 'Your account is kept until you delete it.',
		keepInactive: ({ years }: { years: number }) =>
			`An account nobody has signed in to for ${years} years is deleted automatically, with everything in it.`,
		keepImported: ({ days }: { days: number }) =>
			`Names and comments that came with reservations imported from Wishlistr (or added as placeholders by an admin) are cleared after ${days} days if nobody here has claimed the reservation. The reservation itself stays.`,
		keepDeleted: 'Deleted data is gone from the site straight away. It can stay in the host’s backups for a while until they are replaced.',
		rightsTitle: 'Your rights',
		rightsSee: 'See and correct your data: your profile and lists can be edited at any time.',
		rightsExport: 'Get a copy: “Download my data” under Settings gives you everything stored about you as a file.',
		rightsDelete:
			'Delete it: “Delete my account” under Settings removes your account and everything in it. A list you share with someone, and gifts you go in on with others, stay with them.',
		rightsOther: 'For anything else, contact the person running the site.',
		backToSite: 'Back'
	},
	nb: {
		title: 'Personvern',
		intro: 'OpenGifts er en liten ønskelisteside for familie og venner. Den lagrer bare det du legger inn selv, og bare for å drive siden.',
		whoTitle: 'Hvem driver siden',
		who: ({ operator }) =>
			`Denne siden driftes privat av ${operator}, som er ansvarlig for dataene som lagres her. Spørsmål om dataene dine kan du rette til dem, eller til den som inviterte deg.`,
		whoUnknown: 'Denne siden driftes privat av administratoren, som er ansvarlig for dataene som lagres her. Spørsmål om dataene dine kan du rette til dem, eller til den som inviterte deg.',
		whatTitle: 'Hva som lagres',
		whatAccount:
			'Kontoen din: navn, brukernavn, e-postadresse og passord. Selve passordet lagres aldri, bare en enveis omformet versjon (en saltet scrypt-hash) som kan sjekke et passord, men ikke avsløre det. Om du vil også bursdag, hvor du bor og profilbilde, og hvilket språk du har valgt.',
		whatContent:
			'Det du legger inn: ønskelistene og ønskene dine, med lenker, bilder og priser; gavene du reserverer og meldinger du skriver til dem; familiene dine, invitasjoner og temapakker.',
		whatActivity: 'Når du sist brukte siden, slik at kontoer som ikke brukes kan slettes (se under).',
		whatCookies:
			'Informasjonskapsler: én som holder deg innlogget, og noen som husker språk og enhetens tidssone. Til du velger språk selv, velges det ut fra nettleserens språkinnstilling og tidssonen; ingen av delene lagres på serveren, bare selve språket. Det er ingen sporing, reklame eller analyse, og ingenting deles med andre.',
		whoSeesTitle: 'Hvem ser hva',
		whoSees1: 'Du må være logget inn for å se noe. De i familiene dine ser ønskelistene dine (eller bare noen av familiene, hvis du velger det). Slår du på delingslenken til en liste, kan de med konto her som åpner den, også se listen og reservere gaver, til du slår lenken av.',
		whoSees2: 'Reservasjoner ses av dem som kan se listen, men aldri av den som eier listen. Navn vises bare til dem som er i samme familie som den som reserverte.',
		whoSees3: 'Den som drifter siden har teknisk tilgang til databasen, slik alle som drifter en nettside har. Passord kan ikke leses derfra. Administratorer ser alles navn, brukernavn, e-postadresse, familier, lister og ønsker på administrasjonssidene, men aldri reservasjoner.',
		outsideTitle: 'Andre nettsider',
		outside1:
			'Når du limer inn en lenke til en butikk, henter denne serveren siden for å fylle inn navn, bilde og pris, og sjekker prisen igjen om natten. Butikken ser serveren, ikke deg.',
		outside2:
			'Import fra Wishlistr leser den offentlige Wishlistr-siden din, også navn og kommentarer fra de som har reservert noe der. Ingen andre eksterne tjenester brukes.',
		keepTitle: 'Hvor lenge data lagres',
		keepAccount: 'Kontoen din beholdes til du sletter den.',
		keepInactive: ({ years }) => `En konto ingen har logget inn på på ${years} år slettes automatisk, med alt i den.`,
		keepImported: ({ days }) =>
			`Navn og kommentarer som fulgte med reservasjoner importert fra Wishlistr (eller lagt inn som plassholdere av en administrator) fjernes etter ${days} dager hvis ingen her har tatt over reservasjonen. Selve reservasjonen blir.`,
		keepDeleted: 'Slettede data forsvinner fra siden med en gang. De kan ligge en stund i sikkerhetskopiene til den som drifter siden, til de blir erstattet.',
		rightsTitle: 'Dine rettigheter',
		rightsSee: 'Se og rette dataene dine: profilen og listene dine kan endres når som helst.',
		rightsExport: 'Få en kopi: «Last ned dataene mine» under Innstillinger gir deg alt som er lagret om deg som en fil.',
		rightsDelete:
			'Slette dem: «Slett kontoen min» under Innstillinger fjerner kontoen din og alt i den. En liste du deler med noen, og gaver du går sammen med andre om, blir hos dem.',
		rightsOther: 'For alt annet kan du kontakte den som drifter siden.',
		backToSite: 'Tilbake'
	}
});
