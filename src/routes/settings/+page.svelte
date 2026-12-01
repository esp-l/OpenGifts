<script lang="ts">
	import { enhance } from '$app/forms';
	import { Check, LogOut, Plus, Users, Palette, Settings2, FileDown, Trash2, UserPlus } from '@lucide/svelte';
	import ShareToggle from '#lib/components/ShareToggle.svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import WishlistrImport from '#lib/components/WishlistrImport.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = useI18n();
	const t = i18n.t;

	let avatarInput: HTMLInputElement | undefined = $state();
	let avatarForm: HTMLFormElement | undefined = $state();

	const msg = (section: string) => (form && 'section' in form && form.section === section ? form : null);
</script>

<svelte:head><title>{t('settings.title')} · OpenGifts</title></svelte:head>

<h1 class="mb-8 text-3xl font-black">{t('settings.title')}</h1>

<div class="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
	<div class="grid content-start gap-8">
		<!-- Profile -->
		<section class="card p-6">
			<h2 class="mb-4 text-lg font-extrabold">{t('settings.profile')}</h2>
			<div class="mb-5 flex items-center gap-4">
				<Avatar name={data.profile.name} image={data.profile.image} size={72} />
				<form method="post" action="?/avatar" enctype="multipart/form-data" use:enhance bind:this={avatarForm} class="flex flex-wrap gap-2">
					<input bind:this={avatarInput} type="file" name="avatar" accept="image/*" class="hidden" onchange={() => avatarForm?.requestSubmit()} />
					<button type="button" class="btn-ghost text-xs" onclick={() => avatarInput?.click()}>{t('settings.changePicture')}</button>
					{#if data.profile.image}<button name="remove" value="1" class="btn-quiet text-xs">{t('settings.remove')}</button>{/if}
				</form>
			</div>
			{#if msg('avatar')?.message}<p class="mb-3 text-sm text-danger">{msg('avatar')?.message}</p>{/if}
			<form method="post" action="?/profile" class="grid gap-4" use:enhance={() => async ({ update }) => update({ reset: false })}>
				<label><span class="label">{t('settings.name')}</span><input class="input" name="name" required maxlength="60" value={data.profile.name} /></label>
				<div class="grid gap-4 sm:grid-cols-2">
					<label><span class="label">{t('settings.birthday')}</span><input class="input" type="date" name="birthday" value={data.profile.birthday ?? ''} /></label>
					<label><span class="label">{t('settings.location')}</span><input class="input" name="location" maxlength="60" value={data.profile.location ?? ''} placeholder={t('settings.locationPlaceholder')} /></label>
				</div>
				<p class="text-xs text-muted">{t('settings.usernameEmail', { username: data.profile.username ?? '', email: data.profile.email })}</p>
				{#if msg('profile')?.message}<p class="text-sm text-danger">{msg('profile')?.message}</p>{/if}
				<button class="btn-primary justify-self-start">{#if msg('profile')?.ok}<Check size={16} /> {t('settings.saved')}{:else}{t('settings.save')}{/if}</button>
			</form>
		</section>

		{#if data.isAdmin}
			<a href="/admin" class="card flex items-center gap-3 p-5 hover:bg-surface-2 {data.siteConfigured ? '' : 'border-gold/60'}">
				<span class="grid size-10 place-items-center rounded-xl bg-accent/15 text-accent"><Settings2 size={20} /></span>
				<span class="flex-1">
					<strong class="block">{t('settings.siteSetup')}</strong>
					<span class="text-sm {data.siteConfigured ? 'text-muted' : 'font-semibold text-gold'}">
						{data.siteConfigured ? t('settings.siteSetupText') : t('settings.siteSetupNeeded')}
					</span>
				</span>
			</a>
		{/if}

		<!-- Theme packs -->
		<a href="/theme-packs" class="card flex items-center gap-3 p-5 hover:bg-surface-2">
			<span class="grid size-10 place-items-center rounded-xl bg-accent/15 text-accent"><Palette size={20} /></span>
			<span class="flex-1">
				<strong class="block">{t('settings.themePacks')}</strong>
				<span class="text-sm text-muted">{t('settings.themePacksText')}</span>
			</span>
		</a>

		<!-- Import -->
		<section class="card p-6">
			<h2 class="mb-1 text-lg font-extrabold">{t('importer.title')}</h2>
			<p class="mb-4 text-sm text-muted">{t('importer.intro')}</p>
			<WishlistrImport lists={data.importLists} hasAvatar={!!data.profile.image} />
		</section>

		<!-- Password -->
		<section class="card p-6">
			<h2 class="mb-4 text-lg font-extrabold">{t('settings.changePassword')}</h2>
			<form method="post" action="?/password" class="grid gap-4" use:enhance>
				<label><span class="label">{t('settings.currentPassword')}</span><input class="input" type="password" name="currentPassword" autocomplete="current-password" required /></label>
				<label><span class="label">{t('settings.newPassword')}</span><input class="input" type="password" name="newPassword" autocomplete="new-password" minlength="8" required /></label>
				{#if msg('password')?.message}<p class="text-sm text-danger">{msg('password')?.message}</p>{/if}
				{#if msg('password')?.ok}<p class="text-sm text-mint">{t('settings.passwordChanged')}</p>{/if}
				<button class="btn-ghost justify-self-start">{t('settings.changePassword')}</button>
			</form>
		</section>
	</div>

	<div class="grid content-start gap-8">
		<!-- Families -->
		<section class="card p-6">
			<h2 class="mb-1 text-lg font-extrabold" id="families">{t('settings.families')}</h2>
			<p class="mb-4 text-sm text-muted">{t('settings.familiesText')}</p>
			{#each data.familyRequests as r (r.familyId)}
				<div class="mb-3 rounded-xl border border-accent/50 bg-accent/5 p-3 text-sm">
					<p>{t('settings.requestText', { who: r.invitedBy ?? t('auth.someone'), family: r.familyName })}</p>
					<p class="mt-1 text-xs text-muted">{t('settings.requestHint')}</p>
					<div class="mt-2 flex gap-2">
						<form method="post" action="?/answerFamilyRequest" use:enhance>
							<input type="hidden" name="familyId" value={r.familyId} />
							<input type="hidden" name="accept" value="1" />
							<button class="btn-primary px-3 py-1.5 text-xs"><Check size={14} /> {t('settings.requestAccept')}</button>
						</form>
						<form method="post" action="?/answerFamilyRequest" use:enhance>
							<input type="hidden" name="familyId" value={r.familyId} />
							<button class="btn-quiet px-3 py-1.5 text-xs">{t('settings.requestDecline')}</button>
						</form>
					</div>
				</div>
			{/each}
			<ul class="mb-4 grid gap-2">
				{#each data.families as f (f.id)}
					<li class="flex flex-wrap items-center gap-2 rounded-xl border border-line p-3">
						{#if f.role === 'admin'}
							<form method="post" action="?/renameFamily" use:enhance={() => async ({ update }) => update({ reset: false })} class="flex min-w-0 basis-full gap-2 sm:flex-1 sm:basis-auto">
								<input type="hidden" name="familyId" value={f.id} />
								<input class="input min-w-0 py-1.5" name="name" value={f.name} maxlength="60" aria-label={t('settings.familyName')} />
								<button class="btn-quiet px-2 text-xs">{t('settings.save')}</button>
							</form>
						{:else}
							<strong class="min-w-0 flex-1 truncate">{f.name}</strong>
						{/if}
						<span class="chip {f.role === 'admin' ? 'ml-auto sm:ml-0' : ''}"><Users size={12} /> {f.memberCount}</span>
						<form
							method="post"
							action="?/leaveFamily"
							use:enhance={({ cancel }) => {
								if (!confirm(t('settings.confirmLeave', { name: f.name }))) cancel();
							}}
						>
							<input type="hidden" name="familyId" value={f.id} />
							<button class="btn-quiet px-2 text-xs" title={t('settings.leaveFamily')}><LogOut size={14} /></button>
						</form>
						{#if f.suggestable.length}
							<details class="basis-full text-sm">
								<summary class="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-accent"><UserPlus size={13} /> {t('settings.addKnown')}</summary>
								<form method="post" action="?/suggestMembers" use:enhance class="mt-2 grid gap-2">
									<input type="hidden" name="familyId" value={f.id} />
									<p class="text-xs text-muted">{t('settings.addKnownHint', { family: f.name })}</p>
									<div class="flex flex-wrap gap-2">
										{#each f.suggestable as s (s.id)}
											<label
												class="flex items-center gap-2 rounded-full border border-line py-1 pr-3 pl-1 has-checked:border-accent has-checked:bg-accent/10 {s.pending ? 'opacity-60' : 'cursor-pointer'}"
											>
												<input type="checkbox" name="userId" value={s.id} class="sr-only" disabled={s.pending} />
												<Avatar name={s.name} image={s.image} size={22} />
												{s.name}{#if s.pending}<span class="text-xs text-muted">· {t('settings.asked')}</span>{/if}
											</label>
										{/each}
									</div>
									<button class="btn-ghost justify-self-start px-3 py-1.5 text-xs">{t('settings.askToJoin')}</button>
								</form>
							</details>
						{/if}
					</li>
				{/each}
			</ul>
			<form method="post" action="?/createFamily" use:enhance class="flex gap-2">
				<input class="input min-w-0" name="name" placeholder={t('settings.newFamilyPlaceholder')} maxlength="60" required />
				<button class="btn-ghost shrink-0"><Plus size={16} /> {t('settings.create')}</button>
			</form>
			{#if msg('families')?.message}<p class="mt-2 text-sm text-danger">{msg('families')?.message}</p>{/if}
		</section>

		<!-- Sharing: who outside the families can see each list -->
		<section class="card p-6" id="sharing">
			<h2 class="mb-1 text-lg font-extrabold">{t('share.settingsTitle')}</h2>
			<p class="mb-5 text-sm text-muted">{t('share.settingsText')}</p>
			<div class="grid gap-6">
				{#each data.sharing as l (l.id)}
					<div class="grid gap-1">
						<ShareToggle listId={l.id} title={l.title} code={l.shareCode} />
						{#if l.someFamilies}<a href={l.href} class="text-xs text-muted hover:text-ink">{t('settings.someFamiliesNote')}</a>{/if}
					</div>
				{/each}
			</div>
		</section>

		<!-- Your data -->
		<section class="card p-6">
			<h2 class="mb-1 text-lg font-extrabold">{t('settings.yourData')}</h2>
			<p class="mb-4 text-sm text-muted">
				{t('settings.yourDataText')}
				<a href="/privacy" class="text-accent hover:underline">{t('settings.privacyLink')}</a>
			</p>
			<a href="/settings/export" class="btn-ghost" download><FileDown size={16} /> {t('settings.export')}</a>

			<details class="mt-6 rounded-xl border border-danger/40 p-4" open={msg('delete') != null}>
				<summary class="cursor-pointer font-bold text-danger">{t('settings.deleteAccount')}</summary>
				<p class="mt-2 text-sm">{t('settings.deleteText')}</p>
				<form
					method="post"
					action="?/deleteAccount"
					class="mt-4 grid gap-3 sm:max-w-sm"
					use:enhance={({ cancel }) => {
						if (!confirm(t('settings.deleteConfirm'))) cancel();
					}}
				>
					<label>
						<span class="label">{t('settings.deletePassword')}</span>
						<input class="input" type="password" name="password" autocomplete="current-password" required />
					</label>
					{#if msg('delete')?.message}<p class="text-sm text-danger">{msg('delete')?.message}</p>{/if}
					<button class="btn justify-self-start bg-danger px-4 py-2 text-white hover:opacity-90"><Trash2 size={16} /> {t('settings.deleteButton')}</button>
				</form>
			</details>
		</section>
	</div>
</div>
