<script lang="ts">
	import { enhance } from '$app/forms';
	import { Download, LoaderCircle, PartyPopper } from '@lucide/svelte';
	import { USERNAME_PATTERN } from '#lib/username.ts';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const { t } = useI18n();
	let busy = $state(false);
	const allowed = $derived(data.firstRun || data.inviteValid);
</script>

<svelte:head><title>{t('auth.joinTitle')} · OpenGifts</title></svelte:head>

<div class="mx-auto max-w-md py-8">
	<div class="mb-4 flex justify-end"><LanguagePicker /></div>
	{#if !allowed}
		<div class="card p-8 text-center">
			<h1 class="mb-2 text-2xl font-black">{t('auth.needInvite')}</h1>
			<p class="text-muted">
				{data.code ? t('auth.inviteBad') : t('auth.inviteOnly')}
				{t('auth.inviteAsk')}
			</p>
			<a href="/login" class="btn-ghost mt-6">{t('auth.haveAccount')}</a>
		</div>
	{:else}
		<h1 class="mb-1 flex items-center gap-2 text-3xl font-black"><PartyPopper class="text-accent" /> {t('auth.joinTitle')}</h1>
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
			<p class="mb-6 flex gap-2 rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm">
				<Download size={16} class="mt-0.5 shrink-0 text-accent" />
				<span>{t('auth.wishlistrReady', { who: data.invitedBy ?? t('auth.someone'), username: data.wishlistrUser })}</span>
			</p>
		{/if}
		<form
			method="post"
			class="card grid gap-4 p-6"
			use:enhance={() => {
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
				<input class="input" type="date" name="birthday" value={form?.birthday ?? ''} />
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
	{/if}
</div>
