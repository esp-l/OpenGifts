<script lang="ts">
	import '#lib/themes.css';
	import { enhance } from '$app/forms';
	import { invalidateAll, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import {
		Plus,
		Settings2,
		Link as LinkIcon,
		Check,
		LayoutGrid,
		ListOrdered,
		Layers,
		StickyNote,
		Cake,
		MapPin,
		Link2,
		ChevronUp,
		ChevronDown,
		Pencil,
		Trash2,
		Gift,
		Users,
		Download,
		ShieldCheck
	} from '@lucide/svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import ItemCard from '#lib/components/ItemCard.svelte';
	import ItemModal from '#lib/components/ItemModal.svelte';
	import ListSettingsModal from '#lib/components/ListSettingsModal.svelte';
	import ReserveModal from '#lib/components/ReserveModal.svelte';
	import ReceivedModal from '#lib/components/ReceivedModal.svelte';
	import ShareGiftModal from '#lib/components/ShareGiftModal.svelte';
	import SortableZone from '#lib/components/SortableZone.svelte';
	import Countdown from '#lib/components/Countdown.svelte';
	import { formatBirthday, joinNames, possessive } from '#lib/dates.ts';
	import { useI18n } from '#lib/i18n/context.ts';
	import { userPath } from '#lib/username.ts';
	import type { MessageKey } from '#lib/i18n/index.ts';
	import { formatPrice } from '#lib/price.ts';
	const i18n = useI18n();
	const t = i18n.t;
	// "Visible to all your families", "Visible to Venner + share link"…
	const visibleTo = $derived.by(() => {
		const s = data.sharing;
		if (!s) return '';
		const chosen = s.families.filter((f) => s.chosen.includes(f.id)).map((f) => f.name);
		const base =
			s.audience === 'all' ? t('share.visibleAll') : chosen.length ? t('share.visibleSome', { names: joinNames(chosen, i18n.lang) }) : t('share.visibleOwners');
		return base + (s.shareCode ? t('share.plusLink') : '');
	});
	import { FONT_INFO, fontOptions, resolveFont } from '#lib/fonts.ts';
	import { priceSortKey } from '#lib/price.ts';
	import type { GiftAction, ItemView, Layout, TierView } from '#lib/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const canReserve = $derived(!!data.reservations);
	const pack = $derived(data.themePack);
	// Set when the list uses a theme pack (its font) or a font other than the theme's own.
	const listFont = $derived(
		pack
			? resolveFont(fontOptions(data.wishlist.theme, pack.config.font), data.wishlist.font)
			: data.wishlist.font
				? resolveFont(fontOptions(data.wishlist.theme), data.wishlist.font)
				: null
	);
	// Pack colours are validated hex values (see $lib/themepack.ts), passed as fixed custom properties.
	const packStyle = $derived(pack ? Object.entries(pack.vars).map(([k, v]) => `${k}:${v}`).join(';') : undefined);
	// "Kari", or "Kari og Ola" on a shared list.
	const firstName = $derived(joinNames(data.owners.map((o) => o.name.split(' ')[0]), i18n.lang));

	// ----- modals -----
	let itemModalOpen = $state(false);
	let editing = $state<ItemView | null>(null);
	let addToTier = $state<string | null>(null);
	let settingsOpen = $state(false);
	let newListOpen = $state(false);
	let reserving = $state<ItemView | null>(null);
	let receiving = $state<ItemView | null>(null);
	let joining = $state<ItemView | null>(null);
	let partnering = $state<ItemView | null>(null);

	function openAdd(tierId: string | null = null) {
		editing = null;
		addToTier = tierId;
		itemModalOpen = true;
	}
	function openEdit(item: ItemView) {
		editing = item;
		itemModalOpen = true;
	}
	function onaction(action: GiftAction, item: ItemView) {
		if (action === 'reserve') reserving = item;
		else if (action === 'join') joining = item;
		else partnering = item;
	}

	// "+" in the header links here with ?add=1
	$effect(() => {
		if (data.isOwner && page.url.searchParams.has('add')) {
			openAdd();
			const url = new URL(page.url.href);
			url.searchParams.delete('add');
			replaceState(url, {});
		}
	});

	// ----- ordering -----
	async function move(id: string, prevId: string | null, nextId: string | null, zoneId: string | null) {
		await fetch(`/api/items/${id}/move`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ prevId, nextId, ...(data.wishlist.layout === 'tiers' ? { tierId: zoneId } : {}) })
		});
		await invalidateAll();
	}

	const tierZones = $derived.by(() => {
		const known = new Set(data.tiers.map((t) => t.id));
		const zones: { tier: TierView | null; items: ItemView[] }[] = data.tiers.map((t) => ({
			tier: t,
			items: data.items.filter((i) => i.tierId === t.id)
		}));
		const loose = data.items.filter((i) => !i.tierId || !known.has(i.tierId));
		if (loose.length || data.tiers.length === 0) zones.push({ tier: null, items: loose });
		return zones;
	});
	const TIER_COLORS = ['#ff7f7f', '#ffbf7f', '#ffdf7f', '#bfef7f', '#7fbfff', '#bf9fff', '#ff9fd8'];

	// ----- viewer-only views (never change the owner's order) -----
	type View = 'list' | 'price' | 'available';
	let view = $state<View>('list');
	const nok = (ore: number, to?: number) => formatPrice(ore, to ?? null, 'NOK', i18n.lang)!;
	const PRICE_BUCKETS = $derived([
		{ label: t('list.priceUnder', { amount: nok(30000) }), max: 30000 },
		{ label: nok(30000, 100000), max: 100000 },
		{ label: nok(100000, 300000), max: 300000 },
		{ label: t('list.priceOver', { amount: nok(300000) }), max: Infinity }
	]);
	const priceGroups = $derived.by(() => {
		const groups = PRICE_BUCKETS.map((b) => ({ label: b.label, items: [] as ItemView[] }));
		const none: ItemView[] = [];
		for (const item of data.items) {
			const p = priceSortKey(item.priceMin, item.priceMax);
			if (p == null || item.currency !== 'NOK') none.push(item);
			else groups[PRICE_BUCKETS.findIndex((b) => p < b.max)].items.push(item);
		}
		for (const g of groups) g.items.sort((a, b) => (priceSortKey(a.priceMin, a.priceMax) ?? 0) - (priceSortKey(b.priceMin, b.priceMax) ?? 0));
		return [...groups, { label: t('list.noPrice'), items: none }].filter((g) => g.items.length);
	});
	const availableFirst = $derived.by(() => {
		const r = data.reservations;
		if (!r) return data.items;
		const open = (i: ItemView) =>
			i.reservable && !r[i.id]?.mine && (i.unlimited || (r[i.id]?.reservedQty ?? 0) < i.quantity);
		return [...data.items.filter(open), ...data.items.filter((i) => !open(i))];
	});

	const LAYOUT_OPTIONS: { value: Layout; label: MessageKey; icon: typeof LayoutGrid }[] = [
		{ value: 'grid', label: 'list.layoutGrid', icon: LayoutGrid },
		{ value: 'ranked', label: 'list.layoutRanked', icon: ListOrdered },
		{ value: 'tiers', label: 'list.layoutTiers', icon: Layers },
		{ value: 'pinboard', label: 'list.layoutPinboard', icon: StickyNote }
	];

	// ----- misc -----
	let copied = $state(false);
	async function copyLink() {
		await navigator.clipboard.writeText(`${location.origin}${page.url.pathname}`);
		copied = true;
		setTimeout(() => (copied = false), 1800);
	}
	let editingTier = $state<string | null>(null);

	// Fixed row heights only from `sm` up; on phones tiles take their natural height.
	const tileClass = (item: ItemView) =>
		item.tileSize === 'l' ? 'col-span-2 sm:row-span-4' : item.tileSize === 'm' ? 'sm:row-span-3' : 'sm:row-span-2';
</script>

<svelte:head>
	<title>{data.wishlist.title} · {data.owner.name}</title>
</svelte:head>

{#snippet card(item: ItemView, variant: 'card' | 'row' | 'tile' = 'card', rank?: number)}
	<ItemCard
		{item}
		{variant}
		{rank}
		isOwner={data.isOwner}
		{canReserve}
		res={data.reservations?.[item.id]}
		onedit={openEdit}
		onreceive={(i) => (receiving = i)}
		{onaction}
	/>
{/snippet}

{#snippet emptyState()}
	<div class="card grid place-items-center gap-3 px-6 py-16 text-center">
		<span class="grid size-14 place-items-center rounded-2xl bg-accent/15 text-accent"><Gift size={28} /></span>
		{#if data.isOwner}
			<h3 class="text-xl font-extrabold">{t('list.emptyOwnTitle')}</h3>
			<p class="max-w-sm text-muted">{t('list.emptyOwnText')}</p>
			<button class="btn-primary mt-2" onclick={() => openAdd()}><Plus size={16} /> {t('list.addFirst')}</button>
		{:else}
			<h3 class="text-xl font-extrabold">{t('list.emptyTitle')}</h3>
			<p class="text-muted">{t('list.emptyText', { name: firstName })}</p>
		{/if}
	</div>
{/snippet}

{#snippet gridOf(items: ItemView[])}
	<div class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
		{#each items as item (item.id)}{@render card(item)}{/each}
	</div>
{/snippet}

<div
	class="list-theme {pack ? `theme-pack deco-${pack.config.decoration}` : `theme-${data.wishlist.theme}`}"
	style={packStyle}
	class:has-font={!!listFont}
	class:has-body-font={!!listFont && FONT_INFO[listFont].body}
	style:--list-font={listFont ? FONT_INFO[listFont].display : undefined}
>
	{#if pack?.background}
		<div class="pack-background" style:background-image="url('{pack.background}')" aria-hidden="true"></div>
	{/if}
	<!-- Profile -->
	<section class="mb-6 flex flex-wrap items-center gap-x-5 gap-y-4 sm:mb-8 sm:gap-6">
		<span class="sm:hidden"><Avatar name={data.owner.name} image={data.owner.image} size={72} class="ring-4" /></span>
		<span class="hidden sm:block"><Avatar name={data.owner.name} image={data.owner.image} size={104} class="ring-4" /></span>
		<div class="min-w-0 flex-1">
			<h1 class="text-2xl font-black sm:text-4xl">{data.owner.name}</h1>
			<div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
				{#if data.owner.location}<span class="flex items-center gap-1"><MapPin size={14} /> {data.owner.location}</span>{/if}
				{#if data.owner.birthday}
					<span class="flex items-center gap-1"><Cake size={14} /> {formatBirthday(data.owner.birthday, i18n.lang)}</span>
				{/if}
			</div>
			{#if data.me?.id === data.owner.id}
				<a href="/settings" class="btn-ghost mt-3 px-3 py-1.5 text-xs">{t('list.editProfile')}</a>
			{/if}
			{#if data.me?.isAdmin}
				<!-- Site admins: password link, placeholder reservations etc. for this person. -->
				<a href="/admin/people/{data.owner.id}" class="btn-quiet mt-3 px-3 py-1.5 text-xs"><ShieldCheck size={14} /> {t('admin.navLink')}</a>
			{/if}
		</div>
		<dl class="hidden gap-6 text-right sm:flex">
			<div>
				<dt class="text-xs text-muted">{t('list.wishes')}</dt>
				<dd class="font-display text-3xl font-black text-accent">{data.itemCount}</dd>
			</div>
			<div>
				<dt class="text-xs text-muted">{t('list.lists')}</dt>
				<dd class="font-display text-3xl font-black text-accent">{data.wishlists.length}</dd>
			</div>
		</dl>
	</section>

	<!-- List tabs -->
	{#if data.wishlists.length > 1 || data.isOwner}
		<nav class="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1" aria-label={t('list.listsNav')}>
			{#each data.wishlists as w (w.id)}
				<a
					href={w.href}
					class="shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition {w.id === data.wishlist.id
						? 'border-accent bg-accent text-accent-ink'
						: 'border-line bg-surface/60 text-muted hover:text-ink'}"
					aria-current={w.id === data.wishlist.id ? 'page' : undefined}
				>
					{w.title}
					{#if w.coOwned}<Users size={11} class="ml-1 inline" />{/if}
					{#if w.shared && data.isOwner}<Link2 size={11} class="ml-1 inline" />{/if}
				</a>
			{/each}
			{#if data.isOwner}
				<button class="shrink-0 rounded-full border border-dashed border-line px-4 py-1.5 text-sm font-semibold text-muted hover:text-ink" onclick={() => (newListOpen = true)}>
					<Plus size={13} class="inline" /> {t('list.newList')}
				</button>
			{/if}
		</nav>
	{/if}

	<div class="theme-banner" aria-hidden="true"></div>

	<Countdown groups={data.countdown} ownerName={data.owner.name} />

	<!-- List header -->
	<section class="mb-6 flex flex-wrap items-end gap-2 sm:gap-3">
		<div class="mr-auto w-full min-w-0 sm:w-auto">
			<h2 class="text-2xl font-black sm:text-3xl">{data.wishlist.title}</h2>
			{#if data.owners.length > 1}
				<p class="mt-1 flex items-center gap-2 text-sm text-muted">
					<span class="flex">
						{#each data.owners as o, i (o.id)}
							<span class={i > 0 ? '-ml-2' : ''}><Avatar name={o.name} image={o.image} size={24} class="ring-bg!" /></span>
						{/each}
					</span>
					{t('list.sharedWith')} <a href={userPath(data.owners[0].username)} class="font-semibold text-ink hover:underline">{data.owners[0].name}</a>
					{#each data.owners.slice(1) as o, i (o.id)}
						{i === data.owners.length - 2 ? ` ${t('time.and')} ` : ', '}<a href={userPath(o.username)} class="font-semibold text-ink hover:underline">{o.name}</a>
					{/each}
				</p>
			{/if}
			{#if data.wishlist.description}<p class="mt-1 max-w-2xl whitespace-pre-line text-muted">{data.wishlist.description}</p>{/if}
			{#if data.sharing}
				<!-- Only the owners see who the list is shown to. -->
				<button class="mt-2 inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/60 px-2.5 py-1 text-xs font-semibold text-muted hover:text-ink" onclick={() => (settingsOpen = true)}>
					{#if data.sharing.shareCode}<Link2 size={12} />{:else}<Users size={12} />{/if}
					{visibleTo}
				</button>
			{/if}
		</div>

		{#if data.isOwner}
			<button class="btn-primary hidden sm:inline-flex" onclick={() => openAdd()}><Plus size={16} /> {t('nav.newWish')}</button>
			<form method="post" action="?/setLayout" use:enhance class="flex rounded-xl border border-line bg-surface/60 p-0.5">
				{#each LAYOUT_OPTIONS as opt (opt.value)}
					<button
						name="layout"
						value={opt.value}
						class="grid size-8 place-items-center rounded-lg transition {data.wishlist.layout === opt.value
							? 'bg-accent text-accent-ink'
							: 'text-muted hover:text-ink'}"
						title={t(opt.label)}
						aria-label={t(opt.label)}
						aria-pressed={data.wishlist.layout === opt.value}><opt.icon size={16} /></button
					>
				{/each}
			</form>
			<button class="icon-btn" onclick={() => (settingsOpen = true)} title={t('list.listSettings')} aria-label={t('list.listSettings')}>
				<Settings2 size={16} />
			</button>
		{:else if data.items.length > 1}
			<div class="flex max-w-full overflow-x-auto rounded-xl border border-line bg-surface/60 p-0.5 text-xs font-semibold">
				{#each [{ v: 'list', l: t('list.order', { who: possessive(firstName, i18n.lang) }) }, { v: 'price', l: t('list.byPrice') }, ...(canReserve ? [{ v: 'available', l: t('list.availableFirst') }] : [])] as o (o.v)}
					<button
						class="shrink-0 rounded-lg px-3 py-1.5 transition {view === o.v ? 'bg-accent text-accent-ink' : 'text-muted hover:text-ink'}"
						onclick={() => (view = o.v as View)}>{o.l}</button
					>
				{/each}
			</div>
		{/if}
		<button class="icon-btn" onclick={copyLink} title={t('list.copyLink')} aria-label={t('list.copyLink')}>
			{#if copied}<Check size={16} class="text-mint" />{:else}<LinkIcon size={16} />{/if}
		</button>
	</section>

	{#if data.importNotice}
		<div class="card mb-5 flex flex-wrap items-center gap-3 border-accent/50 p-4 text-sm">
			<Download size={18} class="shrink-0 text-accent" />
			<p class="min-w-0 flex-1">{t('list.importedBanner', { who: data.importNotice.by, n: data.importNotice.imported })}</p>
			<form method="post" action="?/dismissImportNotice" use:enhance>
				<button class="btn-primary px-3 py-1.5 text-xs"><Check size={14} /> {t('list.importedLooksGood')}</button>
			</form>
		</div>
	{/if}
	{#if data.isOwner && data.items.length > 1}
		<p class="-mt-3 mb-5 text-xs text-muted">
			{t('list.dragHint')}
		</p>
	{/if}
	{#if !data.isOwner && !data.me}
		<p class="mb-5 text-sm text-muted"><a href="/login?next={page.url.pathname}" class="text-accent hover:underline">{t('list.signIn')}</a> {t('list.signInToReserve')}</p>
	{/if}

	<!-- Items -->
	{#if data.items.length === 0 && data.wishlist.layout !== 'tiers'}
		{@render emptyState()}
	{:else if view === 'price' && !data.isOwner}
		{#each priceGroups as g (g.label)}
			<h3 class="mt-8 mb-4 text-lg font-extrabold first:mt-0">{g.label}</h3>
			{@render gridOf(g.items)}
		{/each}
	{:else if view === 'available' && !data.isOwner}
		{@render gridOf(availableFirst)}
	{:else if data.wishlist.layout === 'ranked'}
		<SortableZone items={data.items} disabled={!data.isOwner} onmove={move} class="flex flex-col gap-3">
			{#snippet children(item, i)}{@render card(item, 'row', i + 1)}{/snippet}
		</SortableZone>
	{:else if data.wishlist.layout === 'pinboard'}
		<SortableZone
			items={data.items}
			disabled={!data.isOwner}
			onmove={move}
			itemClass={tileClass}
			class="grid grid-flow-dense grid-cols-2 gap-3 sm:auto-rows-[118px] sm:grid-cols-3 sm:gap-4 lg:grid-cols-4"
		>
			{#snippet children(item)}{@render card(item, 'tile')}{/snippet}
		</SortableZone>
	{:else if data.wishlist.layout === 'tiers'}
		<div class="flex flex-col gap-4">
			{#each tierZones as zone, zi (zone.tier?.id ?? 'loose')}
				{#if data.isOwner || zone.items.length}
					<section class="card flex flex-col overflow-hidden sm:flex-row">
						<header
							class="flex shrink-0 items-center gap-2 px-4 py-3 text-[#2a1d33] sm:w-44 sm:flex-col sm:items-start sm:justify-center sm:py-4"
							style:background={zone.tier ? TIER_COLORS[zi % TIER_COLORS.length] : 'var(--surface-3)'}
							style:color={zone.tier ? undefined : 'var(--text)'}
						>
							{#if zone.tier && editingTier === zone.tier.id}
								<form
									method="post"
									action="?/updateTier"
									class="flex w-full flex-col gap-1"
									use:enhance={() =>
										async ({ update }) => {
											editingTier = null;
											await update();
										}}
								>
									<input type="hidden" name="id" value={zone.tier.id} />
									<div class="flex gap-1">
										<input name="emoji" value={zone.tier.emoji} class="w-10 rounded-lg bg-white/70 px-1 text-center" maxlength="8" aria-label={t('list.tierEmoji')} />
										<input name="name" value={zone.tier.name} class="min-w-0 flex-1 rounded-lg bg-white/70 px-2 font-bold" maxlength="40" required aria-label={t('list.tierName')} />
									</div>
									<button class="rounded-lg bg-black/15 px-2 py-0.5 text-xs font-bold">{t('list.save')}</button>
								</form>
							{:else}
								<span class="text-2xl">{zone.tier?.emoji ?? '📦'}</span>
								<span class="font-display text-lg leading-tight font-black">{zone.tier?.name ?? t('list.unsorted')}</span>
								{#if data.isOwner && zone.tier}
									<div class="ml-auto flex gap-0.5 opacity-70 sm:ml-0">
										<button class="rounded p-1 hover:bg-black/10" onclick={() => (editingTier = zone.tier!.id)} aria-label={t('list.rename')}><Pencil size={13} /></button>
										<form method="post" action="?/moveTier" use:enhance class="contents">
											<input type="hidden" name="id" value={zone.tier.id} />
											<button name="dir" value="up" class="rounded p-1 hover:bg-black/10" aria-label={t('list.moveUp')}><ChevronUp size={13} /></button>
											<button name="dir" value="down" class="rounded p-1 hover:bg-black/10" aria-label={t('list.moveDown')}><ChevronDown size={13} /></button>
										</form>
										<form
											method="post"
											action="?/deleteTier"
											use:enhance={({ cancel }) => {
												if (!confirm(t('list.confirmDeleteTier', { name: zone.tier!.name }))) cancel();
											}}
										>
											<input type="hidden" name="id" value={zone.tier.id} />
											<button class="rounded p-1 hover:bg-black/10" aria-label={t('list.deleteTier')}><Trash2 size={13} /></button>
										</form>
									</div>
								{/if}
							{/if}
						</header>
						<div class="flex-1 p-3">
							<SortableZone
								items={zone.items}
								zoneId={zone.tier?.id ?? null}
								disabled={!data.isOwner}
								onmove={move}
								class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
							>
								{#snippet children(item)}{@render card(item)}{/snippet}
								{#snippet empty()}
									{#if data.isOwner}
										<button
											class="col-span-full grid h-24 place-items-center rounded-xl border border-dashed border-line text-sm text-muted hover:text-ink"
											onclick={() => openAdd(zone.tier?.id ?? null)}>{t('list.dropHere')}</button
										>
									{/if}
								{/snippet}
							</SortableZone>
						</div>
					</section>
				{/if}
			{/each}
			{#if data.isOwner}
				<form method="post" action="?/addTier" use:enhance>
					<button class="btn-ghost w-full border-dashed"><Plus size={16} /> {t('list.newTier')}</button>
				</form>
			{/if}
			{#if !data.isOwner && data.items.length === 0}{@render emptyState()}{/if}
		</div>
	{:else}
		<SortableZone items={data.items} disabled={!data.isOwner} onmove={move} class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
			{#snippet children(item)}{@render card(item)}{/snippet}
		</SortableZone>
	{/if}

	{#if data.isOwner && data.items.length > 0}
		<div class="mt-10 flex justify-center">
			<button class="btn-primary px-6" onclick={() => openAdd()}><Plus size={16} /> {t('nav.newWish')}</button>
		</div>
	{/if}
</div>

{#if data.isOwner}
	<ItemModal
		bind:open={itemModalOpen}
		item={editing}
		tiers={data.wishlist.layout === 'tiers' ? data.tiers : []}
		defaultTierId={addToTier}
	/>
	<ListSettingsModal
		bind:open={settingsOpen}
		list={data.wishlist}
		canDelete={data.wishlists.filter((w) => !w.coOwned).length > 1}
		owners={data.owners}
		candidates={data.coOwnerCandidates}
		meId={data.me?.id ?? null}
		isCreator={data.isCreator}
		packs={data.packs ?? []}
		sharing={data.sharing}
	/>
	<ListSettingsModal bind:open={newListOpen} packs={data.packs ?? []} sharing={data.sharing} />
{/if}
{#if data.isOwner && data.giverCandidates}
	<ReceivedModal bind:item={receiving} candidates={data.giverCandidates} />
{/if}
{#if canReserve}
	<ReserveModal bind:item={reserving} res={reserving ? data.reservations?.[reserving.id] : undefined} ownerName={firstName} />
	<ShareGiftModal mode="join" bind:item={joining} res={joining ? data.reservations?.[joining.id] : undefined} ownerName={firstName} coGivers={data.coGivers ?? []} />
	<ShareGiftModal
		mode="addPartner"
		bind:item={partnering}
		res={partnering ? data.reservations?.[partnering.id] : undefined}
		ownerName={firstName}
		coGivers={data.coGivers ?? []}
	/>
{/if}
