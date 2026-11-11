/**
 * Theme packs: user-made list themes.
 *
 * A pack is plain data checked against a closed schema: colours must be #rrggbb, fonts and
 * decorations come from fixed menus, text is length-limited. Nothing from a pack is ever
 * used as CSS or markup; colours become values of fixed custom properties, the background
 * picture is a server-generated /uploads path. Poor contrast is reported as a warning
 * (readabilityProblems) but doesn't block saving; the owner decides.
 * Used by both the editor (live feedback) and the server (enforcement).
 */
import { FONT_INFO, type FontKey } from './fonts';
import type { MessageKey, Params, T } from './i18n';

/** Decoration names: t(`catalog.decoration.${key}`). */
export const DECORATIONS = ['none', 'snow', 'confetti', 'bunting', 'lights', 'hearts', 'stars', 'line'] as const;
export type Decoration = (typeof DECORATIONS)[number];

/** A problem in a pack, as a translation key (plus parameters). */
export type PackIssue = { key: MessageKey; params?: Params };

export interface PackConfig {
	emoji: string;
	font: FontKey;
	accent: { light: string; dark: string };
	glow: { light: string; dark: string };
	decoration: Decoration;
	/** 0–0.4: how strongly the background picture shows. */
	backgroundOpacity: number;
}

export const DEFAULT_PACK: PackConfig = {
	emoji: '🎁',
	font: 'nunito',
	accent: { light: '#1f7a8c', dark: '#5cc8d6' },
	glow: { light: '#e3f0f2', dark: '#173640' },
	decoration: 'none',
	backgroundOpacity: 0.18
};

export const LIMITS = { name: 40, description: 160, emoji: 8, packsPerUser: 20 };

/** The site's own surfaces a pack is drawn on; contrast is measured against these. */
const SURFACES = {
	light: { bg: '#f5f8fa', text: '#17222b' },
	dark: { bg: '#10171e', text: '#eef3f6' }
};

const HEX = /^#[0-9a-f]{6}$/;

function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((i) => {
		const c = parseInt(hex.slice(i, i + 2), 16) / 255;
		return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
	const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
	return (x + 0.05) / (y + 0.05);
}

/** Black or white, whichever reads better on the accent (always ≥ 4.5:1). */
export function inkFor(hex: string): string {
	return contrast(hex, '#000000') >= contrast(hex, '#ffffff') ? '#000000' : '#ffffff';
}

function color(value: unknown, field: MessageKey, errors: PackIssue[]): string {
	const v = typeof value === 'string' ? value.trim().toLowerCase() : '';
	if (!HEX.test(v)) {
		errors.push({ key: 'pack.badColor', params: { field } });
		return '#000000';
	}
	return v;
}

/** Single emoji (or a short emoji sequence), nothing else. */
const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Component}|‍|️)+$/u;

export type PackResult = { ok: true; value: PackConfig } | { ok: false; errors: PackIssue[] };

/** Text for a pack issue; a colour field's name is itself a key. */
export function issueText(issue: PackIssue, t: T): string {
	const field = issue.params?.field;
	return t(issue.key, field ? { field: t(field as MessageKey) } : issue.params);
}

/** Validates untrusted input (form data, JSON from the database) into a PackConfig. */
export function parsePackConfig(raw: unknown): PackResult {
	const errors: PackIssue[] = [];
	const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const accent = (o.accent ?? {}) as Record<string, unknown>;
	const glow = (o.glow ?? {}) as Record<string, unknown>;

	const emoji = typeof o.emoji === 'string' ? o.emoji.trim() : '';
	if (!emoji || emoji.length > LIMITS.emoji || !EMOJI.test(emoji)) errors.push({ key: 'pack.emoji' });

	const font = typeof o.font === 'string' && o.font in FONT_INFO ? (o.font as FontKey) : null;
	if (!font) errors.push({ key: 'pack.font' });

	const decoration =
		typeof o.decoration === 'string' && (DECORATIONS as readonly string[]).includes(o.decoration) ? (o.decoration as Decoration) : null;
	if (!decoration) errors.push({ key: 'pack.decoration' });

	const opacity = Number(o.backgroundOpacity);
	if (!Number.isFinite(opacity) || opacity < 0 || opacity > 0.4) errors.push({ key: 'pack.opacity' });

	const value: PackConfig = {
		emoji,
		font: font ?? 'nunito',
		accent: { light: color(accent.light, 'pack.accentLight', errors), dark: color(accent.dark, 'pack.accentDark', errors) },
		glow: { light: color(glow.light, 'pack.glowLight', errors), dark: color(glow.dark, 'pack.glowDark', errors) },
		decoration: decoration ?? 'none',
		backgroundOpacity: Math.round((Number.isFinite(opacity) ? opacity : 0) * 100) / 100
	};

	return errors.length ? { ok: false, errors } : { ok: true, value };
}

/** Warnings (not errors) when accents don't stand out from the page or glows make text hard to read. */
export function readabilityProblems(c: PackConfig): PackIssue[] {
	const out: PackIssue[] = [];
	if (contrast(c.accent.light, SURFACES.light.bg) < 3) out.push({ key: 'pack.warnAccentLight' });
	if (contrast(c.accent.dark, SURFACES.dark.bg) < 3) out.push({ key: 'pack.warnAccentDark' });
	if (contrast(c.glow.light, SURFACES.light.text) < 7) out.push({ key: 'pack.warnGlowLight' });
	if (contrast(c.glow.dark, SURFACES.dark.text) < 7) out.push({ key: 'pack.warnGlowDark' });
	return out;
}

/** CSS custom properties for a validated pack. Only hex colours and numbers end up here. */
export function packVars(c: PackConfig): Record<string, string> {
	return {
		'--pack-accent-light': c.accent.light,
		'--pack-accent-dark': c.accent.dark,
		'--pack-ink-light': inkFor(c.accent.light),
		'--pack-ink-dark': inkFor(c.accent.dark),
		'--pack-glow-light': c.glow.light,
		'--pack-glow-dark': c.glow.dark,
		'--pack-bg-opacity': String(c.backgroundOpacity)
	};
}

/** Uploaded backgrounds are always server-generated names; anything else is dropped. */
export function safeBackgroundPath(path: string | null | undefined): string | null {
	return path && /^\/uploads\/[A-Za-z0-9_-]+\.webp$/.test(path) ? path : null;
}
