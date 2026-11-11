<script lang="ts">
	import type { Layout } from '#lib/types.ts';
	import { formatPrice } from '#lib/price.ts';
	import { useI18n } from '#lib/i18n/context.ts';

	/** Miniature of a list in the given layout, drawn from sample wishes. Decorative only. */
	let { layout }: { layout: Layout } = $props();
	const i18n = useI18n();
	const t = i18n.t;

	const SAMPLE = $derived(
		(
			[
				{ title: 'preview.headphones', price: 249900, hue: 200, size: 'l' },
				{ title: 'preview.spa', price: 150000, hue: 160, size: 'm' },
				{ title: 'preview.books', price: null, hue: 10, size: 's' },
				{ title: 'preview.cups', price: 28900, hue: 220, size: 'm' },
				{ title: 'preview.socks', price: 19900, hue: 35, size: 's' }
			] as const
		).map((s) => ({ ...s, title: t(s.title), price: s.price ? formatPrice(s.price, null, 'NOK', i18n.lang) : '' }))
	);
	const TIERS = $derived([
		{ name: t('catalog.defaults.tierDream'), emoji: '🌟', color: '#ff7f7f', items: [0] },
		{ name: t('catalog.defaults.tierLove'), emoji: '❤️', color: '#ffbf7f', items: [1, 3] },
		{ name: t('catalog.defaults.tierNice'), emoji: '👍', color: '#ffdf7f', items: [2, 4] }
	]);
	const MEDALS = ['var(--gold)', 'var(--silver)', 'var(--bronze)'];
	const swatch = (hue: number) => `linear-gradient(135deg, hsl(${hue} 55% 72%), hsl(${hue + 30} 55% 60%))`;
</script>

{#snippet thumb(i: number, cls = '')}
	<span class="block rounded-[5px] {cls}" style:background={swatch(SAMPLE[i].hue)}></span>
{/snippet}

<div class="pointer-events-none select-none" aria-hidden="true">
	{#if layout === 'grid'}
		<div class="grid grid-cols-3 gap-1.5">
			{#each SAMPLE.slice(0, 3) as s, i (s.title)}
				<div class="overflow-hidden rounded-md border border-line bg-surface">
					{@render thumb(i, 'aspect-[4/3] rounded-none')}
					<div class="p-1">
						<p class="truncate text-[8px] leading-tight font-bold">{s.title}</p>
						{#if s.price}<p class="text-[7px] text-accent">{s.price}</p>{/if}
						<span class="mt-1 block h-2 rounded-sm border border-line"></span>
					</div>
				</div>
			{/each}
		</div>
	{:else if layout === 'ranked'}
		<div class="grid gap-1">
			{#each SAMPLE.slice(0, 4) as s, i (s.title)}
				<div class="flex items-center gap-1.5 rounded-md border bg-surface p-1" style:border-color={MEDALS[i] ?? 'var(--border)'}>
					<span class="w-3 text-center font-display text-[11px] font-black" style:color={MEDALS[i] ?? 'var(--muted)'}>{i + 1}</span>
					{@render thumb(i, 'size-5 shrink-0')}
					<span class="min-w-0 flex-1 truncate text-[8px] font-bold">{s.title}</span>
					{#if s.price}<span class="text-[7px] text-accent">{s.price}</span>{/if}
				</div>
			{/each}
		</div>
	{:else if layout === 'tiers'}
		<div class="grid gap-1">
			{#each TIERS as t (t.name)}
				<div class="flex overflow-hidden rounded-md border border-line bg-surface">
					<span class="flex w-16 shrink-0 items-center gap-0.5 px-1 text-[7px] leading-tight font-black text-[#2a1d33]" style:background={t.color}>
						{t.emoji} {t.name}
					</span>
					<span class="flex gap-1 p-1">
						{#each t.items as i (i)}{@render thumb(i, 'h-5 w-7')}{/each}
					</span>
				</div>
			{/each}
		</div>
	{:else}
		<div class="grid grid-flow-dense auto-rows-[18px] grid-cols-3 gap-1.5">
			{#each SAMPLE as s, i (s.title)}
				<div
					class="relative flex flex-col overflow-hidden rounded-md border border-line bg-surface shadow-sm {s.size === 'l'
						? 'col-span-2 row-span-4'
						: s.size === 'm'
							? 'row-span-3'
							: 'row-span-2'}"
					style:rotate="{[-2, 1.5, -1, 2, -1.5][i]}deg"
				>
					<span class="absolute top-0.5 left-1/2 z-10 size-1.5 -translate-x-1/2 rounded-full bg-accent"></span>
					{@render thumb(i, 'min-h-0 flex-1 rounded-none')}
					<p class="truncate px-1 py-0.5 text-[7px] font-bold">{s.title}</p>
				</div>
			{/each}
		</div>
	{/if}
</div>
