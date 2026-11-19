<script lang="ts">
	import { Clock, KeyRound, Search, ShieldCheck, ChevronRight } from '@lucide/svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import { LOCALES } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const i18n = useI18n();
	const t = i18n.t;
	const fmt = (ms: number) => new Date(ms).toLocaleDateString(LOCALES[i18n.lang], { day: 'numeric', month: 'short', year: 'numeric' });

	let query = $state('');
	const shown = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (!q) return data.people;
		return data.people.filter((p) => [p.name, p.username, p.email].some((v) => v.toLowerCase().includes(q)));
	});
</script>

<svelte:head><title>{t('admin.tabPeople')} · {t('admin.dashboard')} · OpenGifts</title></svelte:head>

<p class="text-muted">{t('admin.peopleIntro')}</p>
<p class="mt-1 text-sm font-semibold">{t('admin.summary', { people: data.people.length, families: data.familyCount })}</p>

<label class="relative mt-4 block">
	<span class="sr-only">{t('admin.search')}</span>
	<Search size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
	<input class="input pl-9" type="search" bind:value={query} placeholder={t('admin.search')} />
</label>

<ul class="card mt-4 divide-y divide-line overflow-hidden">
	{#each shown as p (p.id)}
		<li>
			<a href="/admin/people/{p.id}" class="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
				<Avatar name={p.name} image={p.image} size={40} />
				<span class="min-w-0 flex-1">
					<span class="flex flex-wrap items-center gap-x-2">
						<strong class="truncate">{p.name}</strong>
						{#if p.isAdmin}<span class="inline-flex items-center gap-0.5 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent"><ShieldCheck size={11} /> {t('admin.isAdmin')}</span>{/if}
						{#if p.id === data.me}<span class="text-xs text-muted">({t('admin.you')})</span>{/if}
					</span>
					<span class="block truncate text-xs text-muted">@{p.username} · {p.email}</span>
					<span class="mt-1 flex flex-wrap gap-1">
						{#each p.families as f (f.id)}
							<span class="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold">{f.name}</span>
						{:else}
							<span class="text-[11px] text-muted italic">{t('admin.noFamily')}</span>
						{/each}
					</span>
					<span class="mt-1 block text-xs text-muted">{t('admin.counts', { lists: p.lists, wishes: p.wishes })} · {t('admin.lastActive', { date: fmt(p.lastActiveAt) })}</span>
					{#if p.resetLinkUntil}
						<span class="flex items-center gap-1 text-xs font-semibold text-accent"><KeyRound size={12} /> {t('admin.linkActive')}</span>
					{/if}
					{#if p.deletionSoon}
						<span class="flex items-center gap-1 text-xs font-semibold text-gold"><Clock size={12} /> {t('admin.deletionSoon', { date: fmt(p.deletesOn) })}</span>
					{/if}
				</span>
				<ChevronRight size={18} class="shrink-0 text-muted" aria-label={t('admin.manage')} />
			</a>
		</li>
	{:else}
		<li class="px-4 py-6 text-center text-sm text-muted">{t('admin.noMatches')}</li>
	{/each}
</ul>
