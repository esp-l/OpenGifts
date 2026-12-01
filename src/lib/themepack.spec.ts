import { describe, expect, it } from 'vitest';
import { DEFAULT_PACK, contrast, inkFor, packVars, parsePackConfig, readabilityProblems, safeBackgroundPath } from './themepack';

const ok = (patch: Record<string, unknown>) => parsePackConfig({ ...DEFAULT_PACK, ...patch });

describe('theme pack validation', () => {
	it('accepts the default pack', () => {
		expect(parsePackConfig(DEFAULT_PACK)).toEqual({ ok: true, value: DEFAULT_PACK });
	});

	it.each([
		['red'],
		['#fff'],
		['#ffffff; } body { display:none'],
		['url(https://evil.example/x.png)'],
		['var(--text)'],
		['#12345g'],
		['expression(alert(1))']
	])('rejects colour %s', (bad) => {
		const r = ok({ accent: { light: bad, dark: '#5cc8d6' } });
		expect(r.ok).toBe(false);
	});

	it('rejects unknown fonts, decorations and non-emoji icons', () => {
		expect(ok({ font: "'Comic Sans'; } *{display:none}" }).ok).toBe(false);
		expect(ok({ decoration: 'url(javascript:alert(1))' }).ok).toBe(false);
		expect(ok({ emoji: '<img src=x onerror=alert(1)>' }).ok).toBe(false);
		expect(ok({ emoji: 'abc' }).ok).toBe(false);
		expect(ok({ emoji: '💍' }).ok).toBe(true);
		expect(ok({ emoji: '👨‍👩‍👧' }).ok).toBe(true);
	});

	it('warns about unreadable combinations without blocking them', () => {
		const pale = ok({ accent: { light: '#f7efe9', dark: '#5cc8d6' } });
		expect(pale.ok).toBe(true);
		if (pale.ok) expect(readabilityProblems(pale.value).map((p) => p.key)).toEqual(['pack.warnAccentLight']);
		const dim = ok({ glow: { light: '#8a8f99', dark: '#173640' } });
		expect(dim.ok && readabilityProblems(dim.value).map((p) => p.key)).toEqual(['pack.warnGlowLight']);
		expect(readabilityProblems(DEFAULT_PACK)).toEqual([]);
		expect(ok({ backgroundOpacity: 0.9 }).ok).toBe(false);
	});

	it('ignores extra fields and never puts them in the CSS', () => {
		const r = parsePackConfig({ ...DEFAULT_PACK, css: 'body{display:none}', script: 'alert(1)' });
		expect(r.ok).toBe(true);
		if (r.ok) {
			expect(Object.keys(r.value)).not.toContain('css');
			const vars = packVars(r.value);
			for (const v of Object.values(vars)) expect(v).toMatch(/^(#[0-9a-f]{6}|0(\.\d+)?)$/);
		}
	});

	it('only allows server-generated background paths', () => {
		expect(safeBackgroundPath('/uploads/AbC123_-x.webp')).toBe('/uploads/AbC123_-x.webp');
		for (const bad of ['/uploads/../.env', 'https://evil.example/a.webp', '/uploads/a.svg', '/uploads/a.webp) ; x:url(y', 'javascript:alert(1)'])
			expect(safeBackgroundPath(bad)).toBeNull();
	});

	it('picks readable text colours for buttons', () => {
		for (const c of ['#000000', '#ffffff', '#ff6b9a', '#1f7a8c', '#ffd23f', '#777777']) expect(contrast(c, inkFor(c))).toBeGreaterThanOrEqual(4.5);
	});
});
