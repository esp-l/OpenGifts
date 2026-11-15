<script lang="ts">
	import { useI18n } from '#lib/i18n/context.ts';
	import Avatar from './Avatar.svelte';

	/** Form fields `giver` (people in the family) and `giverName` (anyone else, comma separated). */
	let { candidates, exclude = [] }: { candidates: { id: string; name: string; image?: string | null }[]; exclude?: (string | null)[] } = $props();
	const { t } = useI18n();
	const shown = $derived(candidates.filter((c) => !exclude.includes(c.id)));
</script>

<div class="grid gap-3">
	{#if shown.length}
		<div class="flex flex-wrap gap-2">
			{#each shown as c (c.id)}
				<label class="flex cursor-pointer items-center gap-2 rounded-full border border-line py-1 pr-3 pl-1 text-sm has-checked:border-accent has-checked:bg-accent/10">
					<input type="checkbox" name="giver" value={c.id} class="sr-only" />
					<Avatar name={c.name} image={c.image ?? null} size={24} />
					{c.name}
				</label>
			{/each}
		</div>
	{/if}
	<label>
		<span class="label">{t('received.otherGivers')}</span>
		<input class="input" name="giverName" maxlength="300" placeholder={t('received.otherGiversPlaceholder')} />
	</label>
</div>
