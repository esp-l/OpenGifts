<script lang="ts">
	import { enhance } from '$app/forms';
	import { ImagePlus, LoaderCircle, Trash2, TriangleAlert } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import { FONT_INFO, type FontKey } from '#lib/fonts.ts';
	import { DECORATIONS, DEFAULT_PACK, LIMITS, issueText, parsePackConfig, readabilityProblems, type PackConfig } from '#lib/themepack.ts';
	import type { PackView } from '#lib/types.ts';
	import Modal from './Modal.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	const { t } = useI18n();
	import PackPreview from './PackPreview.svelte';

	let { open = $bindable(false), pack = null }: { open: boolean; pack?: PackView | null } = $props();

	const EMOJIS = ['🎁', '🎄', '🎂', '💍', '🕊️', '🌸', '⭐', '❤️', '🏠', '🎓', '👶', '🌊', '🍂', '❄️', '🎉', '🐾'];

	let name = $state('');
	let description = $state('');
	let config = $state<PackConfig>(structuredClone(DEFAULT_PACK));
	let fileInput: HTMLInputElement | undefined = $state();
	let filePreview = $state<string | null>(null);
	let removeBackground = $state(false);
	let saving = $state(false);
	let serverError = $state<string | null>(null);

	$effect(() => {
		if (!open) return;
		untrack(() => {
			name = pack?.name ?? '';
			description = pack?.description ?? '';
			config = structuredClone(pack?.config ?? DEFAULT_PACK);
			removeBackground = false;
			serverError = null;
			clearFile();
		});
	});

	function clearFile() {
		if (filePreview) URL.revokeObjectURL(filePreview);
		filePreview = null;
		if (fileInput) fileInput.value = '';
	}

	// Same validation as the server, so problems show while editing. Readability issues are
	// only warnings; the owner can save anyway.
	const check = $derived(parsePackConfig(config));
	const problems = $derived(check.ok ? [] : check.errors);
	const warnings = $derived(check.ok ? readabilityProblems(check.value) : []);
	const background = $derived(filePreview ?? (removeBackground ? null : (pack?.background ?? null)));
</script>

<Modal bind:open title={pack ? t('packs.editTitle') : t('packs.newPack')} size="lg">
	<form
		method="post"
		action="?/save"
		enctype="multipart/form-data"
		class="grid gap-5"
		use:enhance={() => {
			saving = true;
			serverError = null;
			return async ({ result, update }) => {
				saving = false;
				if (result.type === 'failure') serverError = (result.data as { message?: string })?.message ?? t('packs.couldNotSave');
				else {
					open = false;
					await update();
				}
			};
		}}
	>
		{#if pack}<input type="hidden" name="id" value={pack.id} />{/if}
		<input type="hidden" name="config" value={JSON.stringify(config)} />
		<input type="hidden" name="removeBackground" value={removeBackground ? '1' : ''} />

		<div class="grid gap-3 sm:grid-cols-2">
			<PackPreview {config} mode="light" {name} {background} />
			<PackPreview {config} mode="dark" {name} {background} />
		</div>

		<div class="grid gap-4 sm:grid-cols-2">
			<label>
				<span class="label">{t('packs.name')}</span>
				<input class="input" name="name" required maxlength={LIMITS.name} bind:value={name} placeholder={t('packs.namePlaceholder')} />
			</label>
			<label>
				<span class="label">{t('packs.description')} <span class="font-normal normal-case">{t('packs.optional')}</span></span>
				<input class="input" name="description" maxlength={LIMITS.description} bind:value={description} />
			</label>
		</div>

		<fieldset>
			<legend class="label">{t('packs.icon')}</legend>
			<div class="flex flex-wrap gap-1.5">
				{#each EMOJIS as e (e)}
					<button
						type="button"
						class="grid size-9 place-items-center rounded-lg border text-lg {config.emoji === e ? 'border-accent bg-accent/15' : 'border-line hover:bg-surface-2'}"
						onclick={() => (config.emoji = e)}
						aria-pressed={config.emoji === e}>{e}</button
					>
				{/each}
				<input class="input w-20 text-center text-lg" bind:value={config.emoji} maxlength={LIMITS.emoji} aria-label={t('packs.ownEmoji')} />
			</div>
		</fieldset>

		<div class="grid gap-4 sm:grid-cols-2">
			<fieldset class="grid gap-2">
				<legend class="label">{t('packs.mainColour')}</legend>
				<label class="flex items-center gap-2 text-sm"><input type="color" bind:value={config.accent.light} class="h-9 w-14 rounded" /> {t('packs.lightMode')}</label>
				<label class="flex items-center gap-2 text-sm"><input type="color" bind:value={config.accent.dark} class="h-9 w-14 rounded" /> {t('packs.darkMode')}</label>
				<span class="text-xs text-muted">{t('packs.mainColourHint')}</span>
			</fieldset>
			<fieldset class="grid gap-2">
				<legend class="label">{t('packs.glow')}</legend>
				<label class="flex items-center gap-2 text-sm"><input type="color" bind:value={config.glow.light} class="h-9 w-14 rounded" /> {t('packs.lightMode')}</label>
				<label class="flex items-center gap-2 text-sm"><input type="color" bind:value={config.glow.dark} class="h-9 w-14 rounded" /> {t('packs.darkMode')}</label>
				<span class="text-xs text-muted">{t('packs.glowHint')}</span>
			</fieldset>
		</div>

		<div class="grid gap-4 sm:grid-cols-2">
			<label>
				<span class="label">{t('packs.font')}</span>
				<select class="input" bind:value={config.font} style:font-family={FONT_INFO[config.font].display}>
					{#each Object.entries(FONT_INFO) as [key, f] (key)}<option value={key as FontKey}>{f.label}{key === 'caveat' ? ` ${t('packs.handwriting')}` : ''}</option>{/each}
				</select>
			</label>
			<label>
				<span class="label">{t('packs.decoration')}</span>
				<select class="input" bind:value={config.decoration}>
					{#each DECORATIONS as key (key)}<option value={key}>{t(`catalog.decoration.${key}`)}</option>{/each}
				</select>
			</label>
		</div>

		<fieldset class="grid gap-2">
			<legend class="label">{t('packs.background')} <span class="font-normal normal-case">{t('packs.optional')}</span></legend>
			<div class="flex flex-wrap items-center gap-2">
				<button type="button" class="btn-ghost text-xs" onclick={() => fileInput?.click()}><ImagePlus size={14} /> {t('packs.choosePicture')}</button>
				{#if background}
					<button
						type="button"
						class="btn-quiet text-xs"
						onclick={() => {
							clearFile();
							removeBackground = true;
						}}><Trash2 size={14} /> {t('packs.remove')}</button
					>
				{/if}
				<label class="flex flex-1 items-center gap-2 text-xs text-muted">
					{t('packs.strength')}
					<input type="range" min="0" max="0.4" step="0.02" bind:value={config.backgroundOpacity} class="flex-1 accent-[var(--accent)]" />
					{Math.round(config.backgroundOpacity * 100)} %
				</label>
			</div>
			<input
				bind:this={fileInput}
				type="file"
				name="background"
				accept="image/jpeg,image/png,image/webp,image/gif"
				class="hidden"
				onchange={() => {
					const f = fileInput?.files?.[0];
					if (filePreview) URL.revokeObjectURL(filePreview);
					filePreview = f ? URL.createObjectURL(f) : null;
					if (f) removeBackground = false;
				}}
			/>
			<span class="text-xs text-muted">{t('packs.backgroundHint')}</span>
		</fieldset>

		{#if problems.length}
			<ul class="grid gap-1 rounded-xl bg-danger/10 p-3 text-sm">
				{#each problems as p (p.key)}<li class="flex gap-2"><TriangleAlert size={16} class="mt-0.5 shrink-0 text-danger" /> {issueText(p, t)}</li>{/each}
			</ul>
		{/if}
		{#if warnings.length}
			<ul class="grid gap-1 rounded-xl bg-gold/10 p-3 text-sm">
				{#each warnings as w (w.key)}<li class="flex gap-2"><TriangleAlert size={16} class="mt-0.5 shrink-0 text-gold" /> {issueText(w, t)}</li>{/each}
				<li class="pl-6 text-xs text-muted">{t('packs.advice')}</li>
			</ul>
		{/if}
		{#if serverError}<p class="text-sm text-danger">{serverError}</p>{/if}

		<div class="flex justify-end gap-2 border-t border-line pt-4">
			<button type="button" class="btn-quiet" onclick={() => (open = false)}>{t('packs.cancel')}</button>
			<button class="btn-primary" disabled={saving || problems.length > 0 || !name.trim()}>
				{#if saving}<LoaderCircle size={16} class="animate-spin" />{/if}
				{pack ? t('packs.save') : t('packs.create')}
			</button>
		</div>
	</form>
</Modal>
