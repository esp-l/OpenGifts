<script lang="ts">
	import { KeyRound } from '@lucide/svelte';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = useI18n().t;
	let submitting = $state(false);
</script>

<svelte:head>
	<title>{t('auth.resetTitle')} · OpenGifts</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="mx-auto max-w-md py-10">
	<div class="mb-4 flex justify-end"><LanguagePicker /></div>
	<div class="card p-8">
		{#if data.reset}
			<h1 class="flex items-center gap-2 text-2xl font-black"><KeyRound class="text-accent" /> {t('auth.resetTitle')}</h1>
			<p class="mt-2 text-sm text-muted">{t('auth.resetFor', { name: data.reset.name, username: data.reset.username })}</p>
			<form method="post" class="mt-6 grid gap-4" onsubmit={() => (submitting = true)}>
				<input type="text" name="username" autocomplete="username" value={data.reset.username} hidden readonly />
				<label>
					<span class="label">{t('auth.newPassword')}</span>
					<input class="input" type="password" name="password" required minlength={data.minLength} maxlength="128" autocomplete="new-password" />
				</label>
				<label>
					<span class="label">{t('auth.repeatPassword')}</span>
					<input class="input" type="password" name="repeat" required minlength={data.minLength} maxlength="128" autocomplete="new-password" />
				</label>
				{#if form?.message}<p class="text-sm text-danger">{form.message}</p>{/if}
				<button class="btn-primary" disabled={submitting}>{t('auth.resetSave')}</button>
			</form>
		{:else}
			<h1 class="text-2xl font-black">{t('auth.resetInvalidTitle')}</h1>
			<p class="mt-2 text-sm text-muted">{t('errors.resetLinkInvalid')}</p>
			<a href="/login" class="btn-ghost mt-6 inline-flex">{t('auth.signIn')}</a>
		{/if}
	</div>
</div>
