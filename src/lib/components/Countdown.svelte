<script lang="ts">
	import { countdownText, formatDayMonth, type Occasion, type OccasionGroup } from '#lib/occasions.ts';
	import { possessive } from '#lib/dates.ts';
	import { useI18n } from '#lib/i18n/context.ts';

	let { groups, ownerName }: { groups: OccasionGroup[]; ownerName: string } = $props();
	const i18n = useI18n();
	const t = i18n.t;

	const first = $derived(groups[0]);
	const rest = $derived(groups.slice(1, 2));
	const firstName = $derived(ownerName.split(' ')[0]);

	// On someone's own list, "Kari's birthday" / "Kari turns 30" reads better than the family-wide wording.
	function label(o: Occasion) {
		if (o.kind === 'birthday')
			return o.turning ? t('occasion.turns', { name: firstName, age: o.turning }) : t('occasion.birthdayNoun', { who: possessive(firstName, i18n.lang) });
		if (o.kind === 'christmas') return t('occasion.christmas');
		return o.title;
	}
	const join = (items: Occasion[], f: (o: Occasion) => string) => items.map(f).join(` ${t('time.and')} `);
	// Mid-sentence: "julaften" is lower case in Norwegian; names keep their capital.
	const inline = (o: Occasion) => (o.kind === 'christmas' ? t('occasion.christmasInline') : label(o));
</script>

{#if first}
	<div class="card mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 p-4 sm:p-5">
		<div class="flex items-center gap-4">
			<span class="text-4xl leading-none">{first.items.map((o) => o.emoji).join('')}</span>
			<div>
				<p class="font-display text-xl leading-tight font-black sm:text-2xl">
					{#if first.days === 0}
						{t('occasion.isToday', { what: join(first.items, label) })}
					{:else}
						<span class="text-accent">{first.days}</span>
						{t('occasion.daysTo', { n: first.days })}
						{join(first.items, inline)}
					{/if}
				</p>
				<p class="text-sm text-muted first-letter:uppercase">{formatDayMonth(first.date, i18n.lang)}</p>
			</div>
		</div>
		{#each rest as g (g.date)}
			<p class="text-sm text-muted sm:ml-auto sm:text-right">
				{t('occasion.then')}
				{g.items.map((o) => `${o.emoji} ${inline(o)}`).join(` ${t('time.and')} `)}<br />
				<span class="text-xs">{countdownText(g.days, i18n.lang)}</span>
			</p>
		{/each}
	</div>
{/if}
