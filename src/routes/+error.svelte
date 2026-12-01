<script lang="ts">
	import { page } from '$app/state';
	import { Lock, SearchX } from '@lucide/svelte';
	import { useI18n } from '#lib/i18n/context.ts';

	const { t } = useI18n();
	const locked = $derived(page.status === 403);
</script>

<svelte:head><title>{page.status} · OpenGifts</title></svelte:head>

<div class="mx-auto grid max-w-md justify-items-center gap-4 py-16 text-center">
	<span class="grid size-14 place-items-center rounded-2xl bg-surface-2 text-accent">
		{#if locked}<Lock size={26} />{:else}<SearchX size={26} />{/if}
	</span>
	<p class="text-lg font-semibold text-balance">{page.error?.message}</p>
	<a href="/" class="btn-primary">{t('pages.errorHome')}</a>
</div>
