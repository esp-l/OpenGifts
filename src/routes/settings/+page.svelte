<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { Copy, Check, LogOut, Plus, Users, Home, Palette, Settings2, LoaderCircle, FileDown, Trash2, UserPlus, UserCheck, Link as LinkIcon } from '@lucide/svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import WishlistrImport from '#lib/components/WishlistrImport.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import { LOCALES } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = useI18n();
	const t = i18n.t;

	let inviteKind = $state<'join' | 'new_family'>('join');
	/** "link": a shareable invite; "personal": for one named person, with their Wishlistr list. */
	let inviteMode = $state<'link' | 'personal'>(page.url.hash === '#invite-personal' ? 'personal' : 'link');
	let inviteForName = $state('');
	let creatingInvite = $state(false);
	let copiedCode = $state<string | null>(null);
	let avatarInput: HTMLInputElement | undefined = $state();
	let avatarForm: HTMLFormElement | undefined = $state();

	const inviteUrl = (code: string) => `${page.url.origin}/register?invite=${code}`;
	async function copy(code: string) {
		await navigator.clipboard.writeText(inviteUrl(code));
		copiedCode = code;
		setTimeout(() => (copiedCode = null), 1800);
	}
	const msg = (section: string) => (form && 'section' in form && form.section === section ? form : null);
	const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(LOCALES[i18n.lang], { day: 'numeric', month: 'short' });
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

		<!-- Invites -->
		<section class="card p-6" id="invite">
			<h2 class="mb-3 text-lg font-extrabold">{t('settings.invite')}</h2>
			<div class="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-line bg-surface/60 p-1" role="tablist" aria-label={t('settings.invite')}>
				{#each [{ id: 'link', label: t('settings.inviteTabLink'), icon: LinkIcon }, { id: 'personal', label: t('settings.inviteTabPersonal'), icon: UserPlus }] as tab (tab.id)}
					<button
						type="button"
						role="tab"
						aria-selected={inviteMode === tab.id}
						class="flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-center text-sm leading-tight font-semibold {inviteMode === tab.id
							? 'bg-accent text-accent-ink'
							: 'text-muted hover:bg-surface-2 hover:text-ink'}"
						onclick={() => (inviteMode = tab.id as 'link' | 'personal')}><tab.icon size={15} class="shrink-0" /> {tab.label}</button
					>
				{/each}
			</div>
			<p class="mb-4 text-sm text-muted">{inviteMode === 'personal' ? t('settings.personalText') : t('settings.inviteText')}</p>
			<form
				method="post"
				action="?/createInvite"
				class="grid gap-4"
				use:enhance={() => {
					creatingInvite = true;
					return async ({ update, result }) => {
						await update({ reset: result.type === 'success' });
						if (result.type === 'success') inviteForName = '';
						creatingInvite = false;
					};
				}}
			>
				<input type="hidden" name="mode" value={inviteMode} />
				{#if inviteMode === 'personal'}
					<div class="grid gap-3 sm:grid-cols-2">
						<label>
							<span class="label">{t('settings.inviteForName')}</span>
							<input class="input" name="forName" maxlength="60" required bind:value={inviteForName} placeholder={t('settings.inviteForNamePlaceholder')} />
						</label>
						<label>
							<span class="label">{t('settings.inviteWishlistr')}</span>
							<input class="input" name="wishlistr" maxlength="300" required placeholder="wishlistr.com/…" />
						</label>
					</div>
					<p class="flex gap-2 rounded-xl border border-gold/40 bg-gold/5 p-3 text-sm">
						<UserCheck size={16} class="mt-0.5 shrink-0 text-gold" />
						<span>{t('settings.personalOnce', { name: inviteForName.trim() })}</span>
					</p>
				{/if}
				<div class="grid gap-2 sm:grid-cols-2">
					<label class="flex items-start gap-3 rounded-xl border border-line p-3 text-sm has-checked:border-accent has-checked:bg-accent/5">
						<input type="radio" name="kind" value="join" bind:group={inviteKind} class="mt-1 accent-[var(--accent)]" />
						<span><strong class="flex items-center gap-1"><Users size={14} /> {t('settings.joinOurs')}</strong>
							<span class="text-muted">{t('settings.joinOursText')}</span></span
						>
					</label>
					<label class="flex items-start gap-3 rounded-xl border border-line p-3 text-sm has-checked:border-accent has-checked:bg-accent/5">
						<input type="radio" name="kind" value="new_family" bind:group={inviteKind} class="mt-1 accent-[var(--accent)]" />
						<span><strong class="flex items-center gap-1"><Home size={14} /> {t('settings.startOwn')}</strong>
							<span class="text-muted">{t('settings.startOwnText')}</span></span
						>
					</label>
				</div>
				<div class="grid gap-4 sm:grid-cols-3">
					{#if inviteKind === 'join'}
						<label>
							<span class="label">{t('settings.family')}</span>
							<select class="input" name="familyId">
								{#each data.families as f (f.id)}<option value={f.id}>{f.name}</option>{/each}
							</select>
						</label>
					{/if}
					{#if inviteMode === 'link'}
						<label>
							<span class="label">{t('settings.uses')}</span>
							<select class="input" name="maxUses">
								<option value="1">{t('settings.once')}</option>
								<option value="5">{t('settings.times', { n: 5 })}</option>
								<option value="20">{t('settings.times', { n: 20 })}</option>
							</select>
						</label>
					{/if}
					<label>
						<span class="label">{t('settings.expires')}</span>
						<select class="input" name="expires">
							<option value="7">{t('settings.inWeek')}</option>
							<option value="30">{t('settings.inMonth')}</option>
							<option value="0">{t('settings.never')}</option>
						</select>
					</label>
				</div>
				{#if msg('invites')?.message}<p class="text-sm text-danger">{msg('invites')?.message}</p>{/if}
				<button class="btn-primary justify-self-start" disabled={creatingInvite || (inviteKind === 'join' && data.families.length === 0)}>
					{#if creatingInvite}<LoaderCircle size={16} class="animate-spin" />{:else}<Plus size={16} />{/if}
					{inviteMode === 'personal' ? t('settings.makePersonal') : t('settings.makeInvite')}
				</button>
			</form>

			{#if data.invites.length}
				<ul class="mt-6 grid gap-2">
					{#each data.invites as inv (inv.code)}
						{@const personal = !!inv.wishlistrUser}
						<li
							class="grid gap-2 rounded-xl border p-3 text-sm {inv.active ? (personal ? 'border-gold/40' : 'border-line') : 'border-line/50 opacity-50'} {form &&
							'created' in form &&
							form.created === inv.code
								? 'border-accent! bg-accent/5'
								: ''}"
						>
							<div class="min-w-0">
								{#if personal}
									<span class="mb-1 inline-flex items-center gap-1 rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-bold text-gold"><UserCheck size={12} /> {t('settings.personalBadge')}</span>
								{/if}
								<strong class="block"
									>{#if inv.forName}{t('settings.inviteFor', { name: inv.forName })} · {/if}{inv.kind === 'join'
										? t('settings.inviteJoin', { family: inv.familyName ?? t('settings.theFamily') })
										: t('settings.inviteStart')}</strong
								>
								{#if inv.wishlistrUser}<span class="block text-xs text-accent">{t('settings.inviteWithList', { username: inv.wishlistrUser })}</span>{/if}
								<span class="text-xs text-muted">
									{t('settings.used', { n: inv.uses, max: inv.maxUses })}{#if inv.expiresAt}{t('settings.expiresOn', { date: fmtDate(inv.expiresAt) })}{/if}{#if !inv.active}{t('settings.inactive')}{/if}
								</span>
							</div>
							{#if inv.active}
								{#if personal && inv.forName}<p class="text-xs font-semibold text-gold">{t('settings.personalSendTo', { name: inv.forName })}</p>{/if}
								<input
									class="input py-1.5 font-mono text-xs"
									readonly
									value={inviteUrl(inv.code)}
									aria-label={t('settings.inviteLink')}
									onfocus={(e) => e.currentTarget.select()}
								/>
								<div class="flex flex-wrap items-center gap-2">
									<button class="btn-ghost px-3 py-1.5 text-xs" onclick={() => copy(inv.code)}>
										{#if copiedCode === inv.code}<Check size={14} /> {t('settings.copied')}{:else}<Copy size={14} /> {t('settings.copyLink')}{/if}
									</button>
									<form method="post" action="?/revokeInvite" use:enhance class="ml-auto">
										<input type="hidden" name="code" value={inv.code} />
										<button class="btn-quiet px-2 py-1.5 text-xs">{t('settings.revoke')}</button>
									</form>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
			{#if data.joined.length}
				<p class="mt-4 text-xs text-muted">{t('settings.joinedVia', { names: data.joined.map((j) => j.name).join(', ') })}</p>
			{/if}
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
