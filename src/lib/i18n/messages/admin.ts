import { defineMessages } from '../core';

/** Site setup page for the admin. */
export default defineMessages({
	en: {
		title: 'Site setup',
		setupIntro: 'Welcome, admin! Before inviting others, tell new members who runs this site. You can change this at any time under Settings.',
		intro: 'This is shown on the welcome page that new members see right after signing up.',
		operator: 'Run by',
		operatorHint: 'Your name, or whoever hosts this site. Shown as “This site is run by …”.',
		operatorPlaceholder: 'e.g. Kari Nordmann',
		welcomeEn: 'Welcome message (English)',
		welcomeNb: 'Welcome message (Norwegian)',
		welcomeHint: 'Optional. A personal note to new members. If only one language is filled in, it is shown in both.',
		save: 'Save',
		saveContinue: 'Save and continue',
		saved: 'Saved.',
		preview: 'Preview of the welcome page',
		admins: 'Admins',
		adminsIntro: 'Admins can change the site setup and make other people admins. You can’t remove your own admin rights, so the site always has one.',
		isAdmin: 'admin',
		you: 'You',
		makeAdmin: 'Make admin',
		removeAdmin: 'Remove admin',
		confirmMake: ({ name }: { name: string }) => `Make ${name} an admin? They can change the site setup and manage admins.`,
		confirmRemove: ({ name }: { name: string }) => `Remove ${name}'s admin rights?`
	},
	nb: {
		title: 'Oppsett av siden',
		setupIntro: 'Velkommen, administrator! Før du inviterer andre, fortell nye medlemmer hvem som drifter siden. Du kan endre dette når som helst under Innstillinger.',
		intro: 'Dette vises på velkomstsiden nye medlemmer ser rett etter at de har registrert seg.',
		operator: 'Driftes av',
		operatorHint: 'Navnet ditt, eller den som drifter siden. Vises som «Denne siden driftes av …».',
		operatorPlaceholder: 'f.eks. Kari Nordmann',
		welcomeEn: 'Velkomstmelding (engelsk)',
		welcomeNb: 'Velkomstmelding (norsk)',
		welcomeHint: 'Valgfritt. En personlig hilsen til nye medlemmer. Fyller du bare inn ett språk, vises den på begge.',
		save: 'Lagre',
		saveContinue: 'Lagre og fortsett',
		saved: 'Lagret.',
		preview: 'Forhåndsvisning av velkomstsiden',
		admins: 'Administratorer',
		adminsIntro: 'Administratorer kan endre oppsettet av siden og gjøre andre til administratorer. Du kan ikke fjerne dine egne rettigheter, så siden har alltid minst én.',
		isAdmin: 'administrator',
		you: 'Deg',
		makeAdmin: 'Gjør til administrator',
		removeAdmin: 'Fjern som administrator',
		confirmMake: ({ name }) => `Gjøre ${name} til administrator? De kan endre oppsettet av siden og styre administratorer.`,
		confirmRemove: ({ name }) => `Fjerne administratorrettighetene til ${name}?`
	}
});
