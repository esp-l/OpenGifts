<script lang="ts">
	import { enhance } from '$app/forms';
	import { Check, Settings2 } from '@lucide/svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = useI18n().t;
</script>

<svelte:head><title>{t('admin.title')} · OpenGifts</title></svelte:head>

<h2 class="flex items-center gap-2 {data.setup ? 'text-3xl font-black' : 'text-xl font-extrabold'}"><Settings2 class="text-accent" /> {t('admin.title')}</h2>
<p class="mt-2 text-muted">{data.setup ? t('admin.setupIntro') : t('admin.intro')}</p>

<form method="post" action={data.setup ? '?setup=1&/save' : '?/save'} class="card mt-6 grid gap-5 p-6" use:enhance={() => async ({ update }) => update({ reset: false })}>
	<label>
		<span class="label">{t('admin.operator')}</span>
		<input class="input" name="operator" maxlength="80" value={data.site.operator ?? ''} placeholder={t('admin.operatorPlaceholder')} />
		<span class="mt-1 block text-xs text-muted">{t('admin.operatorHint')}</span>
	</label>
	<label>
		<span class="label">{t('admin.welcomeEn')}</span>
		<textarea class="input" name="welcomeEn" rows="3" maxlength="1000" lang="en">{data.site.welcome.en ?? ''}</textarea>
	</label>
	<label>
		<span class="label">{t('admin.welcomeNb')}</span>
		<textarea class="input" name="welcomeNb" rows="3" maxlength="1000" lang="nb">{data.site.welcome.nb ?? ''}</textarea>
		<span class="mt-1 block text-xs text-muted">{t('admin.welcomeHint')}</span>
	</label>
	<div class="flex flex-wrap items-center gap-3">
		<button class="btn-primary">{data.setup ? t('admin.saveContinue') : t('admin.save')}</button>
		{#if form?.saved}<span class="flex items-center gap-1 text-sm text-mint"><Check size={16} /> {t('admin.saved')}</span>{/if}
		<a href="/welcome" class="ml-auto text-sm text-muted hover:text-ink">{t('admin.preview')} →</a>
	</div>
</form>
