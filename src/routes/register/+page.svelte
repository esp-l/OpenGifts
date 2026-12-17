<script lang="ts">
	import { enhance } from '$app/forms';
	import { Download, LoaderCircle, PartyPopper } from '@lucide/svelte';
	import { USERNAME_PATTERN } from '#lib/username.ts';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const { t } = useI18n();
	let busy = $state(false);
	// Birthday is optional, but leaving it out is asked about once, since the family gets nothing to count down to.
	let askBirthday = $state(false);
	let keepSecret = false;
	let formEl: HTMLFormElement | undefined = $state();
	let birthdayInput: HTMLInputElement | undefined = $state();
	const allowed = $derived(data.firstRun || data.inviteValid);
	const inviter = $derived(data.invitedBy ?? t('auth.someone'));
	/** First name of the person a personal invite was made for. */
	const personalName = $derived(data.forName ? data.forName.trim().split(/\s+/)[0] : null);
</script>

<svelte:head><title>{t('auth.joinTitle')} · OpenGifts</title></svelte:head>

<div class="mx-auto max-w-md py-8">
	<div class="mb-4 flex justify-end"><LanguagePicker /></div>
	{#if data.signedIn}
		<!-- They already have an account: join the family instead of signing up again. -->
		<div class="card p-8">
			<h1 class="mb-2 flex items-center gap-2 text-2xl font-black"><PartyPopper class="text-accent" /> {t('auth.joinExistingTitle')}</h1>
			{#if !data.inviteValid}
				<p class="text-muted">{t('auth.inviteBad')}</p>
			{:else if data.startsFamily}
				<p class="text-muted">{t('auth.newFamilyExisting')}</p>
				<a href="/settings#families" class="btn-ghost mt-6">{t('auth.toSettings')}</a>
			{:else if data.alreadyMember}
				<p class="text-muted">{t('auth.alreadyMember', { family: data.familyName ?? '' })}</p>
				<a href="/people" class="btn-ghost mt-6">{t('auth.toFamily')}</a>
			{:else}
				<p>{t('auth.joinExistingText', { who: data.invitedBy ?? t('auth.someone'), family: data.familyName ?? '' })}</p>
				<p class="mt-2 text-sm text-muted">{t('settings.requestHint')}</p>
				{#if data.wishlistrUser}<p class="mt-2 text-sm text-muted">{t('auth.wishlistrExisting')}</p>{/if}
				<form method="post" action="/join" class="mt-6" use:enhance>
					<input type="hidden" name="invite" value={data.code} />
					{#if form?.message}<p class="mb-3 text-sm text-danger">{form.message}</p>{/if}
					<button class="btn-primary">{t('auth.joinExistingButton', { family: data.familyName ?? '' })}</button>
				</form>
			{/if}
		</div>
	{:else if !allowed}
		<div class="card p-8 text-center">
			<h1 class="mb-2 text-2xl font-black">{t('auth.needInvite')}</h1>
			<p class="text-muted">
				{data.code ? t('auth.inviteBad') : t('auth.inviteOnly')}
				{t('auth.inviteAsk')}
			</p>
			<a href="/login" class="btn-ghost mt-6">{t('auth.haveAccount')}</a>
		</div>
	{:else}
		<h1 class="mb-1 flex items-center gap-2 text-3xl font-black">
			<PartyPopper class="shrink-0 text-accent" />
			{personalName ? t('auth.personalHello', { name: personalName }) : t('auth.joinTitle')}
		</h1>
		{#if personalName}<p class="mb-1 font-semibold">{t('auth.personalIntro', { who: inviter })}</p>{/if}
		<p class="mb-6 text-muted">
			{#if data.firstRun}
				{t('auth.firstRunText')}
			{:else if data.startsFamily}
				{t('auth.startFamilyText', { who: data.invitedBy ?? t('auth.someone') })}
			{:else if data.familyName}
				{t('auth.joinFamilyText', { who: data.invitedBy ?? t('auth.someone') })} <strong class="text-ink">{data.familyName}</strong>.
			{/if}
		</p>
		{#if data.wishlistrUser}
			<!-- A personal invite: the inviter already filled in this person's Wishlistr account. -->
			<section class="mb-6 rounded-2xl border-2 border-accent/50 bg-accent/5 p-4">
				<h2 class="flex items-start gap-2 font-extrabold">
					<Download size={18} class="mt-0.5 shrink-0 text-accent" />
					{t('auth.wishlistrReadyTitle', { who: inviter })}
				</h2>
				<p class="mt-2 text-sm">{t('auth.wishlistrReady', { username: data.wishlistrUser })}</p>
				{#if data.forName}<p class="mt-2 text-xs text-muted">{t('auth.notYou', { name: data.forName, who: inviter })}</p>{/if}
			</section>
		{/if}
		{#if !data.firstRun && !data.startsFamily}
			<p class="mb-6 rounded-xl border border-line p-3 text-sm">
				{t('auth.haveAccountJoin')}
				<a href="/login?next={encodeURIComponent(`/register?invite=${data.code}`)}" class="font-semibold text-accent hover:underline">{t('auth.signInToJoin')}</a>
			</p>
		{/if}
		<form
			method="post"
			class="card grid gap-4 p-6"
			bind:this={formEl}
			use:enhance={({ formData, cancel }) => {
				if (!String(formData.get('birthday') ?? '').trim() && !keepSecret) {
					cancel();
					askBirthday = true;
					return;
				}
				busy = true;
				return async ({ update }) => {
					await update({ reset: false });
					busy = false;
				};
			}}
		>
			<input type="hidden" name="invite" value={data.code} />
			<label>
				<span class="label">{t('auth.yourName')}</span>
				<input class="input" name="name" autocomplete="name" required value={form?.name ?? data.forName ?? ''} placeholder={t('auth.yourNamePlaceholder')} />
			</label>
			<label>
				<span class="label">{t('auth.username')}</span>
				<input
					class="input"
					name="username"
					autocomplete="username"
					required
					pattern={USERNAME_PATTERN}
					title={t('auth.usernameHint')}
					value={form?.username ?? ''}
					placeholder={t('auth.usernamePlaceholder')}
				/>
			</label>
			<label>
				<span class="label">{t('auth.email')}</span>
				<input class="input" type="email" name="email" autocomplete="email" required value={form?.email ?? ''} />
			</label>
			<label>
				<span class="label">{t('auth.password')}</span>
				<input class="input" type="password" name="password" autocomplete="new-password" minlength="8" required />
			</label>
			<label>
				<span class="label">{t('auth.birthday')} <span class="font-normal normal-case">{t('auth.optional')}</span></span>
				<input class="input" type="date" name="birthday" bind:this={birthdayInput} value={form?.birthday ?? ''} />
				<span class="mt-1 block text-xs text-muted">{t('auth.birthdayHint')}</span>
			</label>
			{#if data.startsFamily}
				<label>
					<span class="label">{t('auth.familyName')}</span>
					<input class="input" name="familyName" maxlength="60" value={form?.familyName ?? ''} placeholder={t('auth.familyNamePlaceholder')} />
				</label>
			{/if}
			{#if form?.message}<p class="text-sm text-danger">{form.message}</p>{/if}
			<p class="text-xs text-muted"><a href="/privacy" target="_blank" class="text-accent hover:underline">{t('auth.privacyNote')}</a></p>
			<button class="btn-primary py-2.5" disabled={busy}>
				{#if busy}<LoaderCircle size={16} class="animate-spin" />{/if}
				{busy && data.wishlistrUser ? t('auth.importingList') : t('auth.createAccount')}
			</button>
		</form>
		<Modal bind:open={askBirthday} title={t('auth.birthdaySecretTitle')}>
			<p class="text-sm text-muted">{t('auth.birthdaySecretText')}</p>
			{#snippet footer()}
				<button
					type="button"
					class="btn-ghost"
					onclick={() => {
						keepSecret = true;
						askBirthday = false;
						formEl?.requestSubmit();
					}}>{t('auth.birthdayKeepSecret')}</button
				>
				<button
					type="button"
					class="btn-primary"
					onclick={() => {
						askBirthday = false;
						setTimeout(() => birthdayInput?.focus());
					}}>{t('auth.birthdayAdd')}</button
				>
			{/snippet}
		</Modal>
	{/if}
</div>
