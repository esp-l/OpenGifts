<script lang="ts">
	import { Gift, EyeOff, Sparkles, Layers } from '@lucide/svelte';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { t } = useI18n();

	const FEATURES = [
		{ icon: Gift, title: 'auth.featureLinkTitle', text: 'auth.featureLinkText' },
		{ icon: EyeOff, title: 'auth.featureSecretTitle', text: 'auth.featureSecretText' },
		{ icon: Layers, title: 'auth.featureSortTitle', text: 'auth.featureSortText' }
	] as const;
</script>

<section class="mx-auto grid max-w-4xl items-center gap-10 py-10 md:grid-cols-[1.2fr_1fr]">
	<div>
		<div class="mb-4 flex flex-wrap items-center gap-3">
			<p class="chip border-accent/40 text-accent"><Sparkles size={12} /> {t('auth.forFamily')}</p>
			<LanguagePicker />
		</div>
		<h1 class="text-4xl leading-tight font-black sm:text-5xl">
			{t('auth.heroLine1')}<br /><span class="text-accent">{t('auth.heroSurprises')}</span>
			{t('auth.heroLine2')}
		</h1>
		<p class="mt-4 max-w-md text-lg text-muted">{t('auth.heroText')}</p>
		<div class="mt-8 flex flex-wrap gap-3">
			{#if data.firstRun}
				<a href="/register" class="btn-primary px-6 py-3 text-base">{t('auth.createFirst')}</a>
			{:else}
				<a href="/login" class="btn-primary px-6 py-3 text-base">{t('auth.signIn')}</a>
			{/if}
		</div>
		{#if !data.firstRun}
			<p class="mt-3 text-sm text-muted">{t('auth.newHere')}</p>
		{/if}
	</div>
	<ul class="grid gap-3">
		{#each FEATURES as f, i (f.title)}
			<li class="card flex gap-4 p-4" style:transform="rotate({[-1.2, 0.8, -0.6][i]}deg)">
				<span class="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><f.icon size={20} /></span>
				<div>
					<h3 class="font-extrabold">{t(f.title)}</h3>
					<p class="text-sm text-muted">{t(f.text)}</p>
				</div>
			</li>
		{/each}
	</ul>
</section>
