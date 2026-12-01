<script lang="ts">
	import ShareToggle from '#lib/components/ShareToggle.svelte';
	import { LayoutGrid, ListOrdered, Layers, StickyNote, ArrowRight, Info, Users, Download, TriangleAlert } from '@lucide/svelte';
	import LayoutPreview from '#lib/components/LayoutPreview.svelte';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import WishlistrImport from '#lib/components/WishlistrImport.svelte';
	import { userPath } from '#lib/username.ts';
	import { PROJECT_URL } from '#lib/project.ts';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { Layout } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = useI18n();
	const t = i18n.t;
	// The admin's own note in the viewer's language, else in the other one.
	const note = $derived(data.site.welcome[i18n.lang] ?? data.site.welcome[i18n.lang === 'en' ? 'nb' : 'en']);
	let chosen = $state<Layout>('grid');

	const OPTIONS = [
		{ value: 'grid', icon: LayoutGrid, label: 'welcome.grid', text: 'welcome.gridText' },
		{ value: 'ranked', icon: ListOrdered, label: 'welcome.ranked', text: 'welcome.rankedText' },
		{ value: 'tiers', icon: Layers, label: 'welcome.tiers', text: 'welcome.tiersText' },
		{ value: 'pinboard', icon: StickyNote, label: 'welcome.pinboard', text: 'welcome.pinboardText' }
	] as const;
</script>

<svelte:head><title>{t('welcome.title')} · OpenGifts</title></svelte:head>

<div class="mx-auto max-w-4xl py-4">
	<div class="mb-4 flex justify-end"><LanguagePicker /></div>
	<div class="mb-8 grid gap-3 md:grid-cols-2">
		<aside class="flex gap-3 rounded-2xl border border-line bg-surface/70 p-4 text-sm leading-relaxed">
			<Info size={18} class="mt-0.5 shrink-0 text-accent" />
			<p>
				<strong>{t('welcome.aboutTitle')}</strong>
				{t('welcome.about')}
				{#if data.site.operator}{t('welcome.operator', { name: data.site.operator })}{/if}
				<span class="mt-2 block">
					{t('welcome.source')}
					<a href={PROJECT_URL} target="_blank" rel="noopener noreferrer" class="break-all text-accent hover:underline">{PROJECT_URL.replace('https://', '')}</a>
				</span>
			</p>
		</aside>
		<aside class="flex gap-3 rounded-2xl border border-line bg-surface/70 p-4 text-sm leading-relaxed">
			<Users size={18} class="mt-0.5 shrink-0 text-accent" />
			<div class="grid gap-2">
				<p><strong>{t('welcome.familiesTitle')}</strong></p>
				<p>{t('welcome.families1')}</p>
				<p>{t('welcome.families2')}</p>
				<p class="font-semibold">{t('welcome.families3')}</p>
			</div>
		</aside>
	</div>
	{#if note}
		<blockquote class="card mb-8 border-l-4 border-l-accent p-4">
			<p class="mb-1 text-xs font-semibold text-muted uppercase">
				{data.site.operator ? t('welcome.fromOperator', { name: data.site.operator }) : t('welcome.fromAdmin')}
			</p>
			<p class="whitespace-pre-line">{note}</p>
		</blockquote>
	{/if}
	<p class="text-sm font-semibold text-accent">{t('welcome.hello', { name: data.name })}</p>
	<h1 class="mt-1 text-3xl font-black text-balance sm:text-4xl">{t('welcome.heading')}</h1>
	<p class="mt-2 max-w-xl text-muted">{t('welcome.intro')}</p>

	{#if data.imported && !data.imported.failed}
		<section class="card mt-6 border-accent/50 p-5">
			<h2 class="flex items-center gap-2 text-lg font-extrabold"><Download size={20} class="text-accent" /> {t('welcome.importedTitle', { who: data.imported.by })}</h2>
			<p class="mt-2">{t('welcome.importedText', { who: data.imported.by, n: data.imported.imported, username: data.imported.username })}</p>
			{#if data.imported.expected && data.imported.expected > data.imported.imported}
				<p class="mt-2 flex gap-2 text-sm text-gold">
					<TriangleAlert size={16} class="mt-0.5 shrink-0" />
					{t('welcome.importedMissing', { expected: data.imported.expected, n: data.imported.imported })}
				</p>
			{/if}
			<p class="mt-2 text-sm text-muted">{t('welcome.importedReview')}</p>
			<a href={data.listHref} class="btn-primary mt-4">{t('welcome.importedOpen')} <ArrowRight size={16} /></a>
		</section>
	{/if}

	<details class="card mt-6 p-4 open:pb-5" open={!!data.imported?.failed}>
		<summary class="cursor-pointer font-extrabold">{t('welcome.importSummary')}</summary>
		<div class="mt-4">
			{#if data.imported?.failed}
				<p class="mb-3 flex gap-2 text-sm text-gold">
					<TriangleAlert size={16} class="mt-0.5 shrink-0" />
					{t('welcome.importFailed', { who: data.imported.by, username: data.imported.username })}
				</p>
			{/if}
			<WishlistrImport lists={data.importLists} hasAvatar={data.hasAvatar} initialInput={data.imported?.failed ? data.imported.username : ''} />
		</div>
	</details>

	<form method="post" class="mt-8 grid gap-6">
		<fieldset class="grid gap-4 sm:grid-cols-2">
			<legend class="sr-only">{t('welcome.layoutLegend')}</legend>
			{#each OPTIONS as o (o.value)}
				<label
					class="card flex cursor-pointer flex-col gap-3 p-4 transition hover:-translate-y-0.5 has-checked:border-accent has-checked:ring-2 has-checked:ring-accent/40 has-focus-visible:ring-2 has-focus-visible:ring-accent"
				>
					<input type="radio" name="layout" value={o.value} bind:group={chosen} class="sr-only" />
					<div class="rounded-xl bg-bg/60 p-3">
						<LayoutPreview layout={o.value} />
					</div>
					<div class="flex items-start gap-3">
						<span
							class="grid size-9 shrink-0 place-items-center rounded-xl {chosen === o.value ? 'bg-accent text-accent-ink' : 'bg-surface-2 text-muted'}"
						>
							<o.icon size={18} />
						</span>
						<span>
							<strong class="block font-display text-lg">{t(o.label)}</strong>
							<span class="text-sm text-muted">{t(o.text)}</span>
						</span>
					</div>
				</label>
			{/each}
		</fieldset>
		{#if data.list}
			<section class="card grid gap-3 p-5">
				<div>
					<h2 class="text-lg font-extrabold">{t('share.question')}</h2>
					<p class="mt-1 text-sm text-muted">{t('share.familyAlways')}</p>
				</div>
				<ShareToggle listId={data.list.id} code={data.list.shareCode} />
			</section>
		{/if}
		{#if form?.message}<p class="text-sm text-danger">{form.message}</p>{/if}
		<div class="flex flex-wrap items-center gap-4">
			<button class="btn-primary px-6 py-3 text-base">{t('welcome.continue')} <ArrowRight size={18} /></button>
			<a href={userPath(data.me?.username ?? '')} class="text-sm text-muted hover:text-ink">{t('welcome.skip')}</a>
		</div>
	</form>
</div>
