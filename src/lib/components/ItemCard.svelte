<script lang="ts">
	import { enhance } from '$app/forms';
	import { ExternalLink, Pencil, Trash2, GripVertical, Users, PackageCheck } from '@lucide/svelte';
	import { formatPrice } from '#lib/price.ts';
	import { KIND_INFO } from '#lib/kinds.ts';
	import type { GiftAction, ItemReservations, ItemView, TileSize } from '#lib/types.ts';
	import ItemImage from './ItemImage.svelte';
	import ReserveControls from './ReserveControls.svelte';
	import { useI18n } from '#lib/i18n/context.ts';

	let {
		item,
		variant = 'card',
		rank,
		isOwner,
		canReserve,
		res,
		onedit,
		onreceive,
		onaction
	}: {
		item: ItemView;
		variant?: 'card' | 'row' | 'tile';
		rank?: number;
		isOwner: boolean;
		/** Signed in and not the owner. Only then is `res` meaningful. */
		canReserve: boolean;
		res?: ItemReservations;
		onedit?: (item: ItemView) => void;
		/** "I got this": the owner moves it to their received archive. */
		onreceive?: (item: ItemView) => void;
		onaction?: (action: GiftAction, item: ItemView) => void;
	} = $props();

	const i18n = useI18n();
	const t = i18n.t;
	const price = $derived(formatPrice(item.priceMin, item.priceMax, item.currency, i18n.lang));
	const host = $derived.by(() => {
		try {
			return item.url ? new URL(item.url).hostname.replace(/^www\./, '') : null;
		} catch {
			return null;
		}
	});
	const takenByOthers = $derived(
		// Not dimmed while someone is asking for co-givers: it's still joinable.
		canReserve && item.reservable && !item.unlimited && !res?.mine && (res?.reservedQty ?? 0) >= item.quantity && !res?.others.some((o) => o.seeking)
	);
	const kind = $derived(KIND_INFO[item.kind]);
	const tilt = $derived(([...item.id].reduce((h, c) => h + c.charCodeAt(0), 0) % 5) - 2);
	const medal = $derived(rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : null);
</script>

{#snippet ownerTools(cls = '')}
	{#if isOwner}
		<div class="flex items-center gap-1 {cls}">
			<button class="icon-btn size-8 bg-surface/90 backdrop-blur" onclick={() => onedit?.(item)} aria-label={t('item.edit')} title={t('item.edit')}>
				<Pencil size={14} />
			</button>
			{#if onreceive}
				<button class="icon-btn size-8 bg-surface/90 backdrop-blur hover:text-mint" onclick={() => onreceive?.(item)} aria-label={t('received.mark')} title={t('received.mark')}>
					<PackageCheck size={14} />
				</button>
			{/if}
			<form
				method="post"
				action="?/deleteItem"
				use:enhance={({ cancel }) => {
					if (!confirm(t('item.confirmDelete', { title: item.title }))) cancel();
				}}
			>
				<input type="hidden" name="id" value={item.id} />
				<button class="icon-btn size-8 bg-surface/90 backdrop-blur hover:text-danger" aria-label={t('item.delete')} title={t('item.delete')}>
					<Trash2 size={14} />
				</button>
			</form>
		</div>
	{/if}
{/snippet}

{#snippet meta()}
	<div class="flex flex-wrap items-center gap-1.5">
		{#if item.kind !== 'product'}<span class="chip"><kind.icon size={12} /> {t(`catalog.kind.${item.kind}`)}</span>{/if}
		{#if item.groupGift && item.reservable}
			<span class="chip border-gold/40 bg-gold/10 text-gold" title={t('item.groupGiftHint')}><Users size={12} /> {t('item.groupGift')}</span>
		{/if}
		{#if price}<span class="chip border-accent/30 bg-accent/10 text-accent">{price}</span>{/if}
		{#if item.unlimited}<span class="chip" title={t('item.asManyHint')}>{t('item.asMany')}</span>
		{:else if item.quantity > 1}<span class="chip" title={t('item.wantsN', { n: item.quantity })}>×{item.quantity}</span>{/if}
	</div>
{/snippet}

{#snippet actions()}
	<div class="mt-auto flex flex-col gap-2 pt-3">
		{#if canReserve && onaction}
			<ReserveControls {item} {res} {onaction} compact={variant !== 'card'} />
		{/if}
		{#if item.url}
			<a href={item.url} target="_blank" rel="noopener noreferrer nofollow" class="btn-quiet justify-start px-2 py-1 text-xs">
				<ExternalLink size={13} /> <span class="truncate">{host ?? t('item.openLink')}</span>
			</a>
		{/if}
	</div>
{/snippet}

{#if variant === 'row'}
	<article
		class="card group relative flex gap-3 p-3 transition sm:gap-4 sm:p-4 {takenByOthers ? 'opacity-55' : ''}"
		class:ring-2={!!medal}
		class:ring-gold={medal === 'gold'}
		class:ring-silver={medal === 'silver'}
		class:ring-bronze={medal === 'bronze'}
	>
		{#if rank}
			<div class="flex w-7 shrink-0 flex-col items-center justify-center sm:w-14">
				<span
					class="font-display text-3xl font-black sm:text-4xl"
					class:text-gold={medal === 'gold'}
					class:text-silver={medal === 'silver'}
					class:text-bronze={medal === 'bronze'}
					class:text-muted={!medal}>{rank}</span
				>
				{#if isOwner}<GripVertical size={16} class="text-muted/50" />{/if}
			</div>
		{/if}
		<ItemImage src={item.imagePath} title={item.title} kind={item.kind} class="size-16 shrink-0 rounded-xl sm:size-28" />
		<div class="flex min-w-0 flex-1 flex-col">
			<div class="flex items-start gap-2">
				<h3 class="min-w-0 flex-1 leading-snug font-extrabold sm:text-lg">{item.title}</h3>
				<!-- Beside the title on wider screens; on phones they get their own row below. -->
				<div class="hidden sm:block">{@render ownerTools('opacity-100 mouse:opacity-0 mouse:group-hover:opacity-100 mouse:focus-within:opacity-100')}</div>
			</div>
			{@render meta()}
			{#if item.description}<p class="mt-1 line-clamp-2 text-sm text-muted">{item.description}</p>{/if}
			<div class="sm:max-w-sm">{@render actions()}</div>
			{#if isOwner}<div class="mt-2 flex justify-end border-t border-line/60 pt-2 sm:hidden">{@render ownerTools()}</div>{/if}
		</div>
	</article>
{:else if variant === 'tile'}
	<article
		class="group relative flex size-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_14px_30px_-18px_rgb(60_40_20/0.5)] transition duration-300 hover:z-10 hover:rotate-0 hover:scale-[1.02] {takenByOthers ? 'opacity-55' : ''}"
		style:rotate="{tilt * 0.6}deg"
	>
		<span class="absolute top-2 left-1/2 z-10 size-3 -translate-x-1/2 rounded-full bg-accent shadow-[0_2px_4px_rgb(0_0_0/0.5)] ring-2 ring-white/40"></span>
		<ItemImage src={item.imagePath} title={item.title} kind={item.kind} class="aspect-square min-h-0 sm:aspect-auto sm:flex-1" />
		<div class="flex flex-col gap-1 p-2.5 sm:p-3">
			<h3 class="text-sm leading-snug font-extrabold sm:text-base" class:sm:text-xl={item.tileSize === 'l'}>{item.title}</h3>
			{@render meta()}
			{#if item.tileSize !== 's' && item.description}<p class="line-clamp-2 text-xs text-muted">{item.description}</p>{/if}
			{@render actions()}
		</div>
		{@render ownerTools('absolute top-2 right-2 opacity-100 mouse:opacity-0 mouse:group-hover:opacity-100 mouse:focus-within:opacity-100')}
		{#if isOwner}
			<form method="post" action="?/setTileSize" use:enhance class="absolute top-2 left-2 flex gap-0.5 rounded-lg bg-surface/90 p-0.5 opacity-100 backdrop-blur mouse:opacity-0 mouse:group-hover:opacity-100 mouse:focus-within:opacity-100">
				<input type="hidden" name="id" value={item.id} />
				{#each ['s', 'm', 'l'] as TileSize[] as size (size)}
					<button
						name="size"
						value={size}
						class="size-6 rounded-md text-[10px] font-black uppercase {item.tileSize === size ? 'bg-accent text-accent-ink' : 'text-muted hover:bg-surface-2'}"
						title={size === 'l' ? t('item.sizeL') : size === 'm' ? t('item.sizeM') : t('item.sizeS')}>{size}</button
					>
				{/each}
			</form>
		{/if}
	</article>
{:else}
	<article class="card group relative flex h-full flex-col overflow-hidden transition hover:-translate-y-0.5 {takenByOthers ? 'opacity-55' : ''}">
		<ItemImage src={item.imagePath} title={item.title} kind={item.kind} class="aspect-[4/3] w-full" />
		<div class="flex flex-1 flex-col gap-2 p-4">
			<h3 class="text-lg leading-snug font-extrabold">{item.title}</h3>
			{@render meta()}
			{#if item.description}<p class="line-clamp-3 text-sm text-muted">{item.description}</p>{/if}
			{@render actions()}
		</div>
		{@render ownerTools('absolute top-2 right-2 opacity-100 mouse:opacity-0 mouse:group-hover:opacity-100 mouse:focus-within:opacity-100')}
	</article>
{/if}
