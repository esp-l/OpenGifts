<script lang="ts">
	import { enhance } from '$app/forms';
	import { LoaderCircle, Users, UserPlus } from '@lucide/svelte';
	import { joinNames } from '#lib/dates.ts';
	import type { ItemReservations, ItemView } from '#lib/types.ts';
	import Modal from './Modal.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	const i18n = useI18n();
	const t = i18n.t;
	const names = (people: { name: string }[]) => joinNames(people.map((p) => p.name), i18n.lang);

	let {
		mode,
		item = $bindable(null),
		res,
		ownerName,
		coGivers
	}: {
		mode: 'join' | 'addPartner';
		item: ItemView | null;
		res?: ItemReservations;
		ownerName: string;
		coGivers: { id: string; name: string }[];
	} = $props();

	let open = $state(false);
	let busy = $state(false);
	let error = $state<string | null>(null);
	$effect(() => {
		open = !!item;
		error = null;
	});
	$effect(() => {
		if (!open) item = null;
	});

	const groups = $derived((res?.others ?? []).filter((o) => o.people || o.seeking));
	const taken = $derived(new Set((res?.mine?.with ?? []).map((p) => p.id)));
	const candidates = $derived(coGivers.filter((c) => !taken.has(c.id)));

	const submit = () => {
		busy = true;
		return async ({ result, update }: { result: { type: string; data?: unknown }; update: () => Promise<void> }) => {
			busy = false;
			if (result.type === 'failure') error = (result.data as { message?: string })?.message ?? t('errors.generic');
			else {
				open = false;
				await update();
			}
		};
	};
</script>

<Modal bind:open title={mode === 'join' ? t('reserve.shareTitle') : t('reserve.addPartnerTitle')} size="sm">
	{#if item}
		{#if mode === 'join'}
			<form method="post" action="?/joinReservation" class="grid gap-4" use:enhance={submit}>
				{#if groups.length === 1}
					<input type="hidden" name="reservationId" value={groups[0].reservationId} />
					<p class="text-sm">
						{t('reserve.joinQuestion', {
							who: groups[0].people ? names(groups[0].people) : t('reserve.anonymousJoin'),
							item: item.title,
							owner: ownerName
						})}
					</p>
					{#if groups[0].note}<p class="rounded-xl bg-surface-2/60 p-3 text-sm">«{groups[0].note}»</p>{/if}
				{:else}
					<p class="text-sm">{t('reserve.joinWhich', { item: item.title })}</p>
					{#each groups as g, i (g.reservationId)}
						<label class="flex items-center gap-3 rounded-xl border border-line p-3 text-sm has-checked:border-accent">
							<input type="radio" name="reservationId" value={g.reservationId} checked={i === 0} class="accent-[var(--accent)]" />
							{g.people ? names(g.people) : t('reserve.anonymousGroup')}{#if g.seeking}{t('reserve.seekingSuffix')}{/if}
						</label>
					{/each}
				{/if}
				<p class="text-xs text-muted">
					{t('reserve.joinExplain')}
				</p>
				{#if error}<p class="text-sm text-danger">{error}</p>{/if}
				<button class="btn-primary" disabled={busy}>
					{#if busy}<LoaderCircle size={16} class="animate-spin" />{:else}<Users size={16} />{/if}
					{t('reserve.yesTogether')}
				</button>
			</form>
		{:else if res?.mine}
			<form method="post" action="?/addPartner" class="grid gap-4" use:enhance={submit}>
				<input type="hidden" name="reservationId" value={res.mine.id} />
				{#if candidates.length === 0}
					<p class="text-sm text-muted">{t('reserve.noOneLeft')}</p>
				{:else}
					<p class="text-sm">{t('reserve.whoWith', { item: item.title })}</p>
					<select name="userId" class="input" required>
						{#each candidates as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
					</select>
					<p class="text-xs text-muted">{t('reserve.addExplain')}</p>
					{#if error}<p class="text-sm text-danger">{error}</p>{/if}
					<button class="btn-primary" disabled={busy}>
						{#if busy}<LoaderCircle size={16} class="animate-spin" />{:else}<UserPlus size={16} />{/if}
						{t('reserve.add')}
					</button>
				{/if}
			</form>
		{/if}
	{/if}
</Modal>
