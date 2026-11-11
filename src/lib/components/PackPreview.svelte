<script lang="ts">
	// The pack classes live here; list pages load it too, but the Temapakker page needs it for previews.
	import '#lib/themes.css';
	import { FONT_INFO } from '#lib/fonts.ts';
	import { packVars, type PackConfig } from '#lib/themepack.ts';
	import { formatPrice } from '#lib/price.ts';
	import { useI18n } from '#lib/i18n/context.ts';
	const i18n = useI18n();
	const t = i18n.t;

	/** A miniature list page in one colour mode, drawn with the same CSS the real page uses. */
	let {
		config,
		mode,
		name,
		background = null
	}: { config: PackConfig; mode: 'light' | 'dark'; name: string; background?: string | null } = $props();

	const style = $derived(
		Object.entries(packVars(config))
			.map(([k, v]) => `${k}:${v}`)
			.join(';') + `;--list-font:${FONT_INFO[config.font].display}`
	);
</script>

<div
	class="pack-preview list-theme theme-pack has-font deco-{config.decoration} relative isolate overflow-hidden rounded-2xl border border-line bg-bg p-4 text-ink"
	class:has-body-font={FONT_INFO[config.font].body}
	data-theme={mode}
	{style}
	aria-hidden="true"
>
	{#if background}<div class="pack-background" style:background-image="url('{background}')"></div>{/if}
	<div class="theme-banner"></div>
	<div class="relative flex items-center gap-2">
		<span class="text-2xl">{config.emoji}</span>
		<h3 class="truncate text-xl font-black">{name || t('catalog.defaults.listTitle')}</h3>
	</div>
	<div class="relative mt-3 grid grid-cols-2 gap-2">
		{#each [{ t: t('preview.headphones'), p: formatPrice(249900, null, 'NOK', i18n.lang) }, { t: t('preview.spa'), p: formatPrice(150000, null, 'NOK', i18n.lang) }] as it (it.t)}
			<div class="card overflow-hidden">
				<div class="aspect-[4/3] bg-surface-2"></div>
				<div class="grid gap-1 p-2">
					<p class="truncate text-xs font-bold">{it.t}</p>
					<span class="chip self-start border-accent/30 bg-accent/10 text-[10px] text-accent">{it.p}</span>
				</div>
			</div>
		{/each}
	</div>
	<div class="relative mt-3 flex gap-2">
		<span class="btn-primary px-3 py-1.5 text-xs">{t('nav.newWish')}</span>
		<span class="btn-ghost px-3 py-1.5 text-xs">{t('reserve.iWillBuy')}</span>
	</div>
</div>
