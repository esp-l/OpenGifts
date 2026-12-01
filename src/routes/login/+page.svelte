<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { LoaderCircle } from '@lucide/svelte';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const { t } = useI18n();
	let busy = $state(false);
</script>

<svelte:head><title>{t('auth.signIn')} · OpenGifts</title></svelte:head>

<div class="mx-auto max-w-sm py-8">
	<div class="mb-4 flex justify-end"><LanguagePicker /></div>
	<h1 class="mb-1 text-3xl font-black">{t('auth.loginTitle')}</h1>
	<p class="mb-6 text-muted">{t('auth.loginSub')}</p>
	{#if data.sharedBy}
		<div class="mb-6 rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm">
			<p class="font-semibold">{t('share.sharedBy', { name: data.sharedBy })}</p>
			<p class="mt-1 text-muted">{t('share.noAccount', { first: data.sharedBy.split(' ')[0] })}</p>
		</div>
	{:else if data.toList}
		<p class="mb-6 rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm font-semibold">{t('share.loginToSee')}</p>
	{/if}
	{#if page.url.searchParams.has('deleted')}
		<p class="mb-6 rounded-xl border border-mint/40 bg-mint/10 p-3 text-sm">{t('auth.accountDeleted')}</p>
	{/if}
	<form
		method="post"
		class="card grid gap-4 p-6"
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				await update();
				busy = false;
			};
		}}
	>
		<label>
			<span class="label">{t('auth.usernameOrEmail')}</span>
			<input class="input" name="identifier" autocomplete="username" required value={form?.identifier ?? ''} />
		</label>
		<label>
			<span class="label">{t('auth.password')}</span>
			<input class="input" type="password" name="password" autocomplete="current-password" required />
		</label>
		{#if form?.message}<p class="text-sm text-danger">{form.message}</p>{/if}
		<button class="btn-primary py-2.5" disabled={busy}>
			{#if busy}<LoaderCircle size={16} class="animate-spin" />{/if}
			{t('auth.signIn')}
		</button>
	</form>
	<p class="mt-4 text-center text-sm text-muted">{t('auth.forgot')}</p>
</div>
