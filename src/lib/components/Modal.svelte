<script lang="ts">
	import { X } from '@lucide/svelte';
	import type { Snippet } from 'svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	const { t } = useI18n();

	let {
		open = $bindable(false),
		title,
		size = 'md',
		children,
		footer
	}: { open: boolean; title: string; size?: 'sm' | 'md' | 'lg'; children: Snippet; footer?: Snippet } = $props();

	let dialog: HTMLDialogElement | undefined = $state();

	$effect(() => {
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	});

	const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' };
</script>

<dialog
	bind:this={dialog}
	onclose={() => (open = false)}
	onclick={(e) => {
		if (e.target === dialog) open = false;
	}}
	class="m-auto mb-0 w-full {widths[size]} rounded-t-3xl sm:mb-auto sm:w-[calc(100%-1.5rem)] sm:rounded-3xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
>
	{#if open}
		<div class="flex max-h-[92dvh] flex-col pb-[env(safe-area-inset-bottom)]">
			<header class="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
				<h2 class="text-lg font-extrabold">{title}</h2>
				<button type="button" class="btn-quiet -mr-2 size-9 p-0" onclick={() => (open = false)} aria-label={t('nav.close')}>
					<X size={18} />
				</button>
			</header>
			<div class="overflow-y-auto px-5 py-4">
				{@render children()}
			</div>
			{#if footer}
				<footer class="flex justify-end gap-2 border-t border-line px-5 py-3">{@render footer()}</footer>
			{/if}
		</div>
	{/if}
</dialog>
