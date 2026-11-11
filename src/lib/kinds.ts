import { Package, Ticket, HandHelping, Sparkles } from '@lucide/svelte';

/** Wish kinds. Labels: t(`catalog.kind.${kind}`), placeholders: t(`catalog.kind.${kind}Placeholder`). */
export const KIND_INFO = {
	product: { icon: Package },
	experience: { icon: Ticket },
	favour: { icon: HandHelping },
	other: { icon: Sparkles }
} as const;

export type Kind = keyof typeof KIND_INFO;
export const KINDS = Object.keys(KIND_INFO) as Kind[];
