<script lang="ts">
	import { dndzone, TRIGGERS, SHADOW_ITEM_MARKER_PROPERTY_NAME, type DndEvent } from 'svelte-dnd-action';
	import { flip } from 'svelte/animate';
	import type { Snippet } from 'svelte';
	import type { ItemView } from '#lib/types.ts';

	let {
		items,
		zoneId = null,
		disabled = false,
		class: klass = '',
		itemClass,
		empty,
		onmove,
		children
	}: {
		items: ItemView[];
		zoneId?: string | null;
		disabled?: boolean;
		class?: string;
		itemClass?: (item: ItemView) => string;
		empty?: Snippet;
		onmove: (id: string, prevId: string | null, nextId: string | null, zoneId: string | null) => void;
		children: Snippet<[ItemView, number]>;
	} = $props();

	// Local copy the library can reorder while dragging; resyncs when server data changes.
	let local = $derived(items);
	const flipDurationMs = 180;

	function consider(e: CustomEvent<DndEvent<ItemView>>) {
		local = e.detail.items;
	}

	function finalize(e: CustomEvent<DndEvent<ItemView>>) {
		local = e.detail.items;
		if (e.detail.info.trigger !== TRIGGERS.DROPPED_INTO_ZONE) return;
		const id = String(e.detail.info.id);
		const idx = local.findIndex((i) => i.id === id);
		if (idx < 0) return;
		const before = local[idx - 1]?.id ?? null;
		const after = local[idx + 1]?.id ?? null;
		const original = items.findIndex((i) => i.id === id);
		const unchanged = original >= 0 && items[original - 1]?.id === before && items[original + 1]?.id === after;
		if (!unchanged) onmove(id, before, after, zoneId);
	}
</script>

<div
	class="{klass} {local.length === 0 ? 'min-h-24' : ''}"
	use:dndzone={{
		items: local,
		flipDurationMs,
		dragDisabled: disabled,
		type: 'wish',
		dropTargetClasses: ['dnd-zone-active'],
		dropTargetStyle: {},
		delayTouchStart: true
	}}
	onconsider={consider}
	onfinalize={finalize}
>
	{#each local as item, i (item.id)}
		<div
			animate:flip={{ duration: flipDurationMs }}
			class="{itemClass?.(item) ?? ''} {disabled ? '' : 'cursor-grab active:cursor-grabbing'} outline-none"
			data-is-dnd-shadow-item-hint={(item as Record<string, unknown>)[SHADOW_ITEM_MARKER_PROPERTY_NAME]}
		>
			{@render children(item, i)}
		</div>
	{/each}
	{#if local.length === 0 && empty}{@render empty()}{/if}
</div>
