<script lang="ts">
	import { enhance } from '$app/forms';
	import { ImagePlus, LoaderCircle, Link2, Trash2, WandSparkles, Check, ClipboardPaste, Users } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import { CURRENCIES, formatPrice, parsePrice, toInputValue } from '#lib/price.ts';
	import { KIND_INFO, KINDS, type Kind } from '#lib/kinds.ts';
	import { useI18n } from '#lib/i18n/context.ts';
	const i18n = useI18n();
	const t = i18n.t;
	import type { ItemView, TierView } from '#lib/types.ts';
	import Modal from './Modal.svelte';

	let {
		open = $bindable(false),
		item = null,
		tiers = [],
		defaultTierId = null
	}: { open: boolean; item?: ItemView | null; tiers?: TierView[]; defaultTierId?: string | null } = $props();

	type Scraped = {
		url: string;
		title: string | null;
		shortTitle: string | null;
		description: string | null;
		images: string[];
		priceMin: number | null;
		priceMax: number | null;
		currency: string | null;
		siteName: string | null;
	};

	let url = $state('');
	let title = $state('');
	let description = $state('');
	let priceMin = $state('');
	let priceMax = $state('');
	let showRange = $state(false);
	let currency = $state('NOK');
	/** The price in the form is the one read from the link, so it can be kept up to date. */
	let priceFromLink = $state(false);
	let priceAutoUpdate = $state(false);
	let quantity = $state(1);
	let unlimited = $state(false);
	let reservable = $state(true);
	let groupGift = $state(false);
	let kind = $state<Kind>('product');
	let tierId = $state<string | null>(null);
	let imageUrl = $state(''); // existing /uploads path, a remote candidate, or ''
	let candidates = $state<string[]>([]);
	let filePreview = $state<string | null>(null);
	let fileInput: HTMLInputElement | undefined = $state();

	let scraping = $state(false);
	let scrapeError = $state<string | null>(null);
	let scrapedFrom = $state<string | null>(null);
	let lastScraped = '';
	let touched = new Set<string>();
	let saving = $state(false);
	let formError = $state<string | null>(null);

	// Reset whenever the modal opens.
	$effect(() => {
		if (open) untrack(reset);
	});

	function reset() {
		url = item?.url ?? '';
		title = item?.title ?? '';
		description = item?.description ?? '';
		priceMin = toInputValue(item?.priceMin);
		priceMax = toInputValue(item?.priceMax);
		showRange = item?.priceMax != null;
		currency = item?.currency ?? 'NOK';
		priceFromLink = item?.priceAutoUpdate ?? false;
		priceAutoUpdate = item?.priceAutoUpdate ?? false;
		quantity = item?.quantity ?? 1;
		unlimited = item?.unlimited ?? false;
		reservable = item?.reservable ?? true;
		groupGift = item?.groupGift ?? false;
		kind = item?.kind ?? 'product';
		tierId = item ? item.tierId : defaultTierId;
		imageUrl = item?.imagePath ?? '';
		candidates = item?.imagePath ? [item.imagePath] : [];
		clearFile();
		scrapeError = null;
		scrapedFrom = null;
		formError = null;
		lastScraped = item?.url ?? '';
		touched = new Set(item ? ['title', 'description', 'price', 'image'] : []);
	}

	function clearFile() {
		if (filePreview) URL.revokeObjectURL(filePreview);
		filePreview = null;
		if (fileInput) fileInput.value = '';
	}

	function setFile(file: File) {
		if (!fileInput) return;
		const dt = new DataTransfer();
		dt.items.add(file);
		fileInput.files = dt.files;
		onFileChange();
	}

	function onFileChange() {
		const file = fileInput?.files?.[0];
		if (filePreview) URL.revokeObjectURL(filePreview);
		filePreview = file ? URL.createObjectURL(file) : null;
		if (file) touched.add('image');
	}

	function looksLikeUrl(s: string) {
		return /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(s.trim());
	}

	async function autofill(force = false) {
		const target = url.trim();
		if (!looksLikeUrl(target) || (!force && target === lastScraped)) return;
		lastScraped = target;
		scraping = true;
		scrapeError = null;
		try {
			const res = await fetch('/api/scrape', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ url: target })
			});
			const data = (await res.json()) as Scraped & { error?: string };
			if (!res.ok || data.error) throw new Error(data.error ?? t('item.couldNotRead'));
			if (url.trim() !== target) return; // user moved on
			const fill = (key: string, apply: () => void) => {
				if (force || !touched.has(key)) apply();
			};
			fill('title', () => (title = data.shortTitle ?? data.title ?? title));
			fill('description', () => (description = data.description ?? description));
			let priceFilled = false;
			fill('price', () => {
				if (data.priceMin == null) return;
				priceMin = toInputValue(data.priceMin);
				priceMax = toInputValue(data.priceMax);
				showRange = data.priceMax != null;
				currency = data.currency && (CURRENCIES as readonly string[]).includes(data.currency) ? data.currency : 'NOK';
				priceFilled = true;
			});
			// A new link: offer to follow its price only if that's the price now in the form.
			priceFromLink = priceFilled;
			priceAutoUpdate = priceFilled;
			const own = item?.imagePath ? [item.imagePath] : [];
			candidates = [...own, ...data.images.filter((i) => !own.includes(i))];
			fill('image', () => {
				if (data.images[0]) {
					clearFile();
					imageUrl = data.images[0];
				}
			});
			scrapedFrom = data.siteName;
			const found = [data.title && 'name', data.priceMin != null && 'price', data.images.length && 'picture'].filter(Boolean);
			if (found.length === 0) scrapeError = t('item.nothingFound');
		} catch (e) {
			scrapeError = t('item.fillYourself', { reason: (e as Error).message });
			priceFromLink = priceAutoUpdate = false;
		} finally {
			scraping = false;
		}
	}

	function onPaste(e: ClipboardEvent) {
		const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
		if (file) {
			e.preventDefault();
			setFile(file);
		}
	}

	async function pasteImageFromClipboard() {
		try {
			for (const entry of await navigator.clipboard.read()) {
				const type = entry.types.find((t) => t.startsWith('image/'));
				if (type) return setFile(new File([await entry.getType(type)], 'pasted', { type }));
			}
			formError = t('item.noClipboardImage');
		} catch {
			formError = t('item.pressPaste');
		}
	}

	/** Typing a price yourself means you chose it: stop following the shop's price. */
	function onPriceEdited() {
		touched.add('price');
		priceAutoUpdate = false;
	}

	const shownImage = $derived(filePreview ?? (imageUrl || null));
	const pricePreview = $derived(formatPrice(parsePrice(priceMin), showRange ? parsePrice(priceMax) : null, currency, i18n.lang));
</script>

<Modal bind:open title={item ? t('item.editTitle') : t('item.newTitle')} size="lg">
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<form
		method="post"
		action="?/saveItem"
		enctype="multipart/form-data"
		class="grid gap-5"
		onpaste={onPaste}
		use:enhance={() => {
			saving = true;
			formError = null;
			return async ({ result, update }) => {
				saving = false;
				if (result.type === 'success') {
					const warning = (result.data as { warning?: string } | undefined)?.warning;
					if (warning) alert(warning);
					open = false;
					await update({ reset: false });
				} else if (result.type === 'failure') {
					formError = (result.data as { message?: string } | undefined)?.message ?? t('item.couldNotSave');
				} else {
					await update();
				}
			};
		}}
	>
		{#if item}<input type="hidden" name="id" value={item.id} />{/if}
		<input type="hidden" name="imageUrl" value={filePreview ? '' : imageUrl} />
		{#if tiers.length}<input type="hidden" name="tierId" value={tierId ?? ''} />{/if}

		<input type="hidden" name="kind" value={kind} />
		<div class="grid grid-cols-4 gap-1.5 rounded-2xl bg-surface-2/60 p-1" role="radiogroup" aria-label={t('item.kindLegend')}>
			{#each KINDS as k (k)}
				{@const info = KIND_INFO[k]}
				<button
					type="button"
					role="radio"
					aria-checked={kind === k}
					class="flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-xs font-semibold transition sm:flex-row sm:justify-center {kind === k ? 'bg-surface text-accent shadow' : 'text-muted hover:text-ink'}"
					onclick={() => (kind = k)}
				>
					<info.icon size={16} /> {t(`catalog.kind.${k}`)}
				</button>
			{/each}
		</div>

		<div>
			<label class="label" for="item-url">{t('item.link')} <span class="font-normal normal-case">{t('item.optional')}</span></label>
			<div class="relative">
				<Link2 size={16} class="pointer-events-none absolute top-[21px] left-3 -translate-y-1/2 text-muted" />
				<input
					id="item-url"
					name="url"
					class="input pl-9 sm:pr-40"
					placeholder={kind === 'product' ? t('item.linkPlaceholderProduct') : 'https://…'}
					bind:value={url}
					onkeydown={(e) => {
						if (e.key === 'Enter') {
							e.preventDefault();
							autofill(true);
						}
					}}
					autocomplete="off"
				/>
				<button
					type="button"
					class="btn mt-2 w-full bg-accent/15 px-2.5 py-1.5 text-xs text-accent hover:bg-accent/25 sm:absolute sm:top-1/2 sm:right-1 sm:mt-0 sm:w-auto sm:-translate-y-1/2 sm:py-1"
					onclick={() => autofill(true)}
					disabled={scraping || !looksLikeUrl(url)}
				>
					{#if scraping}<LoaderCircle size={14} class="animate-spin" />{:else}<WandSparkles size={14} />{/if}
					{t('item.autofill')}
				</button>
			</div>
			{#if scraping}
				<p class="mt-1.5 text-xs text-muted">{t('item.lookingAtPage')}</p>
			{:else if scrapeError}
				<p class="mt-1.5 text-xs text-gold">{scrapeError}</p>
			{:else if scrapedFrom}
				<p class="mt-1.5 flex items-center gap-1 text-xs text-mint"><Check size={12} /> {t('item.filledFrom', { site: scrapedFrom })}</p>
			{/if}
		</div>

		<div class="grid gap-5 sm:grid-cols-[200px_1fr]">
			<div>
				<span class="label">{t('item.picture')}</span>
				<div class="relative mx-auto aspect-square max-w-56 overflow-hidden rounded-2xl border border-line bg-image sm:max-w-none" class:animate-pulse={scraping}>
					{#if shownImage}
						<img src={shownImage} alt="" class="size-full object-contain p-2" referrerpolicy="no-referrer" />
						<button
							type="button"
							class="icon-btn absolute top-2 right-2 size-8 bg-surface/90"
							aria-label={t('item.removePicture')}
							onclick={() => {
								clearFile();
								imageUrl = '';
								touched.add('image');
							}}><Trash2 size={14} /></button
						>
					{:else}
						<button
							type="button"
							class="grid size-full place-items-center bg-surface-2 text-muted hover:text-ink"
							onclick={() => fileInput?.click()}
						>
							<span class="flex flex-col items-center gap-1 text-xs"><ImagePlus size={28} /> {t('item.uploadOrPaste')}</span>
						</button>
					{/if}
				</div>
				{#if candidates.length > 1}
					<div class="mt-2 flex gap-1.5 overflow-x-auto pb-1">
						{#each candidates as c (c)}
							<button
								type="button"
								class="size-11 shrink-0 overflow-hidden rounded-lg border-2 bg-image {imageUrl === c && !filePreview ? 'border-accent' : 'border-transparent'}"
								onclick={() => {
									clearFile();
									imageUrl = c;
									touched.add('image');
								}}
							>
								<img src={c} alt="" class="size-full object-contain" referrerpolicy="no-referrer" />
							</button>
						{/each}
					</div>
				{/if}
				<div class="mt-2 flex gap-1.5">
					<button type="button" class="btn-ghost flex-1 px-2 py-1.5 text-xs" onclick={() => fileInput?.click()}>
						<ImagePlus size={14} /> {t('item.upload')}
					</button>
					<button type="button" class="btn-ghost flex-1 px-2 py-1.5 text-xs" onclick={pasteImageFromClipboard} title={t('item.pasteTitle')}>
						<ClipboardPaste size={14} /> {t('item.paste')}
					</button>
				</div>
				<input bind:this={fileInput} type="file" name="imageFile" accept="image/*" class="hidden" onchange={onFileChange} />
			</div>

			<div class="grid content-start gap-4">
				<label>
					<span class="label">{t('item.whatWant')}</span>
					<input
						class="input"
						name="title"
						required
						maxlength="200"
						placeholder={t(`catalog.kind.${kind}Placeholder`)}
						bind:value={title}
						oninput={() => touched.add('title')}
					/>
				</label>
				<label>
					<span class="label">{t('item.details')} <span class="font-normal normal-case">{t('item.detailsHint')}</span></span>
					<textarea
						class="input min-h-20"
						name="description"
						maxlength="2000"
						rows="3"
						bind:value={description}
						oninput={() => touched.add('description')}
					></textarea>
				</label>
				<div>
					<div class="mb-1 flex items-center justify-between">
						<span class="label mb-0">{t('item.price')} <span class="font-normal normal-case">{t('item.optional')}</span></span>
						<label class="flex items-center gap-1.5 text-xs text-muted">
							<input type="checkbox" bind:checked={showRange} class="accent-[var(--accent)]" /> {t('item.priceRange')}
						</label>
					</div>
					<div class="flex items-center gap-2">
						<input
							class="input"
							name="priceMin"
							inputmode="decimal"
							placeholder={showRange ? t('item.from') : t('item.pricePlaceholder')}
							bind:value={priceMin}
							oninput={onPriceEdited}
						/>
						{#if showRange}
							<span class="text-muted">–</span>
							<input class="input" name="priceMax" inputmode="decimal" placeholder={t('item.to')} bind:value={priceMax} oninput={onPriceEdited} />
						{/if}
						<select class="input w-22 shrink-0 px-2" name="currency" bind:value={currency} onchange={onPriceEdited}>
							{#each CURRENCIES as c (c)}<option value={c}>{c}</option>{/each}
						</select>
					</div>
					{#if pricePreview}<p class="mt-1 text-xs text-muted">{t('item.showsAs')} <strong class="text-ink">{pricePreview}</strong></p>{/if}
					{#if priceFromLink && url.trim()}
						<label class="mt-2 flex items-start gap-2 text-sm">
							<input type="checkbox" name="priceAutoUpdate" bind:checked={priceAutoUpdate} class="mt-0.5 accent-[var(--accent)]" />
							<span>
								{t('item.priceAutoUpdate')}
								<span class="block text-xs text-muted">{t('item.priceAutoUpdateHint')}</span>
							</span>
						</label>
					{/if}
				</div>
				<div class="flex flex-wrap gap-4">
					<div class="w-40">
						<label class="label" for="item-qty">{t('item.quantity')}</label>
						{#if unlimited}
							<input type="hidden" name="quantity" value="1" />
							<p class="input text-muted">{t('item.asMany')}</p>
						{:else}
							<input id="item-qty" class="input" type="number" name="quantity" min="1" max="99" bind:value={quantity} />
						{/if}
						<label class="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
							<input type="checkbox" name="unlimited" bind:checked={unlimited} class="accent-[var(--accent)]" /> {t('item.asMany')}
						</label>
					</div>
					{#if tiers.length}
						<label class="flex-1">
							<span class="label">{t('item.tier')}</span>
							<select class="input" bind:value={tierId}>
								<option value={null}>{t('item.unsorted')}</option>
								{#each tiers as t (t.id)}<option value={t.id}>{t.emoji} {t.name}</option>{/each}
							</select>
						</label>
					{/if}
				</div>
			</div>
		</div>

		<label class="flex items-start gap-3 rounded-xl border border-line bg-surface-2/40 p-3 text-sm has-checked:border-accent">
			<input type="checkbox" name="groupGift" bind:checked={groupGift} disabled={!reservable} class="mt-0.5 accent-[var(--accent)]" />
			<span>
				<strong class="flex items-center gap-1.5"><Users size={14} /> {t('item.groupGiftCheckbox')}</strong>
				<span class="text-muted">{t('item.groupGiftExplain')}</span>
			</span>
		</label>

		<label class="flex items-start gap-3 rounded-xl border border-line bg-surface-2/40 p-3 text-sm">
			<input type="checkbox" name="reservable" bind:checked={reservable} class="mt-0.5 accent-[var(--accent)]" />
			<span>
				<strong>{t('item.reservable')}</strong><br />
				<span class="text-muted">{t('item.reservableExplain')}</span>
			</span>
		</label>

		{#if formError}<p class="text-sm text-danger">{formError}</p>{/if}
		<div class="flex justify-end gap-2 border-t border-line pt-4">
			<button type="button" class="btn-quiet" onclick={() => (open = false)}>{t('item.cancel')}</button>
			<button class="btn-primary" disabled={saving || scraping}>
				{#if saving}<LoaderCircle size={16} class="animate-spin" />{/if}
				{item ? t('item.save') : t('item.add')}
			</button>
		</div>
	</form>
</Modal>
