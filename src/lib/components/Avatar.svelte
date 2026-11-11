<script lang="ts">
	let { name, image, size = 40, class: klass = '' }: { name: string; image?: string | null; size?: number; class?: string } =
		$props();

	const initials = $derived(
		name
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((p) => p[0]!.toUpperCase())
			.join('')
	);
	// Stable pastel hue per name.
	const hue = $derived([...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7));
</script>

{#if image}
	<img
		src={image}
		alt=""
		width={size}
		height={size}
		class="shrink-0 rounded-full object-cover ring-2 ring-line {klass}"
		style:width="{size}px"
		style:height="{size}px"
	/>
{:else}
	<span
		class="inline-flex shrink-0 items-center justify-center rounded-full font-display font-extrabold text-[#2a1d33] ring-2 ring-line {klass}"
		style:width="{size}px"
		style:height="{size}px"
		style:font-size="{size * 0.38}px"
		style:background="linear-gradient(135deg, hsl({hue} 85% 78%), hsl({(hue + 40) % 360} 85% 70%))"
		aria-hidden="true">{initials}</span
	>
{/if}
