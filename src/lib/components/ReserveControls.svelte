<script lang="ts">
	import { enhance } from '$app/forms';
	import { Check, EyeOff, Eye, X, HandHeart, ShoppingBag, UserPlus, Users, Megaphone, Import, Clock } from '@lucide/svelte';
	import { formatPrice } from '#lib/price.ts';
	import { joinNames } from '#lib/dates.ts';
	import type { GiftAction, ItemReservations, ItemView } from '#lib/types.ts';
	import PeopleBubbles from './PeopleBubbles.svelte';
	import { useI18n } from '#lib/i18n/context.ts';

	let {
		item,
		res,
		onaction,
		compact = false
	}: {
		item: ItemView;
		res: ItemReservations | undefined;
		onaction: (action: GiftAction, item: ItemView) => void;
		compact?: boolean;
	} = $props();
	const i18n = useI18n();
	const t = i18n.t;

	const reserved = $derived(res?.reservedQty ?? 0);
	const remaining = $derived(item.unlimited ? Infinity : Math.max(0, item.quantity - reserved));
	const mine = $derived(res?.mine ?? null);
	const others = $derived(res?.others ?? []);
	const joinable = $derived(others.filter((o) => o.people || o.seeking));
	const seekers = $derived(others.filter((o) => o.seeking));
	/** Rough per-person share if the viewer joins. */
	function share(groupSize: number) {
		const total = item.priceMin ?? item.priceMax;
		if (total == null) return null;
		return formatPrice(Math.round(total / (groupSize + 1) / 100) * 100, null, item.currency, i18n.lang);
	}
	const sourceName = (source: string) => (source === 'wishlistr' ? 'Wishlistr' : source);
	const importedArgs = (imp: { source: string; name: string | null }) => ({ source: sourceName(imp.source), ...(imp.name ? { name: imp.name } : {}) });
	const groupLabel = (people: { name: string }[] | null) => (people ? joinNames(people.map((p) => p.name), i18n.lang) : t('reserve.someone'));
</script>

<div class="flex flex-col gap-2">
	{#if mine}
		<div class="rounded-xl bg-mint/15 px-3 py-2 text-sm font-semibold text-mint">
			<p class="flex items-center gap-2">
				{#if mine.with.length}<PeopleBubbles people={mine.with} size={22} />{:else}<HandHeart size={16} class="shrink-0" />{/if}
				<span>
					{t('reserve.youBuy', {
						...(mine.with.length ? { who: joinNames(mine.with.map((p) => p.name), i18n.lang) } : {}),
						...(item.quantity > 1 && !item.unlimited ? { part: t('reserve.ofN', { n: mine.quantity, total: item.quantity }) } : {}),
						...(mine.purchased ? { bought: 1 } : {})
					})}
				</span>
			</p>
			{#if mine.old}
				<p class="mt-1 flex items-center gap-1 text-xs font-normal"><Clock size={12} class="shrink-0" /> {t('reserve.oldMine')}</p>
			{/if}
			{#if mine.imported}
				<p class="mt-1 text-xs font-normal">
					{t('reserve.importedNote', importedArgs(mine.imported))}{#if mine.imported.comment}: «{mine.imported.comment}»{/if}
				</p>
			{/if}
			{#if mine.seeking}
				<p class="mt-1 text-xs font-normal">
					{mine.note ? t('reserve.seekingNote', { note: mine.note }) : t('reserve.seeking')}
				</p>
			{/if}
			<div class="mt-1.5 -mb-1 flex items-center gap-1 border-t border-mint/20 pt-1">
				<form method="post" action="?/updateReservation" use:enhance>
					<input type="hidden" name="reservationId" value={mine.id} />
					<input type="hidden" name="purchased" value={String(!mine.purchased)} />
					<button class="rounded-lg p-1.5 hover:bg-mint/20" title={mine.purchased ? t('reserve.markNotBought') : t('reserve.markBought')} aria-label={t('reserve.bought')}>
						{#if mine.purchased}<Check size={16} />{:else}<ShoppingBag size={16} />{/if}
					</button>
				</form>
				<button
					class="rounded-lg p-1.5 hover:bg-mint/20"
					title={t('reserve.addPartner')}
					aria-label={t('reserve.addPartnerLabel')}
					onclick={() => onaction('addPartner', item)}><UserPlus size={16} /></button
				>
				<form method="post" action="?/updateReservation" use:enhance>
					<input type="hidden" name="reservationId" value={mine.id} />
					<input type="hidden" name="visibility" value={mine.visibility === 'named' ? 'anonymous' : 'named'} />
					<button
						class="rounded-lg p-1.5 hover:bg-mint/20"
						title={mine.visibility === 'named' ? t('reserve.namesShown') : t('reserve.namesHidden')}
						aria-label={t('reserve.toggleNames')}
					>
						{#if mine.visibility === 'named'}<Eye size={16} />{:else}<EyeOff size={16} />{/if}
					</button>
				</form>
				<form method="post" action="?/updateReservation" use:enhance>
					<input type="hidden" name="reservationId" value={mine.id} />
					<input type="hidden" name="seeking" value={String(!mine.seeking)} />
					<button
						class="rounded-lg p-1.5 hover:bg-mint/20 {mine.seeking ? 'bg-mint/25' : ''}"
						title={mine.seeking ? t('reserve.stopSeeking') : t('reserve.startSeeking')}
						aria-label={t('reserve.seekLabel')}
						aria-pressed={mine.seeking}><Megaphone size={16} /></button
					>
				</form>
				<form
					class="ml-auto"
					method="post"
					action="?/updateReservation"
					use:enhance={({ cancel }) => {
						const msg = mine.with.length ? t('reserve.confirmLeave') : t('reserve.confirmCancel');
						if (!confirm(msg)) cancel();
					}}
				>
					<input type="hidden" name="reservationId" value={mine.id} />
					<input type="hidden" name="cancel" value="1" />
					<button
						class="rounded-lg p-1.5 hover:bg-mint/20"
						title={mine.with.length ? t('reserve.leave') : t('reserve.cancel')}
						aria-label={t('reserve.undo')}><X size={16} /></button
					>
				</form>
			</div>
		</div>
	{/if}

	{#each others.filter((o) => o.unclaimed && o.imported) as o (o.reservationId)}
		{@const imp = o.imported!}
		<div class="rounded-xl border border-gold/30 bg-gold/5 p-2.5 text-xs">
			<p class="flex items-center gap-1.5 font-semibold text-gold"><Import size={14} class="shrink-0" /> {t('reserve.importedBy', importedArgs(imp))}</p>
			{#if imp.comment}<p class="mt-1 text-ink">«{imp.comment}»</p>{/if}
			{#if o.old}<p class="mt-1 flex items-center gap-1 text-gold"><Clock size={12} class="shrink-0" /> {t('reserve.oldOther')}</p>{/if}
			<p class="mt-1 text-muted">{t('reserve.importedHint')}</p>
			<div class="mt-2 flex gap-2">
				{#if !mine}
					<form method="post" action="?/importedReservation" use:enhance class="flex-1">
						<input type="hidden" name="reservationId" value={o.reservationId} />
						<button class="btn-primary w-full py-1.5 text-xs whitespace-nowrap" title={t('reserve.claimTitle')}><HandHeart size={14} /> {t('reserve.claim')}</button>
					</form>
				{/if}
				<form
					class="flex-1"
					method="post"
					action="?/importedReservation"
					use:enhance={({ cancel }) => {
						if (!confirm(t('reserve.confirmClear'))) cancel();
					}}
				>
					<input type="hidden" name="reservationId" value={o.reservationId} />
					<input type="hidden" name="clear" value="1" />
					<button class="btn-ghost w-full py-1.5 text-xs whitespace-nowrap" title={t('reserve.clearTitle')}><X size={14} /> {t('reserve.clear')}</button>
				</form>
			</div>
		</div>
	{/each}

	{#each others.filter((o) => !o.unclaimed) as o (o.reservationId)}
		<div class="flex flex-wrap items-center gap-2 text-xs font-semibold text-gold">
			<PeopleBubbles people={o.people} />
			<span>
				{#if item.unlimited}
					{t('reserve.buysToo')}
				{:else if item.quantity > 1}
					{t('reserve.reservedOf', { n: o.quantity, total: item.quantity })}
				{:else if o.people && o.people.length > 1}
					{t('reserve.reservedTogether')}
				{:else}
					{t('reserve.reserved')}
				{/if}
			</span>
			{#if o.seeking}
				<span class="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-accent"><Megaphone size={12} /> {t('reserve.seeking')}</span>
			{/if}
		</div>
		{#if o.old}
			<p class="-mt-1 flex items-center gap-1 text-xs text-muted" title={t('reserve.oldOtherHint')}><Clock size={12} class="shrink-0" /> {t('reserve.oldOther')}</p>
		{/if}
		{#if o.seeking && !mine && item.reservable}
			<div class="rounded-xl border border-accent/30 bg-accent/5 p-2.5 text-xs">
				{#if o.note}<p class="mb-1.5 text-ink">«{o.note}»</p>{/if}
				{#if share(o.people?.length ?? 1)}
					<p class="mb-2 text-muted">{t('reserve.perPerson', { amount: share(o.people?.length ?? 1)! })}</p>
				{/if}
				<button class="btn-primary w-full py-1.5 text-xs whitespace-nowrap" onclick={() => onaction('join', item)}>
					<Users size={14} /> {o.people ? t('reserve.joinWho', { who: groupLabel(o.people) }) : t('reserve.joinGift')}
				</button>
			</div>
		{/if}
	{/each}

	{#if !item.reservable}
		{#if !mine}<p class="text-xs text-muted">{t('reserve.notReservable')}</p>{/if}
	{:else if !mine}
		{#if remaining > 0}
			<button class="btn-ghost w-full whitespace-nowrap {compact ? 'px-2 py-1.5 text-xs sm:text-sm' : ''}" onclick={() => onaction('reserve', item)}>
				<HandHeart size={16} />
				{#if item.unlimited && others.length}{t('reserve.iWillBuyToo')}{:else if item.groupGift && !others.length}{t('reserve.startGroupGift')}{:else}{t(
						'reserve.iWillBuy'
					)}{/if}{item.quantity > 1 && !item.unlimited ? t('reserve.left', { n: remaining }) : ''}
			</button>
			{#if joinable.length && !seekers.length && !item.unlimited}
				<button class="text-left text-xs text-muted underline-offset-2 hover:text-ink hover:underline" onclick={() => onaction('join', item)}>
					{t('reserve.orJoin', { who: groupLabel(joinable[0].people) })}
				</button>
			{/if}
		{:else if joinable.length && !seekers.length}
			<button class="btn-ghost w-full whitespace-nowrap {compact ? 'px-2 py-1.5 text-xs sm:text-sm' : ''}" onclick={() => onaction('join', item)}>
				<Users size={16} /> {t('reserve.joinGift')}
			</button>
		{/if}
	{/if}
</div>
