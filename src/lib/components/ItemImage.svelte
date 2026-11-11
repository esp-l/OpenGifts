<script lang="ts">
	import { KIND_INFO, type Kind } from '#lib/kinds.ts';

	let { src, title, kind = 'product', class: klass = '' }: { src: string | null; title: string; kind?: Kind; class?: string } =
		$props();
	const Icon = $derived(KIND_INFO[kind].icon);
	const hue = $derived([...title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 11));
</script>

{#if src}
	<div class="overflow-hidden bg-image {klass}">
		<img {src} alt="" loading="lazy" class="size-full object-contain p-2" draggable="false" />
	</div>
{:else}
	<div
		class="grid place-items-center {klass}"
		style:background="linear-gradient(135deg, hsl({hue} 60% 35% / 0.55), hsl({(hue + 50) % 360} 60% 45% / 0.35))"
	>
		<Icon class="size-1/4 max-h-16 max-w-16 text-white/70" strokeWidth={1.5} />
	</div>
{/if}
