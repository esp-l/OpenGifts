import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { AppError, errorText, translator } from './index';

type Tree = { [k: string]: unknown };
function leaves(tree: Tree, prefix = ''): Map<string, string> {
	const out = new Map<string, string>();
	for (const [k, v] of Object.entries(tree)) {
		const key = prefix ? `${prefix}.${k}` : k;
		if (v && typeof v === 'object') for (const [kk, vv] of leaves(v as Tree, key)) out.set(kk, vv);
		else out.set(key, typeof v);
	}
	return out;
}

describe('translations', () => {
	it('have the same keys and kinds in English and Norwegian', async () => {
		const dir = join(import.meta.dirname, 'messages');
		for (const file of readdirSync(dir)) {
			const m = (await import(`./messages/${file.replace(/\.ts$/, '')}.ts`)).default as { en: Tree; nb: Tree };
			expect([...leaves(m.nb)], file).toEqual([...leaves(m.en)]);
		}
	});

	it('fills in parameters and functions', () => {
		expect(translator('en')('time.inDays', { n: 3 })).toBe('in 3 days');
		expect(translator('nb')('time.inDays', { n: 3 })).toBe('om 3 dager');
		expect(translator('en')('importer.wishes', { n: 1 })).toBe('1 wish');
		expect(translator('nb')('nav.newWish')).toBe('Nytt ønske');
	});

	it('translates errors, including a reason that is itself a key', () => {
		expect(errorText(new AppError('errors.onlyLeft', { n: 2 }), 'en')).toBe('Only 2 left to reserve');
		expect(errorText(new AppError('errors.wishlistrFetch', { reason: 'errors.timeout' }), 'nb')).toBe(
			'Fikk ikke hentet listen: Nettstedet brukte for lang tid på å svare'
		);
		expect(errorText(new Error('boom'), 'en')).toBe('Something went wrong');
	});
});
