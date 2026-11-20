<script lang="ts">
	import { page } from '$app/state';
	import { Settings2, Users, House, ShieldCheck } from '@lucide/svelte';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
	const t = useI18n().t;
	// First-time setup is a single step on its own; the dashboard comes after.
	const setup = $derived(page.url.pathname === '/admin' && page.url.searchParams.has('setup'));
	const tabs = [
		{ href: '/admin', label: 'admin.tabSetup', icon: Settings2 },
		{ href: '/admin/people', label: 'admin.tabPeople', icon: Users },
		{ href: '/admin/families', label: 'admin.tabFamilies', icon: House }
	] as const;
	const active = (href: string) => (href === '/admin' ? page.url.pathname === '/admin' : page.url.pathname.startsWith(href));
</script>

<div class="mx-auto max-w-3xl py-4">
	<div class="mb-4 flex flex-wrap items-center gap-3">
		{#if !setup}
			<h1 class="flex items-center gap-2 text-2xl font-black"><ShieldCheck class="text-accent" /> {t('admin.dashboard')}</h1>
		{/if}
		<div class="ml-auto {setup ? '' : 'hidden sm:block'}"><LanguagePicker /></div>
	</div>
	{#if !setup}
		<nav class="mb-6 flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface/60 p-1" aria-label={t('admin.dashboard')}>
			{#each tabs as tab (tab.href)}
				<a
					href={tab.href}
					class="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold whitespace-nowrap {active(tab.href)
						? 'bg-accent text-accent-ink'
						: 'text-muted hover:bg-surface-2 hover:text-ink'}"
					aria-current={active(tab.href) ? 'page' : undefined}><tab.icon size={16} /> {t(tab.label)}</a
				>
			{/each}
		</nav>
	{/if}
	{@render children()}
</div>
