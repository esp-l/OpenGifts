import { defineMessages } from '../core';

export default defineMessages({
	en: {
		myLists: 'My lists',
		family: 'Families',
		myGifts: 'My gifts',
		invite: 'Invite',
		addWish: 'Add a wish',
		newWish: 'New wish',
		menu: 'Menu',
		mainMenu: 'Main menu',
		openSource: 'free and open source',
		settings: 'Settings',
		signIn: 'Sign in',
		signOut: 'Sign out',
		close: 'Close',
		language: 'Language',
		newSince: 'New since last time',
		nothingNew: 'Nothing new in the last two weeks.',
		addedWishes: ({ n }: { n: number }) => (n === 1 ? 'added a new wish to' : `added ${n} new wishes to`),
		joined: ({ family }: { family: string }) => `joined ${family}`,
		askedToJoin: ({ family }: { family: string }) => `asks you to join ${family}`
	},
	nb: {
		myLists: 'Mine lister',
		family: 'Familier',
		myGifts: 'Mine gaver',
		invite: 'Inviter',
		addWish: 'Legg til et ønske',
		newWish: 'Nytt ønske',
		menu: 'Meny',
		mainMenu: 'Hovedmeny',
		openSource: 'fri og åpen kildekode',
		settings: 'Innstillinger',
		signIn: 'Logg inn',
		signOut: 'Logg ut',
		close: 'Lukk',
		language: 'Språk',
		newSince: 'Nytt siden sist',
		nothingNew: 'Ingenting nytt de siste to ukene.',
		addedWishes: ({ n }) => (n === 1 ? 'la til et nytt ønske i' : `la til ${n} nye ønsker i`),
		joined: ({ family }) => `ble med i ${family}`,
		askedToJoin: ({ family }) => `vil gjerne ha deg med i ${family}`
	}
});
