<script lang="ts">
	import { enhance } from '$app/forms';
	import { PackageCheck, X, Undo2, Trash2, UserPlus, Lock, ExternalLink } from '@lucide/svelte';
	import ItemImage from '#lib/components/ItemImage.svelte';
	import GiversPicker from '#lib/components/GiversPicker.svelte';
	import { formatPrice } from '#lib/price.ts';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = useI18n();
	const t = i18n.t;
	const locale = $derived(i18n.lang === 'nb' ? 'nb-NO' : 'en-GB');
	const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
	const byYear = $derived(
		Object.entries(
			data.gifts.reduce<Record<string, typeof data.gifts>>((acc, g) => {
				(acc[new Date(g.receivedAt).getFullYear()] ??= []).push(g);
				return acc;
			}, {})
		).sort(([a], [b]) => Number(b) - Number(a))
	);
	let adding = $state<string | null>(null);
	const keep = () => async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
		await update({ reset: false });
		adding = null;
	};
</script>

<svelte:head><title>{t('received.title')} · OpenGifts</title></svelte:head>

<div class="mx-auto max-w-3xl py-4">
	<h1 class="flex items-center gap-2 text-3xl font-black"><PackageCheck class="text-mint" /> {t('received.title')}</h1>
	<p class="mt-2 flex items-start gap-1.5 text-muted"><Lock size={14} class="mt-1 shrink-0" /> {t('received.intro')}</p>
	{#if form && 'message' in form && form.message}<p class="mt-3 text-sm text-danger">{form.message}</p>{/if}

	{#if !data.gifts.length}
		<div class="card mt-6 p-8 text-center text-muted">{t('received.empty')}</div>
	{/if}

	{#each byYear as [year, gifts] (year)}
		<h2 class="mt-8 mb-3 text-xl font-extrabold">{year}</h2>
		<ul class="grid gap-3">
			{#each gifts as g (g.id)}
				<li class="card flex gap-4 p-4">
					<ItemImage src={g.imagePath} title={g.title} kind={g.kind} class="size-20 shrink-0 rounded-xl" />
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-start gap-2">
							<h3 class="min-w-0 flex-1 font-extrabold">{g.title}</h3>
							{#if formatPrice(g.priceMin, g.priceMax, g.currency, i18n.lang)}<span class="chip">{formatPrice(g.priceMin, g.priceMax, g.currency, i18n.lang)}</span>{/if}
						</div>
						<p class="text-xs text-muted">
							{t('received.receivedOn', { date: fmtDate(g.receivedAt), list: g.list.title })}
							{#if g.url}· <a href={g.url} target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-0.5 hover:text-accent">{t('received.link')} <ExternalLink size={10} /></a>{/if}
						</p>

						<div class="mt-2 flex flex-wrap items-center gap-1.5">
							<span class="text-xs font-semibold text-muted">{t('received.from')}</span>
							{#each g.givers as giver (giver.id)}
								<form method="post" action="?/removeGiver" use:enhance={keep}>
									<input type="hidden" name="giverId" value={giver.id} />
									<span class="chip gap-1 pr-1">
										{giver.name}
										<button class="rounded-full p-0.5 hover:bg-surface-2 hover:text-danger" aria-label={t('received.removeGiver', { name: giver.name })} title={t('received.removeGiver', { name: giver.name })}><X size={11} /></button>
									</span>
								</form>
							{:else}
								<span class="text-xs text-muted">{t('received.noGivers')}</span>
							{/each}
							<button class="chip gap-1 text-accent hover:bg-accent/10" onclick={() => (adding = adding === g.id ? null : g.id)}><UserPlus size={11} /> {t('received.addGiver')}</button>
						</div>

						{#if adding === g.id}
							<form method="post" action="?/addGivers" class="mt-3 grid gap-3 rounded-xl border border-line p-3" use:enhance={keep}>
								<input type="hidden" name="itemId" value={g.id} />
								<GiversPicker candidates={g.candidates} exclude={g.givers.map((x) => x.userId)} />
								<button class="btn-primary justify-self-start px-3 py-1.5 text-sm">{t('received.save')}</button>
							</form>
						{/if}

						<div class="mt-3 flex flex-wrap gap-2">
							<form method="post" action="?/unreceive" use:enhance>
								<input type="hidden" name="itemId" value={g.id} />
								<button class="btn-quiet px-2 py-1 text-xs"><Undo2 size={13} /> {t('received.backToList')}</button>
							</form>
							<form
								method="post"
								action="?/delete"
								use:enhance={({ cancel }) => {
									if (!confirm(t('received.confirmDelete', { title: g.title }))) cancel();
								}}
							>
								<input type="hidden" name="itemId" value={g.id} />
								<button class="btn-quiet px-2 py-1 text-xs hover:text-danger"><Trash2 size={13} /> {t('received.delete')}</button>
							</form>
						</div>
					</div>
				</li>
			{/each}
		</ul>
	{/each}
</div>
