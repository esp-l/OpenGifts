import { describe, expect, it } from 'vitest';
import { birthdayOccasion, christmasOccasion, countdownText, eventOccasion, groupByDate, nextAnnual } from './occasions';

const d = (s: string) => {
	const [y, m, day] = s.split('-').map(Number);
	return new Date(y, m - 1, day, 15, 30);
};
const person = (name: string, birthday: string) => ({ name, username: name.toLowerCase(), image: null, birthday });

describe('occasions', () => {
	it('counts down to julaften, rolling over after the 24th', () => {
		expect(christmasOccasion(d('2026-11-04')).days).toBe(50);
		expect(christmasOccasion(d('2026-12-24')).days).toBe(0);
		expect(christmasOccasion(d('2026-12-25')).date).toBe('2027-12-24');
	});

	it('handles birthdays and ages', () => {
		const o = birthdayOccasion(person('Kari', '2001-11-20'), d('2026-11-04'))!;
		expect(o.days).toBe(16);
		expect(o.turning).toBe(25);
		expect(birthdayOccasion(person('X', '2001-11-04'), d('2026-11-04'))!.days).toBe(0);
	});

	it('celebrates 29 February on the 28th in other years', () => {
		expect(nextAnnual(2, 29, d('2027-01-01')).getDate()).toBe(28);
		expect(nextAnnual(2, 29, d('2028-01-01')).getDate()).toBe(29);
	});

	it('shows both when a birthday falls on julaften', () => {
		const today = d('2026-12-01');
		const groups = groupByDate([
			birthdayOccasion(person('Tante Gro', '1960-12-24'), today),
			christmasOccasion(today),
			birthdayOccasion(person('Kari', '1990-03-01'), today)
		]);
		expect(groups[0].date).toBe('2026-12-24');
		expect(groups[0].items.map((i) => i.kind)).toEqual(['christmas', 'birthday']);
		expect(groups[1].items[0].person?.name).toBe('Kari');
	});

	it('drops list dates that have passed', () => {
		expect(eventOccasion({ title: 'Bryllup', eventDate: '2026-06-01' }, null, d('2026-11-04'))).toBeNull();
		expect(eventOccasion({ title: 'Dåp', eventDate: '2027-01-10' }, null, d('2026-11-04'))!.days).toBe(67);
	});

	it('words the countdown', () => {
		expect(countdownText(0, 'nb')).toBe('i dag');
		expect(countdownText(1, 'nb')).toBe('i morgen');
		expect(countdownText(5, 'nb')).toBe('om 5 dager');
		expect(countdownText(5, 'en')).toBe('in 5 days');
		expect(countdownText(20, 'en')).toBe('in 20 days (3 weeks)');
	});
});
