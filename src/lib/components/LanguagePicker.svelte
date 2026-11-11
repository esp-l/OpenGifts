<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { Languages } from '@lucide/svelte';
	import { LANGUAGES, LANGUAGE_NAMES, type Lang } from '#lib/i18n/index.ts';
	import { useI18n } from '#lib/i18n/context.ts';

	/** `compact` shows short codes (EN/NB) for the header; otherwise full language names. */
	let { compact = false }: { compact?: boolean } = $props();
	const i18n = useI18n();
	let busy = $state(false);

	async function choose(lang: Lang) {
		if (lang === i18n.lang || busy) return;
		busy = true;
		// Saved on this device (cookie) and, when signed in, on the account.
		document.cookie = `lang=${lang}; max-age=${60 * 60 * 24 * 400}; path=/; samesite=lax`;
		await fetch('/api/language', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ lang })
		}).catch(() => {});
		await invalidateAll();
		busy = false;
	}
</script>

<div class="flex items-center gap-1 rounded-xl border border-line bg-surface/60 p-0.5" role="group" aria-label={i18n.t('nav.language')}>
	{#if !compact}<Languages size={14} class="mx-1 text-muted" aria-hidden="true" />{/if}
	{#each LANGUAGES as l (l)}
		<button
			type="button"
			class="rounded-lg px-2 py-1 text-xs font-bold transition {i18n.lang === l ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink'}"
			aria-pressed={i18n.lang === l}
			lang={l}
			title={LANGUAGE_NAMES[l]}
			onclick={() => choose(l)}>{compact ? l.toUpperCase() : LANGUAGE_NAMES[l]}</button
		>
	{/each}
</div>
