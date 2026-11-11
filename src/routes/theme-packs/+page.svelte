<script lang="ts">
	import { enhance } from '$app/forms';
	import { Plus, Pencil, Trash2, Palette } from '@lucide/svelte';
	import PackEditor from '#lib/components/PackEditor.svelte';
	import PackPreview from '#lib/components/PackPreview.svelte';
	import type { PackView } from '#lib/types.ts';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { t } = useI18n();
	let editorOpen = $state(false);
	let editing = $state<PackView | null>(null);
</script>

<svelte:head><title>{t('packs.pageTitle')} · OpenGifts</title></svelte:head>

<div class="mb-8 flex flex-wrap items-end justify-between gap-4">
	<div class="max-w-2xl">
		<h1 class="flex items-center gap-2 text-3xl font-black"><Palette class="text-accent" /> {t('packs.pageTitle')}</h1>
		<p class="mt-1 text-muted">
			{t('packs.intro')}
		</p>
	</div>
	<button
		class="btn-primary"
		onclick={() => {
			editing = null;
			editorOpen = true;
		}}><Plus size={16} /> {t('packs.newPack')}</button
	>
</div>

{#snippet packCard(p: PackView, mine: boolean)}
	<li class="card grid gap-3 p-3">
		<PackPreview config={p.config} mode="dark" name={p.name} background={p.background} />
		<div class="flex items-center gap-2">
			<div class="min-w-0 flex-1">
				<p class="truncate font-extrabold">{p.config.emoji} {p.name}</p>
				<p class="truncate text-xs text-muted">{mine ? (p.description ?? t('packs.yourPack')) : t('packs.by', { name: p.ownerName ?? '' })}</p>
			</div>
			{#if mine}
				<button
					class="icon-btn"
					aria-label={t('packs.editLabel', { name: p.name })}
					onclick={() => {
						editing = p;
						editorOpen = true;
					}}><Pencil size={14} /></button
				>
				<form
					method="post"
					action="?/delete"
					use:enhance={({ cancel }) => {
						if (!confirm(t('packs.confirmDelete', { name: p.name }))) cancel();
					}}
				>
					<input type="hidden" name="id" value={p.id} />
					<button class="icon-btn hover:text-danger" aria-label={t('packs.deleteLabel', { name: p.name })}><Trash2 size={14} /></button>
				</form>
			{/if}
		</div>
	</li>
{/snippet}

<h2 class="mb-3 text-lg font-extrabold">{t('packs.mine')}</h2>
{#if data.mine.length}
	<ul class="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
		{#each data.mine as p (p.id)}{@render packCard(p, true)}{/each}
	</ul>
{:else}
	<p class="mb-10 text-muted">{t('packs.noneYet')}</p>
{/if}

{#if data.family.length}
	<h2 class="mb-3 text-lg font-extrabold">{t('packs.fromFamily')}</h2>
	<ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
		{#each data.family as p (p.id)}{@render packCard(p, false)}{/each}
	</ul>
{/if}

<PackEditor bind:open={editorOpen} pack={editing} />
