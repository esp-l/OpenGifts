<script lang="ts">
	import { EyeOff } from '@lucide/svelte';
	import Avatar from './Avatar.svelte';
	import { useI18n } from '#lib/i18n/context.ts';

	/**
	 * Overlapping avatar bubbles. Names show on hover, or when a bubble is tapped (touch
	 * screens have no hover, and iOS doesn't focus buttons on tap, so it's toggled in JS).
	 * `people: null` renders a single anonymous bubble.
	 */
	let { people, size = 26 }: { people: { id: string; name: string; image: string | null }[] | null; size?: number } = $props();

	let shown = $state<string | null>(null);
	let root: HTMLElement | undefined = $state();
	const { t } = useI18n();
	const bubbles = $derived(people ?? [{ id: '?', name: t('preview.anonymous'), image: null }]);
</script>

<svelte:window
	onclick={(e) => {
		if (shown && !root?.contains(e.target as Node)) shown = null;
	}}
/>

<span class="flex items-center" bind:this={root}>
	{#each bubbles as p, i (p.id)}
		<button
			type="button"
			class="group/bubble relative -ml-1.5 rounded-full outline-none first:ml-0 focus-visible:ring-2 focus-visible:ring-accent"
			style:z-index={bubbles.length - i}
			aria-label={p.name}
			aria-expanded={shown === p.id}
			onclick={(e) => {
				e.stopPropagation();
				shown = shown === p.id ? null : p.id;
			}}
		>
			{#if people}
				<Avatar name={p.name} image={p.image} {size} class="ring-surface!" />
			{:else}
				<span class="grid place-items-center rounded-full bg-surface-3 text-muted ring-2 ring-surface" style:width="{size}px" style:height="{size}px">
					<EyeOff size={size * 0.5} />
				</span>
			{/if}
			<span
				class="pointer-events-none absolute bottom-full left-1/2 z-20 mb-1.5 -translate-x-1/2 rounded-lg bg-ink px-2 py-1 text-xs font-semibold whitespace-nowrap text-bg shadow-lg transition group-hover/bubble:opacity-100 {shown ===
				p.id
					? 'opacity-100'
					: 'opacity-0'}">{p.name}</span
			>
		</button>
	{/each}
</span>
