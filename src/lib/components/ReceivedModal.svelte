<script lang="ts">
	import { enhance } from '$app/forms';
	import { PackageCheck } from '@lucide/svelte';
	import type { ItemView } from '#lib/types.ts';
	import { useI18n } from '#lib/i18n/context.ts';
	import Modal from './Modal.svelte';
	import GiversPicker from './GiversPicker.svelte';

	let {
		item = $bindable(null),
		candidates
	}: { item: ItemView | null; candidates: { id: string; name: string; image: string | null }[] } = $props();
	const { t } = useI18n();
	let open = $state(false);
	$effect(() => {
		open = !!item;
	});
	$effect(() => {
		if (!open) item = null;
	});
</script>

<Modal bind:open title={t('received.markTitle')} size="sm">
	{#if item}
		<form
			method="post"
			action="?/markReceived"
			class="grid gap-4"
			use:enhance={() =>
				async ({ result, update }) => {
					await update();
					if (result.type === 'success') item = null;
				}}
		>
			<input type="hidden" name="itemId" value={item.id} />
			<p class="text-sm">{t('received.markExplain', { item: item.title })}</p>
			<p class="text-sm font-semibold">{t('received.whoFrom')}</p>
			<GiversPicker {candidates} />
			<button class="btn-primary justify-self-start"><PackageCheck size={16} /> {t('received.markButton')}</button>
		</form>
	{/if}
</Modal>
