<script lang="ts">
	import { ShieldCheck } from '@lucide/svelte';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import { IMPORTED_NAMES_DAYS, INACTIVE_YEARS } from '#lib/retention.ts';
	import type { MessageKey } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const { t } = useI18n();

	const sections: { title: MessageKey; items: (() => string)[] }[] = $derived([
		{ title: 'privacy.whoTitle', items: [() => (data.operator ? t('privacy.who', { operator: data.operator }) : t('privacy.whoUnknown'))] },
		{
			title: 'privacy.whatTitle',
			items: [() => t('privacy.whatAccount'), () => t('privacy.whatContent'), () => t('privacy.whatActivity'), () => t('privacy.whatCookies')]
		},
		{ title: 'privacy.whoSeesTitle', items: [() => t('privacy.whoSees1'), () => t('privacy.whoSees2'), () => t('privacy.whoSees3')] },
		{ title: 'privacy.outsideTitle', items: [() => t('privacy.outside1'), () => t('privacy.outside2')] },
		{
			title: 'privacy.keepTitle',
			items: [
				() => t('privacy.keepAccount'),
				() => t('privacy.keepInactive', { years: INACTIVE_YEARS }),
				() => t('privacy.keepImported', { days: IMPORTED_NAMES_DAYS }),
				() => t('privacy.keepDeleted')
			]
		},
		{
			title: 'privacy.rightsTitle',
			items: [() => t('privacy.rightsSee'), () => t('privacy.rightsExport'), () => t('privacy.rightsDelete'), () => t('privacy.rightsOther')]
		}
	]);
</script>

<svelte:head><title>{t('privacy.title')} · OpenGifts</title></svelte:head>

<div class="mx-auto max-w-2xl py-4">
	<div class="mb-4 flex justify-end"><LanguagePicker /></div>
	<h1 class="flex items-center gap-2 text-3xl font-black"><ShieldCheck class="text-accent" /> {t('privacy.title')}</h1>
	<p class="mt-2 text-muted">{t('privacy.intro')}</p>

	<div class="mt-6 grid gap-4">
		{#each sections as s (s.title)}
			<section class="card p-5">
				<h2 class="mb-2 text-lg font-extrabold">{t(s.title)}</h2>
				<ul class="grid list-disc gap-1.5 pl-5 text-sm leading-relaxed">
					{#each s.items as item, i (i)}<li>{item()}</li>{/each}
				</ul>
			</section>
		{/each}
	</div>
</div>
