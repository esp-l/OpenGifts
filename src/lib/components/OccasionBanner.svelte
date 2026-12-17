<script lang="ts">
	import { countdownText, formatDayMonth, occasionLabel, type OccasionGroup } from '#lib/occasions.ts';
	import { useI18n } from '#lib/i18n/context.ts';

	let { group }: { group: OccasionGroup } = $props();
	const i18n = useI18n();
</script>

<!-- One line on phones (the date is left out there); wraps freely on wider screens. -->
<div class="border-b border-line/60 bg-surface/50">
	<div class="mx-auto flex max-w-6xl items-center gap-x-3 gap-y-1 px-4 py-2 text-sm sm:flex-wrap">
		<span class="hidden shrink-0 font-semibold text-muted sm:inline">{i18n.t('occasion.next')}</span>
		<span class="min-w-0 truncate sm:overflow-visible sm:whitespace-normal">
			{#each group.items as o, i (o.kind + o.title + i)}
				{#if i > 0}<span class="text-muted">{` ${i18n.t('time.and')} `}</span>{/if}
				{#if o.href}
					<a href={o.href} class="font-bold hover:text-accent">{o.emoji} {occasionLabel(o, i18n.lang)}</a>
				{:else}
					<span class="font-bold">{o.emoji} {occasionLabel(o, i18n.lang)}</span>
				{/if}
			{/each}
		</span>
		<span class="hidden shrink-0 text-muted sm:inline">· {formatDayMonth(group.date, i18n.lang)}</span>
		<span class="ml-auto shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-bold whitespace-nowrap text-accent sm:ml-0">{countdownText(group.days, i18n.lang)}</span>
	</div>
</div>
