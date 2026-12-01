<script lang="ts">
	import { enhance } from '$app/forms';
	import { ArrowLeft, Check, Clock, Copy, ExternalLink, Gift, KeyRound, Link2, Lock, LogOut, Shield, ShieldCheck, Trash2, Users, BookmarkPlus } from '@lucide/svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import ItemImage from '#lib/components/ItemImage.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import { LOCALES } from '#lib/i18n/index.ts';
	import { userPath } from '#lib/username.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = useI18n();
	const t = i18n.t;
	const fmt = (ms: number) => new Date(ms).toLocaleDateString(LOCALES[i18n.lang], { day: 'numeric', month: 'short', year: 'numeric' });
	const p = $derived(data.person);
	const isMe = $derived(p.id === data.me);

	let copied = $state(false);
	async function copyLink(link: string) {
		await navigator.clipboard.writeText(link);
		copied = true;
		setTimeout(() => (copied = false), 1800);
	}
	/** The wish whose placeholder form is open. */
	let openItem = $state<string | null>(null);
	const keep = () => async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => update({ reset: false });
</script>

<svelte:head><title>{p.name} · {t('admin.dashboard')} · OpenGifts</title></svelte:head>

<a href="/admin/people" class="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft size={14} /> {t('admin.allPeople')}</a>

<header class="mt-3 flex items-center gap-4">
	<Avatar name={p.name} image={p.image} size={64} />
	<div class="min-w-0">
		<h2 class="flex flex-wrap items-center gap-2 text-2xl font-black">
			{p.name}
			{#if p.isAdmin}<span class="inline-flex items-center gap-0.5 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent"><ShieldCheck size={12} /> {t('admin.isAdmin')}</span>{/if}
		</h2>
		<p class="truncate text-sm text-muted">@{p.username} · {p.email}</p>
		<p class="text-xs text-muted">{t('admin.joinedOn', { date: fmt(p.createdAt) })} · {t('admin.lastActive', { date: fmt(p.lastActiveAt) })}</p>
		{#if p.deletionSoon}
			<p class="flex items-center gap-1 text-xs font-semibold text-gold"><Clock size={12} /> {t('admin.deletionSoon', { date: fmt(p.deletesOn) })}</p>
		{/if}
	</div>
</header>

<section class="card mt-6 p-5">
	<h3 class="flex items-center gap-2 font-extrabold"><Users size={18} class="text-accent" /> {t('admin.familiesHeading')}</h3>
	<div class="mt-2 flex flex-wrap gap-1.5">
		{#each p.families as f (f.id)}
			<a href="/admin/families#{f.id}" class="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold hover:bg-line">
				{f.name}{#if f.role === 'admin'} · {t('admin.familyAdmin')}{/if}
			</a>
		{:else}
			<span class="text-sm text-muted">{t('admin.noFamily')}</span>
		{/each}
	</div>
</section>

<section class="card mt-4 grid gap-5 p-5">
	<h3 class="flex items-center gap-2 font-extrabold"><KeyRound size={18} class="text-accent" /> {t('admin.accountHeading')}</h3>
	{#if form?.accountError}<p class="text-sm text-danger">{form.accountError}</p>{/if}

	<!-- Password link -->
	<div>
		<strong class="block text-sm">{t('admin.resetTitle')}</strong>
		<p class="mt-0.5 text-sm text-muted">{t('admin.resetText', { days: data.resetDays })}</p>
		{#if form?.resetLink}
			<div class="mt-3 rounded-xl border border-accent/40 bg-accent/5 p-3">
				<p class="text-sm font-semibold">{t('admin.linkReady', { name: p.name })}</p>
				<div class="mt-2 flex gap-2">
					<input class="input flex-1 font-mono text-xs" readonly value={form.resetLink} onfocus={(e) => e.currentTarget.select()} />
					<button type="button" class="btn-primary text-sm whitespace-nowrap" onclick={() => copyLink(form!.resetLink!)}>
						{#if copied}<Check size={16} /> {t('admin.copied')}{:else}<Copy size={16} /> {t('admin.copy')}{/if}
					</button>
				</div>
			</div>
		{:else if p.resetLinkUntil}
			<p class="mt-2 text-sm font-semibold text-accent">{t('admin.linkUntil', { date: fmt(p.resetLinkUntil) })}</p>
		{/if}
		<div class="mt-3 flex flex-wrap gap-2">
			<form method="post" action="?/makeLink" use:enhance={keep}>
				<button class="btn-ghost text-sm"><KeyRound size={16} /> {p.resetLinkUntil ? t('admin.makeNewLink') : t('admin.makeLink')}</button>
			</form>
			{#if p.resetLinkUntil}
				<form method="post" action="?/cancelLink" use:enhance={keep}>
					<button class="btn-quiet text-sm">{t('admin.cancelLink')}</button>
				</form>
			{/if}
		</div>
	</div>

	<!-- Sign out everywhere -->
	<div class="border-t border-line pt-4">
		<strong class="block text-sm">{t('admin.signOutTitle')}</strong>
		<p class="mt-0.5 text-sm text-muted">{t('admin.signOutText')}</p>
		<form
			method="post"
			action="?/signOut"
			class="mt-2 flex flex-wrap items-center gap-3"
			use:enhance={({ cancel }) => {
				if (!confirm(t('admin.confirmSignOut', { name: p.name }))) cancel();
				return keep();
			}}
		>
			<button class="btn-ghost text-sm"><LogOut size={16} /> {t('admin.signOut')}</button>
			{#if form?.signedOut !== undefined}<span class="flex items-center gap-1 text-sm text-mint"><Check size={16} /> {t('admin.signedOut', { n: form.signedOut })}</span>{/if}
		</form>
	</div>

	{#if !isMe}
		<!-- Admin rights -->
		<div class="border-t border-line pt-4">
			<strong class="block text-sm">{t('admin.adminTitle')}</strong>
			<p class="mt-0.5 text-sm text-muted">{t('admin.adminText')}</p>
			<form
				method="post"
				action="?/setAdmin"
				class="mt-2"
				use:enhance={({ cancel }) => {
					if (!confirm(p.isAdmin ? t('admin.confirmRemove', { name: p.name }) : t('admin.confirmMake', { name: p.name }))) cancel();
					return keep();
				}}
			>
				<input type="hidden" name="admin" value={String(!p.isAdmin)} />
				<button class="btn-ghost text-sm">
					{#if p.isAdmin}<Shield size={16} /> {t('admin.removeAdmin')}{:else}<ShieldCheck size={16} /> {t('admin.makeAdmin')}{/if}
				</button>
			</form>
		</div>

		<!-- Delete -->
		<div class="border-t border-line pt-4">
			<strong class="block text-sm text-danger">{t('admin.deleteTitle')}</strong>
			<p class="mt-0.5 text-sm text-muted">{t('admin.deleteText')}</p>
			<form
				method="post"
				action="?/deleteUser"
				class="mt-2"
				use:enhance={({ cancel }) => {
					if (!confirm(t('admin.confirmDelete', { name: p.name }))) cancel();
					return keep();
				}}
			>
				<button class="btn-ghost text-sm text-danger"><Trash2 size={16} /> {t('admin.deleteUser')}</button>
			</form>
		</div>
	{/if}
</section>

<section class="mt-6">
	<h3 class="flex items-center gap-2 text-lg font-extrabold"><Gift size={18} class="text-accent" /> {t('admin.listsHeading')}</h3>
	<p class="mt-1 text-sm text-muted">{t('admin.placeholderIntro', { name: p.name })}</p>

	{#each data.lists as list (list.id)}
		<div class="card mt-4 p-4">
			<div class="flex flex-wrap items-baseline gap-x-2">
				<strong>{list.title}</strong>
				{#if list.createdBy}<span class="text-xs text-muted">{t('admin.sharedListBy', { name: list.createdBy })}</span>{/if}
				{#if list.audience === 'some'}<span class="inline-flex items-center gap-0.5 text-xs text-muted"><Lock size={11} /> {t('admin.someFamilies')}</span>{/if}
				{#if list.shared}<span class="inline-flex items-center gap-0.5 text-xs text-muted"><Link2 size={11} /> {t('admin.shareLinkOn')}</span>{/if}
				<a href={userPath(list.creatorUsername, list.slug)} class="ml-auto inline-flex items-center gap-1 text-xs text-muted hover:text-ink"><ExternalLink size={12} /> {t('admin.openList')}</a>
			</div>
			<ul class="mt-2 divide-y divide-line">
				{#each list.items as it (it.id)}
					<li class="py-2">
						<div class="flex items-center gap-3">
							<ItemImage src={it.imagePath} title={it.title} class="size-10 shrink-0 rounded-lg" />
							<span class="min-w-0 flex-1 truncate text-sm font-semibold">{it.title}</span>
							{#if !it.reservable}
								<span class="text-xs text-muted">{t('admin.notReservable')}</span>
							{:else if openItem !== it.id}
								<button type="button" class="btn-quiet px-2 py-1 text-xs whitespace-nowrap" onclick={() => (openItem = it.id)}>
									<BookmarkPlus size={14} /> {t('admin.addPlaceholder')}
								</button>
							{/if}
						</div>
						{#if form?.itemId === it.id && form?.placeholderAdded}
							<p class="mt-1 flex items-center gap-1 text-xs text-mint"><Check size={14} /> {t('admin.placeholderAdded', { title: form.placeholderAdded })}</p>
						{/if}
						{#if form?.itemId === it.id && form?.placeholderError}
							<p class="mt-1 text-xs text-danger">{form.placeholderError}</p>
						{/if}
						{#if openItem === it.id}
							<form
								method="post"
								action="?/placeholder"
								class="mt-2 grid gap-3 rounded-xl bg-surface-2 p-3 sm:grid-cols-2"
								use:enhance={() =>
									async ({ result, update }) => {
										if (result.type === 'success') openItem = null;
										await update();
									}}
							>
								<input type="hidden" name="itemId" value={it.id} />
								<label>
									<span class="label">{t('admin.placeholderSource')}</span>
									<input class="input" name="source" value="Wishlistr" maxlength="40" required list="placeholder-sources" />
								</label>
								<label>
									<span class="label">{t('admin.placeholderName')}</span>
									<input class="input" name="name" maxlength="80" />
									<span class="mt-1 block text-xs text-muted">{t('admin.placeholderNameHint')}</span>
								</label>
								<label class="sm:col-span-2">
									<span class="label">{t('admin.placeholderComment')}</span>
									<input class="input" name="comment" maxlength="300" />
								</label>
								<div class="flex gap-2 sm:col-span-2">
									<button class="btn-primary text-sm"><BookmarkPlus size={16} /> {t('admin.placeholderSave')}</button>
									<button type="button" class="btn-quiet text-sm" onclick={() => (openItem = null)}>{t('nav.close')}</button>
								</div>
							</form>
						{/if}
					</li>
				{:else}
					<li class="py-2 text-sm text-muted">{t('admin.noWishes')}</li>
				{/each}
			</ul>
		</div>
	{:else}
		<p class="mt-4 text-sm text-muted">{t('admin.noLists')}</p>
	{/each}
	<datalist id="placeholder-sources"><option value="Wishlistr"></option></datalist>
</section>
