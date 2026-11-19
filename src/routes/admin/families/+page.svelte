<script lang="ts">
	import { House } from '@lucide/svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import { LOCALES } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const i18n = useI18n();
	const t = i18n.t;
	const fmt = (ms: number) => new Date(ms).toLocaleDateString(LOCALES[i18n.lang], { day: 'numeric', month: 'short', year: 'numeric' });
</script>

<svelte:head><title>{t('admin.tabFamilies')} · {t('admin.dashboard')} · OpenGifts</title></svelte:head>

<p class="text-muted">{t('admin.familiesIntro')}</p>

<div class="mt-4 grid gap-4">
	{#each data.families as f (f.id)}
		<section id={f.id} class="card scroll-mt-24 p-5">
			<h2 class="flex flex-wrap items-baseline gap-x-2">
				<span class="flex items-center gap-2 text-lg font-extrabold"><House size={18} class="text-accent" /> {f.name}</span>
				<span class="text-xs text-muted">{t('admin.members', { n: f.members.length })} · {t('admin.createdOn', { date: fmt(f.createdAt) })}</span>
			</h2>
			<ul class="mt-3 grid gap-1 sm:grid-cols-2">
				{#each f.members as m (m.id)}
					<li>
						<a href="/admin/people/{m.id}" class="flex items-center gap-2.5 rounded-xl p-1.5 hover:bg-surface-2">
							<Avatar name={m.name} image={m.image} size={32} />
							<span class="min-w-0">
								<strong class="block truncate text-sm">{m.name}</strong>
								<span class="block truncate text-xs text-muted">
									{[`@${m.username}`, m.role === 'admin' ? t('admin.familyAdmin') : '', m.otherFamilies ? t('admin.alsoIn', { n: m.otherFamilies }) : ''].filter(Boolean).join(' · ')}
								</span>
							</span>
						</a>
					</li>
				{:else}
					<li class="text-sm text-muted">{t('admin.emptyFamily')}</li>
				{/each}
			</ul>
		</section>
	{/each}
</div>
