<script lang="ts">
	import { enhance } from '$app/forms';
	import { HandHeart, LoaderCircle } from '@lucide/svelte';
	import type { ItemReservations, ItemView } from '#lib/types.ts';
	import Modal from './Modal.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	const { t } = useI18n();

	let {
		item = $bindable(null),
		res,
		ownerName
	}: { item: ItemView | null; res?: ItemReservations; ownerName: string } = $props();

	let open = $state(false);
	let busy = $state(false);
	let error = $state<string | null>(null);
	let seeking = $state(false);
	$effect(() => {
		open = !!item;
		error = null;
		seeking = !!item?.groupGift;
	});
	$effect(() => {
		if (!open) item = null;
	});
	const remaining = $derived(item ? item.quantity - (res?.reservedQty ?? 0) : 0);
</script>

<Modal bind:open title={t('reserve.dialogTitle')} size="sm">
	{#if item}
		<form
			method="post"
			action="?/reserve"
			class="grid gap-4"
			use:enhance={() => {
				busy = true;
				return async ({ result, update }) => {
					busy = false;
					if (result.type === 'failure') error = (result.data as { message?: string })?.message ?? t('reserve.couldNotReserve');
					else {
						open = false;
						await update();
					}
				};
			}}
		>
			<input type="hidden" name="itemId" value={item.id} />
			<p class="text-sm text-muted">
				{t('reserve.explain', { item: item.title, owner: ownerName })}
			</p>
			{#if remaining > 1 && !item.unlimited}
				<label>
					<span class="label">{t('reserve.howMany')}</span>
					<select name="quantity" class="input">
						{#each Array.from({ length: remaining }, (_, i) => i + 1) as n (n)}<option value={n}>{n}</option>{/each}
					</select>
				</label>
			{/if}
			<label class="flex items-start gap-3 rounded-xl border border-line bg-surface-2/50 p-3 text-sm">
				<input type="checkbox" name="anonymous" class="mt-0.5 accent-[var(--accent)]" />
				<span>
					<strong>{t('reserve.hideName')}</strong><br />
					<span class="text-muted">{t('reserve.hideNameHint')}</span>
				</span>
			</label>
			{#if item.groupGift}
				<p class="rounded-xl bg-gold/10 p-3 text-sm text-ink">
					{t('reserve.groupGiftHint', { owner: ownerName })}
				</p>
			{/if}
			<label class="flex items-start gap-3 rounded-xl border border-line bg-surface-2/50 p-3 text-sm has-checked:border-accent">
				<input type="checkbox" name="seeking" bind:checked={seeking} class="mt-0.5 accent-[var(--accent)]" />
				<span>
					<strong>{t('reserve.shareCheckbox')}</strong><br />
					<span class="text-muted">{t('reserve.shareCheckboxHint')}</span>
				</span>
			</label>
			{#if seeking}
				<label>
					<span class="label">{t('reserve.noteLabel')} <span class="font-normal normal-case">{t('item.optional')}</span></span>
					<input class="input" name="note" maxlength="200" placeholder={t('reserve.notePlaceholder')} />
				</label>
			{/if}
			{#if error}<p class="text-sm text-danger">{error}</p>{/if}
			<button class="btn-primary" disabled={busy}>
				{#if busy}<LoaderCircle size={16} class="animate-spin" />{:else}<HandHeart size={16} />{/if}
				{t('reserve.reserve')}
			</button>
		</form>
	{/if}
</Modal>
