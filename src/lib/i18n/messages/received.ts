import { defineMessages } from '../core';

/** Received gifts: marking a wish as received and the private archive. */
export default defineMessages({
	en: {
		mark: 'I got this',
		markTitle: 'Mark as received',
		markExplain: ({ item }: { item: string }) =>
			`“${item}” moves off your list and into Received gifts, a private record only you can see.`,
		whoFrom: 'Who was it from? (optional, you can change it later)',
		otherGivers: 'Someone else',
		otherGiversPlaceholder: 'Names, separated by commas',
		markButton: 'Mark as received',
		title: 'Received gifts',
		intro: 'Only you can see this page: the gifts you have received, and who they were from.',
		empty: 'Nothing here yet. When you get something from your list, mark it with “I got this” and it lands here.',
		receivedOn: ({ date, list }: { date: string; list: string }) => `Received ${date} · from “${list}”`,
		link: 'link',
		from: 'From:',
		noGivers: 'nobody added yet',
		addGiver: 'Add',
		removeGiver: ({ name }: { name: string }) => `Remove ${name}`,
		save: 'Save',
		backToList: 'Put back on the list',
		delete: 'Delete',
		confirmDelete: ({ title }: { title: string }) => `Delete “${title}” from your received gifts for good?`,
		navLink: 'Received gifts',
		statusReceived: 'Received'
	},
	nb: {
		mark: 'Jeg har fått denne',
		markTitle: 'Merk som mottatt',
		markExplain: ({ item }) => `«${item}» flyttes fra listen din til Mottatte gaver, en privat oversikt bare du ser.`,
		whoFrom: 'Hvem var den fra? (valgfritt, du kan endre det senere)',
		otherGivers: 'Noen andre',
		otherGiversPlaceholder: 'Navn, skilt med komma',
		markButton: 'Merk som mottatt',
		title: 'Mottatte gaver',
		intro: 'Bare du ser denne siden: gavene du har fått, og hvem de var fra.',
		empty: 'Ingenting her ennå. Når du får noe fra listen din, merker du det med «Jeg har fått denne», så havner det her.',
		receivedOn: ({ date, list }) => `Mottatt ${date} · fra «${list}»`,
		link: 'lenke',
		from: 'Fra:',
		noGivers: 'ingen lagt til ennå',
		addGiver: 'Legg til',
		removeGiver: ({ name }) => `Fjern ${name}`,
		save: 'Lagre',
		backToList: 'Legg tilbake på listen',
		delete: 'Slett',
		confirmDelete: ({ title }) => `Slette «${title}» fra mottatte gaver for godt?`,
		navLink: 'Mottatte gaver',
		statusReceived: 'Mottatt'
	}
});
