<script lang="ts">
	import { PROJECT_URL } from '#lib/project.ts';
	import '@fontsource-variable/nunito';
	import '@fontsource-variable/inter';
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import { page } from '$app/state';
	import { invalidateAll } from '$app/navigation';
	import { Gift, Users, Settings, LogOut, Plus, ChevronDown, ListChecks, PackageCheck, ShieldCheck, UserPlus } from '@lucide/svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import UpdatesBell from '#lib/components/UpdatesBell.svelte';
	import OccasionBanner from '#lib/components/OccasionBanner.svelte';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import SharingQuestion from '#lib/components/SharingQuestion.svelte';
	import { provideI18n, useI18n } from '#lib/i18n/context.ts';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
	provideI18n(() => data.lang);
	// Keep <html lang> right after switching language without a reload (screen readers use it).
	$effect(() => {
		document.documentElement.lang = data.lang;
	});
	const { t } = useI18n();
	// Visitors who haven't picked a language get Norwegian in Norway. The server can't see the
	// time zone, so the page sends it once (see src/lib/server/language.ts). Only when that turns
	// an English page Norwegian does the page reload its data, right away on the first visit.
	$effect(() => {
		try {
			const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
			const cookies = document.cookie.split('; ');
			if (!tz || cookies.includes(`tz=${encodeURIComponent(tz)}`)) return;
			document.cookie = `tz=${encodeURIComponent(tz)}; max-age=${60 * 60 * 24 * 400}; path=/; samesite=lax`;
			const chosen = cookies.some((c) => c.startsWith('lang=')) || data.me;
			if (!chosen && data.lang !== 'nb' && (tz === 'Europe/Oslo' || tz === 'Arctic/Longyearbyen')) invalidateAll();
		} catch {
			/* no Intl time zone or cookies: keep the server's guess */
		}
	});

	let menuOpen = $state(false);

	const myListHref = $derived(data.me ? `/u/${data.me.username}` : '/');
	const isActive = (prefix: string) => page.url.pathname === prefix || page.url.pathname.startsWith(prefix + '/');
	const nav = $derived(
		data.me
			? [
					{ href: myListHref, label: 'nav.myLists' as const, icon: Gift },
					{ href: '/people', label: 'nav.family' as const, icon: Users },
					{ href: '/gifts', label: 'nav.myGifts' as const, icon: ListChecks },
					{ href: '/invite', label: 'nav.invite' as const, icon: UserPlus }
				]
			: []
	);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>OpenGifts</title>
</svelte:head>

<svelte:window
	onclick={(e) => {
		if (menuOpen && !(e.target as HTMLElement).closest('[data-menu]')) menuOpen = false;
	}}
/>

<header class="sticky top-0 z-30 border-b border-line/70 bg-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-md">
	<nav class="mx-auto flex h-14 max-w-6xl items-center gap-1 px-4 sm:h-16 sm:gap-2">
		<a href={data.me ? myListHref : '/'} class="mr-2 flex items-center gap-2 font-display text-xl font-black tracking-tight">
			<span class="grid size-9 place-items-center rounded-xl bg-accent text-accent-ink shadow-[0_6px_20px_-6px_var(--accent)]">
				<Gift size={20} strokeWidth={2.5} />
			</span>
			<span>OpenGifts</span>
		</a>

		{#each nav as n (n.href)}
			<a href={n.href} class="btn-quiet hidden px-3 sm:inline-flex" class:!text-ink={isActive(n.href)}>
				<n.icon size={16} /><span class="hidden md:inline">{t(n.label)}</span>
			</a>
		{/each}

		<div class="ml-auto flex items-center gap-2">
			<span class={data.me ? 'hidden lg:block' : ''}><LanguagePicker compact /></span>
			{#if data.me && data.updates}
				<UpdatesBell data={data.updates} />
			{/if}
			{#if data.me}
				<a
					href="{myListHref}?add=1"
					class="hidden size-9 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_6px_20px_-6px_var(--accent)] transition hover:scale-105 sm:grid"
					aria-label={t('nav.addWish')}
					title={t('nav.addWish')}
				>
					<Plus size={18} strokeWidth={3} />
				</a>
				<div class="relative" data-menu>
					<button
						class="flex items-center gap-2 rounded-full p-0.5 hover:bg-surface-2 sm:py-1 sm:pr-2 sm:pl-1"
						onclick={() => (menuOpen = !menuOpen)}
						aria-expanded={menuOpen}
						aria-haspopup="menu"
						aria-label={t('nav.menu')}
					>
						<Avatar name={data.me.name} image={data.me.image} size={32} />
						<span class="hidden max-w-32 truncate text-sm font-semibold sm:inline">{data.me.name}</span>
						<ChevronDown size={14} class="hidden text-muted sm:block" />
					</button>
					{#if menuOpen}
						<div class="card absolute right-0 z-40 mt-2 w-56 overflow-hidden p-1" role="menu">
							<a href="/received" class="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-surface-2" role="menuitem" onclick={() => (menuOpen = false)}>
								<PackageCheck size={16} /> {t('received.navLink')}
							</a>
							<a href="/settings" class="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-surface-2" role="menuitem" onclick={() => (menuOpen = false)}>
								<Settings size={16} /> {t('nav.settings')}
							</a>
							{#if data.me.isAdmin}
								<a href="/admin/people" class="flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm hover:bg-surface-2" role="menuitem" onclick={() => (menuOpen = false)}>
									<ShieldCheck size={16} /> {t('admin.navLink')}
								</a>
							{/if}
							<div class="px-2 py-1.5 lg:hidden"><LanguagePicker /></div>
							<form method="post" action="/logout">
								<button class="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-surface-2" role="menuitem">
									<LogOut size={16} /> {t('nav.signOut')}
								</button>
							</form>
						</div>
					{/if}
				</div>
			{:else}
				<a href="/login" class="btn-primary">{t('nav.signIn')}</a>
			{/if}
		</div>
	</nav>
</header>
<!-- Outside the sticky header, so it scrolls away and leaves the screen to the page. -->
{#if data.nextOccasion}<OccasionBanner group={data.nextOccasion} />{/if}
{#if data.sharingQuestion}<SharingQuestion lists={data.sharingQuestion} />{/if}

<main class="mx-auto max-w-6xl px-4 pt-6 pb-28 sm:pt-8 sm:pb-24">
	{@render children()}
	<footer class="mt-16 text-center text-xs text-muted">
		<a href={PROJECT_URL} target="_blank" rel="noopener noreferrer" class="hover:text-accent hover:underline">OpenGifts</a> · {t('nav.openSource')} ·
		<a href="/privacy" class="hover:text-accent hover:underline">{t('auth.privacy')}</a>
	</footer>
</main>

{#if data.me}
	<!-- Bottom tab bar on phones -->
	<nav
		class="fixed inset-x-0 bottom-0 z-30 border-t border-line/70 bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
		aria-label={t('nav.mainMenu')}
	>
		<div class="grid grid-cols-5">
			{#each nav as n (n.href)}
				<a
					href={n.href}
					class="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold {isActive(n.href) ? 'text-accent' : 'text-muted'}"
					aria-current={isActive(n.href) ? 'page' : undefined}
				>
					<n.icon size={20} />
					{t(n.label)}
				</a>
			{/each}
			<a href="{myListHref}?add=1" class="flex flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-muted">
				<span class="-mt-0.5 grid size-7 place-items-center rounded-full bg-accent text-accent-ink"><Plus size={16} strokeWidth={3} /></span>
				{t('nav.newWish')}
			</a>
		</div>
	</nav>
{/if}
