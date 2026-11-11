<script lang="ts">
	import { countdownText, formatDayMonth, occasionLabel, type OccasionGroup } from '#lib/occasions.ts';
	import { useI18n } from '#lib/i18n/context.ts';

	let { group }: { group: OccasionGroup } = $props();
	const i18n = useI18n();
</script>

<div class="border-b border-line/60 bg-surface/50">
	<div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm">
		<span class="font-semibold text-muted">{i18n.t('occasion.next')}</span>
		{#each group.items as o, i (o.kind + o.title + i)}
			{#if i > 0}<span class="text-muted">{i18n.t('time.and')}</span>{/if}
			{#if o.href}
				<a href={o.href} class="font-bold hover:text-accent">{o.emoji} {occasionLabel(o, i18n.lang)}</a>
			{:else}
				<span class="font-bold">{o.emoji} {occasionLabel(o, i18n.lang)}</span>
			{/if}
		{/each}
		<span class="text-muted">· {formatDayMonth(group.date, i18n.lang)}</span>
		<span class="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-bold text-accent">{countdownText(group.days, i18n.lang)}</span>
	</div>
</div>
