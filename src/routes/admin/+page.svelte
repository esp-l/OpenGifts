<script lang="ts">
	import { enhance } from '$app/forms';
	import { Check, Settings2, ShieldCheck, Shield, Trash2, Clock } from '@lucide/svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import LanguagePicker from '#lib/components/LanguagePicker.svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = useI18n();
	const t = i18n.t;
	const fmt = (ms: number) => new Date(ms).toLocaleDateString(i18n.lang === 'nb' ? 'nb-NO' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
</script>

<svelte:head><title>{t('admin.title')} · OpenGifts</title></svelte:head>

<div class="mx-auto max-w-2xl py-4">
	<div class="mb-4 flex justify-end"><LanguagePicker /></div>
	<h1 class="flex items-center gap-2 text-3xl font-black"><Settings2 class="text-accent" /> {t('admin.title')}</h1>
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
		<div class="flex items-center gap-3">
			<button class="btn-primary">{data.setup ? t('admin.saveContinue') : t('admin.save')}</button>
			{#if form?.saved}<span class="flex items-center gap-1 text-sm text-mint"><Check size={16} /> {t('admin.saved')}</span>{/if}
			<a href="/welcome" class="ml-auto text-sm text-muted hover:text-ink">{t('admin.preview')} →</a>
		</div>
	</form>

	{#if !data.setup}
		<section class="card mt-6 p-6">
			<h2 class="flex items-center gap-2 text-lg font-bold"><ShieldCheck size={20} class="text-accent" /> {t('admin.admins')}</h2>
			<p class="mt-1 text-sm text-muted">{t('admin.adminsIntro')}</p>
			{#if form?.adminError}<p class="mt-2 text-sm text-danger">{form.adminError}</p>{/if}
			<ul class="mt-4 divide-y divide-line">
				{#each data.users as u (u.id)}
					<li class="flex items-center gap-3 py-2.5">
						<Avatar name={u.name} image={u.image} size={32} />
						<span class="min-w-0 flex-1">
							<strong class="block truncate">{u.name}</strong>
							<span class="block truncate text-xs text-muted">@{u.username}{#if u.isAdmin} · {t('admin.isAdmin')}{/if} · {t('admin.lastActive', { date: fmt(u.lastActiveAt) })}</span>
							{#if u.deletionSoon}
								<span class="flex items-center gap-1 text-xs font-semibold text-gold"><Clock size={12} /> {t('admin.deletionSoon', { date: fmt(u.deletesOn) })}</span>
							{/if}
						</span>
						{#if u.id === data.me}
							<span class="text-xs text-muted">{t('admin.you')}</span>
						{:else}
							<form
								method="post"
								action="?/setAdmin"
								use:enhance={({ cancel }) => {
									if (!confirm(u.isAdmin ? t('admin.confirmRemove', { name: u.name }) : t('admin.confirmMake', { name: u.name }))) cancel();
									return async ({ update }) => update({ reset: false });
								}}
							>
								<input type="hidden" name="userId" value={u.id} />
								<input type="hidden" name="admin" value={String(!u.isAdmin)} />
								<button class="btn-ghost px-3 py-1.5 text-xs whitespace-nowrap">
									{#if u.isAdmin}<Shield size={14} /> {t('admin.removeAdmin')}{:else}<ShieldCheck size={14} /> {t('admin.makeAdmin')}{/if}
								</button>
							</form>
							<form
								method="post"
								action="?/deleteUser"
								use:enhance={({ cancel }) => {
									if (!confirm(t('admin.confirmDelete', { name: u.name }))) cancel();
									return async ({ update }) => update({ reset: false });
								}}
							>
								<input type="hidden" name="userId" value={u.id} />
								<button class="btn-quiet px-2 py-1.5 text-xs text-danger" title={t('admin.deleteUser')} aria-label={t('admin.deleteUser')}><Trash2 size={14} /></button>
							</form>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>
