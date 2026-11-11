import { defineMessages } from '../core';

export default defineMessages({
	en: {
		christmas: 'Christmas Eve',
		birthday: ({ name }: { name: string }) => `${name}'s birthday`,
		turns: ({ name, age }: { name: string; age: number }) => `${name} turns ${age}`,
		yourBirthday: 'Your birthday',
		youTurn: ({ age }: { age: number }) => `You turn ${age}`,
		eventOf: ({ title, names }: { title: string; names: string }) => `${title} (${names})`,
		next: 'Next:',
		daysTo: ({ n }: { n: number }) => (n === 1 ? 'day to' : 'days to'),
		isToday: ({ what }: { what: string }) => `${what} today! 🎉`,
		then: 'Then',
		comingUp: 'Coming up',
		christmasInline: 'Christmas Eve',
		birthdayNoun: ({ who }: { who: string }) => `${who} birthday`
	},
	nb: {
		christmas: 'Julaften',
		birthday: ({ name }) => `${name} har bursdag`,
		turns: ({ name, age }) => `${name} fyller ${age}`,
		yourBirthday: 'Du har bursdag',
		youTurn: ({ age }) => `Du fyller ${age}`,
		eventOf: ({ title, names }) => `${title} (${names})`,
		next: 'Neste:',
		daysTo: ({ n }) => (n === 1 ? 'dag til' : 'dager til'),
		isToday: ({ what }) => `${what} i dag! 🎉`,
		then: 'Deretter',
		comingUp: 'Det som skjer snart',
		christmasInline: 'julaften',
		birthdayNoun: ({ who }) => `${who} bursdag`
	}
});
