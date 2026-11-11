import { defineMessages } from '../core';

export default defineMessages({
	en: {
		justNow: 'just now',
		and: 'and',
		today: 'today',
		tomorrow: 'tomorrow',
		inDays: ({ n }: { n: number }) => `in ${n} days`,
		inDaysWeeks: ({ n, w }: { n: number; w: number }) => `in ${n} days (${w} weeks)`,
		birthdayToday: 'Birthday today! 🎉',
		birthdayTomorrow: 'Birthday tomorrow',
		birthdayIn: ({ n }: { n: number }) => `Birthday in ${n} days`
	},
	nb: {
		justNow: 'akkurat nå',
		and: 'og',
		today: 'i dag',
		tomorrow: 'i morgen',
		inDays: ({ n }) => `om ${n} dager`,
		inDaysWeeks: ({ n, w }) => `om ${n} dager (${w} uker)`,
		birthdayToday: 'Har bursdag i dag! 🎉',
		birthdayTomorrow: 'Har bursdag i morgen',
		birthdayIn: ({ n }) => `Bursdag om ${n} dager`
	}
});
