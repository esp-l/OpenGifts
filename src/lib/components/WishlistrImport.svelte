<script lang="ts">
	import { untrack } from 'svelte';
	import { invalidateAll } from '$app/navigation';
	import { Download, LoaderCircle, Check, ExternalLink, TriangleAlert } from '@lucide/svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	const { t } = useI18n();

	type Preview = {
		username: string;
		name: string | null;
		avatarUrl: string | null;
		listTitle: string | null;
		expectedCount: number | null;
		truncated: boolean;
		items: { title: string; description: string | null; imageUrl: string | null; url: string | null; alreadyImported: boolean }[];
	};
	type Result = { imported: number; withImage: number; withPrice: number; avatar: boolean; href: string };

	let {
		lists,
		hasAvatar = true,
		initialInput = ''
	}: { lists: { id: string; title: string; isDefault: boolean; shared?: boolean }[]; hasAvatar?: boolean; initialInput?: string } = $props();

	let input = $state(untrack(() => initialInput));
	let loading = $state(false);
	let importing = $state(false);
	let error = $state<string | null>(null);
	let preview = $state<Preview | null>(null);
	let selected = $state<boolean[]>([]);
	let listId = $state('');
	let fetchPrices = $state(false);
	let useAvatar = $state(false);
	let result = $state<Result | null>(null);

	$effect.pre(() => {
		if (!listId) listId = (lists.find((l) => l.isDefault) ?? lists[0])?.id ?? '';
	});

	const count = $derived(selected.filter(Boolean).length);

	async function call(body: Record<string, unknown>) {
		const res = await fetch('/api/import/wishlistr', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
		const data = await res.json().catch(() => ({ error: t('errors.generic') }));
		if (!res.ok || data.error) throw new Error(data.error ?? data.message ?? t('errors.generic'));
		return data;
	}

	async function load() {
		loading = true;
		error = null;
		preview = null;
		result = null;
		try {
			const p = (await call({ mode: 'preview', input })) as Preview;
			preview = p;
			selected = p.items.map((i) => !i.alreadyImported);
			useAvatar = !hasAvatar && !!p.avatarUrl;
		} catch (e) {
			error = (e as Error).message;
		} finally {
			loading = false;
		}
	}

	async function runImport() {
		if (!preview) return;
		importing = true;
		error = null;
		try {
			result = (await call({
				mode: 'import',
				input,
				indices: selected.flatMap((on, i) => (on ? [i] : [])),
				listId,
				fetchPrices,
				useAvatar
			})) as Result;
			preview = null;
			await invalidateAll();
		} catch (e) {
			error = (e as Error).message;
		} finally {
			importing = false;
		}
	}

	const host = (url: string | null) => {
		try {
			return url ? new URL(url).hostname.replace(/^www\./, '') : null;
		} catch {
			return null;
		}
	};
</script>

<div class="grid gap-4">
	{#if result}
		<div class="flex flex-wrap items-center gap-3 rounded-xl bg-mint/15 p-4 text-sm text-mint">
			<Check size={18} />
			<span class="flex-1 font-semibold text-ink">
				{t('importer.imported', { n: result.imported, prices: result.withPrice, ...(result.avatar ? { avatar: 1 } : {}) })}
			</span>
			<a href={result.href} class="btn-ghost px-3 py-1.5 text-xs">{t('importer.seeList')}</a>
		</div>
	{/if}

	<form
		class="flex flex-col gap-2 sm:flex-row"
		onsubmit={(e) => {
			e.preventDefault();
			load();
		}}
	>
		<label class="sr-only" for="wishlistr-input">{t('importer.inputLabel')}</label>
		<input
			id="wishlistr-input"
			class="input"
			bind:value={input}
			placeholder={t('importer.inputPlaceholder')}
			autocomplete="off"
			required
		/>
		<button class="btn-ghost shrink-0" disabled={loading || !input.trim()}>
			{#if loading}<LoaderCircle size={16} class="animate-spin" />{:else}<Download size={16} />{/if}
			{t('importer.fetch')}
		</button>
	</form>
	{#if error}<p class="text-sm text-danger">{error}</p>{/if}

	{#if preview}
		<div class="grid gap-4 rounded-2xl border border-line bg-surface-2/40 p-4">
			<div class="flex items-center gap-3">
				{#if preview.avatarUrl}
					<img src={preview.avatarUrl} alt="" class="size-12 rounded-full object-cover" referrerpolicy="no-referrer" />
				{/if}
				<div class="min-w-0">
					<p class="font-extrabold">{preview.name ?? preview.username} <span class="font-normal text-muted">· wishlistr.com/{preview.username}</span></p>
					<p class="text-sm text-muted">
						«{preview.listTitle ?? 'wishlistr'}» · {t('importer.wishes', { n: preview.items.length })}
					</p>
				</div>
			</div>
			<p class="text-sm">{t('importer.isThisYou')}</p>
			{#if preview.expectedCount && preview.expectedCount > preview.items.length}
				<p class="flex items-center gap-1.5 text-xs text-gold">
					<TriangleAlert size={14} /> {t('importer.partial', { expected: preview.expectedCount, read: preview.items.length })}
				</p>
			{/if}

			<ul class="grid max-h-96 gap-1.5 overflow-y-auto pr-1">
				{#each preview.items as it, i (i)}
					<li>
						<label class="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface p-2 has-checked:border-accent/60">
							<input type="checkbox" bind:checked={selected[i]} class="accent-[var(--accent)]" />
							{#if it.imageUrl}
								<img src={it.imageUrl} alt="" class="size-11 shrink-0 rounded-lg bg-image object-contain" referrerpolicy="no-referrer" />
							{:else}
								<span class="size-11 shrink-0 rounded-lg bg-surface-3"></span>
							{/if}
							<span class="min-w-0 flex-1">
								<span class="block truncate text-sm font-bold">{it.title}</span>
								{#if it.description}<span class="block truncate text-xs text-muted">{it.description}</span>{/if}
								<span class="flex items-center gap-2 text-xs text-muted">
									{#if it.url}<span class="flex items-center gap-1"><ExternalLink size={11} /> {host(it.url)}</span>{:else}<span>{t('importer.noLink')}</span>{/if}
									{#if it.alreadyImported}<span class="text-gold">{t('importer.alreadyHave')}</span>{/if}
								</span>
							</span>
						</label>
					</li>
				{/each}
			</ul>

			<div class="grid gap-3 sm:grid-cols-2">
				<label>
					<span class="label">{t('importer.putIn')}</span>
					<select class="input" bind:value={listId}>
						{#each lists as l (l.id)}<option value={l.id}>{l.title}{l.shared ? ` (${t('importer.sharedList')})` : ''}</option>{/each}
					</select>
				</label>
				<div class="grid content-end gap-2 text-sm">
					<label class="flex items-start gap-2">
						<input type="checkbox" bind:checked={fetchPrices} class="mt-1 accent-[var(--accent)]" />
						<span>
							{t('importer.fetchPrices')}
							<span class="block text-xs text-muted">{t('importer.fetchPricesHint')}</span>
						</span>
					</label>
					{#if !hasAvatar && preview.avatarUrl}
						<label class="flex items-center gap-2">
							<input type="checkbox" bind:checked={useAvatar} class="accent-[var(--accent)]" /> {t('importer.useAvatar')}
						</label>
					{/if}
				</div>
			</div>
			<p class="text-xs text-muted">{t('importer.noTags')}</p>
			<div class="flex flex-wrap gap-2">
				<button class="btn-primary" onclick={runImport} disabled={importing || count === 0 || !listId}>
					{#if importing}<LoaderCircle size={16} class="animate-spin" />
						{fetchPrices ? t('importer.importingPrices') : t('importer.importing')}
					{:else}
						{t('importer.importN', { n: count })}
					{/if}
				</button>
				<button class="btn-quiet" onclick={() => (preview = null)} disabled={importing}>{t('importer.cancel')}</button>
			</div>
		</div>
	{/if}
</div>
