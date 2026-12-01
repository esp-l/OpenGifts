<script lang="ts">
	import { enhance } from '$app/forms';
	import { Users, Star, Trash2, UserPlus, X, LogOut } from '@lucide/svelte';
	import ShareToggle from './ShareToggle.svelte';
	import Avatar from './Avatar.svelte';
	import { untrack } from 'svelte';
	import { THEME_INFO, THEMES, type ThemeKey } from '#lib/themes.ts';
	import { FONT_INFO, fontOptions, resolveFont, type FontKey } from '#lib/fonts.ts';
	import type { PackView } from '#lib/types.ts';
	import type { WishlistView } from '#lib/types.ts';
	import Modal from './Modal.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	const { t } = useI18n();

	type Person = { id: string; name: string; image: string | null };
	let {
		open = $bindable(false),
		list = null,
		canDelete = false,
		owners = [],
		candidates = null,
		meId = null,
		isCreator = false,
		packs = [],
		sharing = null
	}: {
		open: boolean;
		list?: WishlistView | null;
		canDelete?: boolean;
		owners?: Person[];
		candidates?: Person[] | null;
		meId?: string | null;
		isCreator?: boolean;
		packs?: PackView[];
		/** Who can see the list: its families (all or some) and its share link. Owners only. */
		sharing?: {
			audience: 'all' | 'some';
			chosen: string[];
			shareCode: string | null;
			families: { id: string; name: string; memberNames: string[] }[];
		} | null;
	} = $props();

	let audience = $state<'all' | 'some'>('all');
	let chosenFamilies = $state<string[]>([]);
	let shareCode = $state<string | null>(null);
	$effect(() => {
		if (!open) return;
		untrack(() => {
			audience = list ? (sharing?.audience ?? 'all') : 'all';
			chosenFamilies = list ? [...(sharing?.chosen ?? [])] : [];
			shareCode = sharing?.shareCode ?? null;
		});
	});
	const memberList = (names: string[]) => names.slice(0, 4).join(', ') + (names.length > 4 ? ' …' : '');

	let error = $state<string | null>(null);
	// `look` is a built-in theme key or "pack:<id>". Theme and font are picked together:
	// each theme offers its own set of fonts; a pack offers its font first, then all others.
	let look = $state<string | null>('enkel');
	let font = $state<FontKey>('nunito');
	// Svelte clears radio bindings when the dialog's inputs unmount, so `look` can be null.
	const lookValue = $derived(look ?? list?.theme ?? 'enkel');
	const chosenPack = $derived(lookValue.startsWith('pack:') ? packs.find((p) => `pack:${p.id}` === lookValue) : undefined);
	const baseTheme = $derived((lookValue.startsWith('pack:') ? (list?.theme ?? 'enkel') : lookValue) as ThemeKey);
	const options = $derived(fontOptions(baseTheme, chosenPack?.config.font));
	// Whether the font was picked deliberately (stored on the list, or clicked here). If not,
	// switching theme or pack follows the new theme's/pack's own font.
	let fontPicked = $state(false);
	$effect(() => {
		if (!open) return;
		untrack(() => {
			look = list?.themePackId && packs.some((p) => p.id === list.themePackId) ? `pack:${list.themePackId}` : (list?.theme ?? 'enkel');
			fontPicked = !!list?.font;
			font = resolveFont(options, list?.font);
		});
	});
	$effect(() => {
		const o = options;
		untrack(() => (font = fontPicked ? resolveFont(o, font) : o[0]));
	});
	const packStyle = (p: PackView) => Object.entries(p.vars).map(([k, v]) => `${k}:${v}`).join(';');
	const submit = () => {
		error = null;
		return async ({ result, update }: { result: { type: string; data?: unknown }; update: () => Promise<void> }) => {
			if (result.type === 'failure') error = (result.data as { message?: string })?.message ?? t('errors.generic');
			else {
				open = false;
				await update();
			}
		};
	};
</script>

<Modal bind:open title={list ? t('listSettings.title') : t('listSettings.newTitle')} size="md">
	<form method="post" action={list ? '?/updateList' : '?/createList'} class="grid gap-4" use:enhance={submit}>
		<label>
			<span class="label">{t('listSettings.name')}</span>
			<input class="input" name="title" required maxlength="80" value={list?.title ?? ''} placeholder={t('listSettings.namePlaceholder')} />
		</label>
		<label>
			<span class="label">{t('listSettings.message')} <span class="font-normal normal-case">{t('listSettings.optional')}</span></span>
			<textarea class="input" name="description" rows="2" maxlength="500">{list?.description ?? ''}</textarea>
		</label>
		{#if list?.isDefault}
			<p class="rounded-xl bg-surface-2/60 p-3 text-sm text-muted">
				🎂🎄 {t('listSettings.defaultNote')}
				<a href="/settings" class="text-accent hover:underline">{t('listSettings.settingsLink')}</a>.
			</p>
		{:else}
			<label>
				<span class="label">{t('listSettings.date')} <span class="font-normal normal-case">{t('listSettings.dateHint')}</span></span>
				<input class="input" type="date" name="eventDate" value={list?.eventDate ?? ''} />
				<span class="mt-1 block text-xs text-muted">{t('listSettings.dateExplain')}</span>
			</label>
		{/if}
		<fieldset>
			<legend class="label">{t('listSettings.theme')}</legend>
			<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
				{#each THEMES as th (th)}
					<label
						class="theme-{th} theme-swatch flex cursor-pointer items-center gap-2 rounded-xl border border-line p-2.5 text-sm has-checked:border-accent has-checked:ring-2 has-checked:ring-accent/30"
					>
						<input type="radio" name="theme" value={th} bind:group={look} class="sr-only" />
						<span class="text-xl">{THEME_INFO[th].emoji}</span>
						<span class="min-w-0">
							<strong class="block truncate font-display">{t(`catalog.theme.${th}`)}</strong>
							<span class="block truncate text-xs text-muted">{t(`catalog.theme.${th}Desc`)}</span>
						</span>
					</label>
				{/each}
			</div>
			{#if packs.length}
				<p class="mt-3 mb-1.5 text-xs font-semibold text-muted">{t('listSettings.familyPacks')}</p>
				<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
					{#each packs as p (p.id)}
						<label
							class="theme-pack flex cursor-pointer items-center gap-2 rounded-xl border border-line p-2.5 text-sm has-checked:border-accent has-checked:ring-2 has-checked:ring-accent/30"
							style={packStyle(p)}
						>
							<input type="radio" name="theme" value="pack:{p.id}" bind:group={look} class="sr-only" />
							<span class="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-lg">{p.config.emoji}</span>
							<span class="min-w-0">
								<strong class="block truncate" style:font-family={FONT_INFO[p.config.font].display}>{p.name}</strong>
								<span class="block truncate text-xs text-muted">{p.ownerName ?? ''}</span>
							</span>
						</label>
					{/each}
				</div>
			{/if}
			<a href="/theme-packs" class="mt-2 inline-block text-xs text-accent hover:underline">{t('listSettings.makePack')}</a>
		</fieldset>
		<fieldset>
			<legend class="label">{t('listSettings.font')}</legend>
			<div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
				{#each options as f, i (f)}
					<label
						class="flex cursor-pointer flex-col gap-0.5 rounded-xl border border-line p-2.5 has-checked:border-accent has-checked:ring-2 has-checked:ring-accent/30"
					>
						<input type="radio" name="font" value={f} bind:group={font} onchange={() => (fontPicked = true)} class="sr-only" />
						<span class="truncate text-xl leading-tight" style:font-family={FONT_INFO[f].display}>{t('listSettings.sample')}</span>
						<span class="truncate text-xs text-muted">{FONT_INFO[f].label}{f === 'caveat' ? ` ${t('listSettings.handwriting')}` : ''}{i === 0 ? (chosenPack ? t('listSettings.packsOwn') : t('listSettings.themesOwn')) : ''}</span>
					</label>
				{/each}
			</div>
		</fieldset>
		{#if sharing && sharing.families.length > 1}
			<fieldset class="grid gap-2">
				<legend class="label">{t('share.whichFamilies')}</legend>
				<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm has-checked:border-accent has-checked:bg-accent/5">
					<input type="radio" name="audience" value="all" bind:group={audience} class="mt-1 accent-[var(--accent)]" />
					<strong>{t('share.allFamilies')}</strong>
				</label>
				<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm has-checked:border-accent has-checked:bg-accent/5">
					<input type="radio" name="audience" value="some" bind:group={audience} class="mt-1 accent-[var(--accent)]" />
					<span><strong>{t('share.someFamilies')}</strong> <span class="block text-xs text-muted">{t('share.someFamiliesHint')}</span></span>
				</label>
				{#if audience === 'some'}
					<div class="ml-7 grid gap-1.5">
						{#each sharing.families as f (f.id)}
							<label class="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line p-2.5 text-sm has-checked:border-accent">
								<input type="checkbox" name="families" value={f.id} bind:group={chosenFamilies} class="mt-0.5 accent-[var(--accent)]" />
								<span class="min-w-0">
									<strong class="flex items-center gap-1.5"><Users size={13} class="shrink-0" /> {f.name}</strong>
									<span class="block truncate text-xs text-muted">{memberList(f.memberNames)}</span>
								</span>
							</label>
						{/each}
					</div>
				{/if}
			</fieldset>
		{/if}
		{#if error}<p class="text-sm text-danger">{error}</p>{/if}
		<button class="btn-primary">{list ? t('listSettings.save') : t('listSettings.create')}</button>
	</form>

	{#if list && sharing}
		<section class="mt-6 border-t border-line pt-4">
			<ShareToggle listId={list.id} title={t('listSettings.whoCanSee')} bind:code={shareCode} />
		</section>
	{/if}

	{#if list && !list.isDefault}
		<section class="mt-6 grid gap-3 border-t border-line pt-4">
			<div>
				<h3 class="font-extrabold">{t('listSettings.owners')}</h3>
				<p class="text-sm text-muted">
					{t('listSettings.ownersText')}
				</p>
			</div>
			<ul class="grid gap-1.5">
				{#each owners as o, i (o.id)}
					<li class="flex items-center gap-2 text-sm">
						<Avatar name={o.name} image={o.image} size={28} />
						<span class="flex-1 font-semibold">
							{o.id === meId ? t('listSettings.you', { name: o.name }) : o.name}{#if i === 0}<span class="ml-1 text-xs font-normal text-muted">{t('listSettings.madeIt')}</span>{/if}
						</span>
						{#if i > 0 && (isCreator || o.id === meId)}
							<form
								method="post"
								action="?/removeCoOwner"
								use:enhance={({ cancel }) => {
									const msg = o.id === meId ? t('listSettings.confirmLeave') : t('listSettings.confirmRemove', { name: o.name });
									if (!confirm(msg)) return cancel();
									return submit();
								}}
							>
								<input type="hidden" name="userId" value={o.id} />
								<button class="btn-quiet px-2 py-1 text-xs">
									{#if o.id === meId}<LogOut size={14} /> {t('listSettings.leave')}{:else}<X size={14} /> {t('listSettings.remove')}{/if}
								</button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
			{#if candidates && candidates.length}
				<form method="post" action="?/addCoOwner" class="flex gap-2" use:enhance={submit}>
					<select name="userId" class="input" required aria-label={t('listSettings.choosePerson')}>
						{#each candidates as c (c.id)}<option value={c.id}>{c.name}</option>{/each}
					</select>
					<button class="btn-ghost shrink-0"><UserPlus size={16} /> {t('listSettings.addOwner')}</button>
				</form>
			{:else if candidates}
				<p class="text-xs text-muted">{t('listSettings.everyoneOwns')}</p>
			{/if}
		</section>
	{/if}

	{#if list}
		<div class="mt-6 flex flex-wrap gap-2 border-t border-line pt-4">
			{#if !list.isDefault && isCreator && owners.length === 1}
				<form method="post" action="?/makeDefault" use:enhance={submit}>
					<button class="btn-ghost text-xs"><Star size={14} /> {t('listSettings.makeMain')}</button>
				</form>
			{/if}
			{#if canDelete && isCreator}
				<form
					method="post"
					action="?/deleteList"
					use:enhance={({ cancel }) => {
						if (!confirm(t('listSettings.confirmDelete', { title: list.title }))) return cancel();
						return submit();
					}}
				>
					<button class="btn-danger text-xs"><Trash2 size={14} /> {t('listSettings.delete')}</button>
				</form>
			{/if}
		</div>
	{/if}
</Modal>
