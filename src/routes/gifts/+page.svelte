<script lang="ts">
	import { enhance } from '$app/forms';
	import { Check, ExternalLink, X, TriangleAlert, Users, Megaphone, PackageCheck } from '@lucide/svelte';
	import PeopleBubbles from '#lib/components/PeopleBubbles.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import ItemImage from '#lib/components/ItemImage.svelte';
	import { birthdayLabel, daysUntilBirthday, joinNames } from '#lib/dates.ts';
	import { formatPrice } from '#lib/price.ts';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const i18n = useI18n();
	const t = i18n.t;
	const names = (list: string[]) => joinNames(list, i18n.lang);
	const price = (p: { priceMin: number | null; priceMax: number | null; currency: string }) => formatPrice(p.priceMin, p.priceMax, p.currency, i18n.lang);

	// One group per set of owners, so a couple's shared list gets its own heading.
	const byPerson = $derived.by(() => {
		type G = (typeof data.gifts)[number];
		const map = new Map<string, { key: string; owner: G['owner']; owners: G['owners']; gifts: G[] }>();
		for (const g of data.gifts) {
			const key = g.owners.map((o) => o.id).join('+');
			const entry = map.get(key) ?? { key, owner: g.owner, owners: g.owners, gifts: [] };
			entry.gifts.push(g);
			map.set(key, entry);
		}
		return [...map.values()];
	});
	const total = $derived(data.gifts.filter((g) => !g.removed).length);
	const bought = $derived(data.gifts.filter((g) => !g.removed && g.purchased).length);
</script>

<svelte:head><title>{t('pages.giftsTitle')} · OpenGifts</title></svelte:head>

<div class="mb-8 flex flex-wrap items-end justify-between gap-4">
	<div>
		<h1 class="text-3xl font-black">{t('pages.giftsTitle')}</h1>
		<p class="text-muted">{t('pages.giftsIntro')}</p>
		{#if total}<p class="mt-1 flex items-center gap-1.5 text-sm text-muted"><Check size={14} class="text-mint" /> {t('pages.boughtHint')}</p>{/if}
	</div>
	{#if total}
		<div class="min-w-48">
			<div class="mb-1 flex justify-between text-xs font-semibold text-muted"><span>{t('pages.bought')}</span><span>{t('pages.ofTotal', { n: bought, total })}</span></div>
			<div class="h-2 overflow-hidden rounded-full bg-surface-2">
				<div class="h-full rounded-full bg-mint transition-all" style:width="{(bought / total) * 100}%"></div>
			</div>
		</div>
	{/if}
</div>

{#if data.seeking.length}
	<section class="mb-10">
		<h2 class="mb-1 flex items-center gap-2 text-lg font-extrabold"><Megaphone size={18} class="text-accent" /> {t('pages.seekingTitle')}</h2>
		<p class="mb-3 text-sm text-muted">{t('pages.seekingIntro')}</p>
		<ul class="grid gap-3 md:grid-cols-2">
			{#each data.seeking as s (s.reservationId)}
				{@const sPrice = price(s.item)}
				<li class="card flex flex-wrap items-center gap-3 border-accent/30 p-3 sm:flex-nowrap">
					<ItemImage src={s.item.imagePath} title={s.item.title} kind={s.item.kind} class="size-14 shrink-0 rounded-xl" />
					<div class="min-w-0 flex-1">
						<a href="/u/{s.owner.username}/{s.wishlist.slug}" class="font-extrabold hover:underline">{s.item.title}</a>
						<p class="text-xs text-muted">{t('pages.forWhom', { names: names(s.ownerNames) })}{#if sPrice} · {sPrice}{/if}</p>
						<div class="mt-1 flex items-center gap-2 text-xs">
							<PeopleBubbles people={s.people} size={22} />
							{#if s.note}<span class="truncate">«{s.note}»</span>{/if}
						</div>
					</div>
					<form
						class="flex basis-full justify-end sm:basis-auto"
						method="post"
						action="?/join"
						use:enhance={({ cancel }) => {
							const who = s.people ? names(s.people.map((p) => p.name)) : t('reserve.someone');
							if (!confirm(t('pages.confirmJoin', { who, item: s.item.title, owner: names(s.ownerNames) }))) cancel();
						}}
					>
						<input type="hidden" name="reservationId" value={s.reservationId} />
						<button class="btn-primary px-3 py-1.5 text-xs"><Users size={14} /> {t('pages.join')}</button>
					</form>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#each byPerson as { key, owner, owners, gifts } (key)}
	{@const days = owners.length === 1 ? daysUntilBirthday(owner.birthday) : null}
	<section class="mb-8">
		<a href="/u/{owner.username}" class="mb-3 flex items-center gap-3">
			<span class="flex">
				{#each owners as o, i (o.id)}<span class={i > 0 ? '-ml-3' : ''}><Avatar name={o.name} image={o.image} size={36} class="ring-bg!" /></span>{/each}
			</span>
			<h2 class="text-xl font-extrabold">{names(owners.map((o) => o.name))}</h2>
			{#if birthdayLabel(days, i18n.lang)}<span class="chip border-gold/40 text-gold">{birthdayLabel(days, i18n.lang)}</span>{/if}
		</a>
		<ul class="grid gap-3">
			{#each gifts as g (g.reservationId)}
				<li class="card flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap sm:gap-4 {g.purchased && !g.removed ? 'opacity-70' : ''}">
					<ItemImage src={g.item.imagePath} title={g.item.title} kind={g.item.kind} class="size-16 shrink-0 rounded-xl" />
					<div class="min-w-0 flex-1">
						<a href="/u/{owner.username}/{g.wishlist.slug}" class="font-extrabold hover:underline" class:line-through={g.purchased}>{g.item.title}</a>
						<div class="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
							{#if price(g.item)}<span>{price(g.item)}</span>{/if}
							{#if g.quantity > 1}<span>×{g.quantity}</span>{/if}
							<span>{t('pages.fromList', { title: g.wishlist.title })}</span>
							{#if g.with.length}<span class="flex items-center gap-1 text-ink"><Users size={12} /> {t('pages.togetherWith', { names: names(g.with) })}</span>{/if}
							{#if g.anonymous}<span>{t('pages.nameHidden')}</span>{/if}
							{#if g.seeking}<span class="flex items-center gap-1 text-accent"><Megaphone size={12} /> {t('pages.seeking')}</span>{/if}
						</div>
						{#if g.removed}
							<p class="mt-1 flex items-center gap-1 text-xs font-semibold text-gold">
								<TriangleAlert size={12} /> {t('pages.removed')}
							</p>
						{:else if g.received}
							<p class="mt-1 flex items-center gap-1 text-xs font-semibold text-mint">
								<PackageCheck size={12} /> {t('pages.receivedByOwner')}
							</p>
						{/if}
					</div>
					<!-- On phones the buttons get a row of their own, so the title keeps the width. -->
					<div class="flex basis-full items-center justify-end gap-1 border-t border-line/60 pt-2 sm:basis-auto sm:gap-2 sm:border-0 sm:pt-0">
					{#if g.item.url}
						<a href={g.item.url} target="_blank" rel="noopener noreferrer nofollow" class="icon-btn" title={t('pages.openShop')}><ExternalLink size={16} /></a>
					{/if}
					{#if !g.removed}
						<form method="post" action="?/update" use:enhance>
							<input type="hidden" name="reservationId" value={g.reservationId} />
							<input type="hidden" name="purchased" value={String(!g.purchased)} />
							<!-- A labelled checkbox-style toggle, so it's clear what the tick does. -->
							<button
								class="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors {g.purchased
									? 'border-mint bg-mint/15 text-mint'
									: 'border-line text-muted hover:border-mint hover:text-mint'}"
								aria-pressed={g.purchased}
								title={g.purchased ? t('pages.unmarkBought') : t('pages.markBought')}
							>
								<span class="grid size-4 place-items-center rounded border {g.purchased ? 'border-mint bg-mint text-mint-ink' : 'border-current'}">
									{#if g.purchased}<Check size={12} strokeWidth={3} />{/if}
								</span>
								{g.purchased ? t('pages.bought') : t('pages.markBoughtShort')}
							</button>
						</form>
					{/if}
					<form
						method="post"
						action="?/update"
						use:enhance={({ cancel }) => {
							if (!g.removed && !confirm(g.with.length ? t('pages.confirmLeave') : t('pages.confirmCancel'))) cancel();
						}}
					>
						<input type="hidden" name="reservationId" value={g.reservationId} />
						<input type="hidden" name="cancel" value="1" />
						<button class="icon-btn hover:text-danger" title={g.removed ? t('pages.removeMine') : t('pages.undo')}><X size={16} /></button>
					</form>
					</div>
				</li>
			{/each}
		</ul>
	</section>
{:else}
	<div class="card px-6 py-14 text-center">
		<p class="text-lg font-extrabold">{t('pages.noneYet')}</p>
		<p class="mt-1 text-muted">{t('pages.goTo')} <a href="/people" class="text-accent hover:underline">{t('pages.familyLink')}</a> {t('pages.findSomething')}</p>
	</div>
{/each}
