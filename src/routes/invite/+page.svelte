<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { Copy, Check, Home, Link as LinkIcon, LoaderCircle, UserCheck, UserPlus, Users } from '@lucide/svelte';
	import { useI18n } from '#lib/i18n/context.ts';
	import { LOCALES } from '#lib/i18n/index.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = useI18n();
	const t = i18n.t;

	type Invite = (typeof data.personal)[number];
	type Section = 'personal' | 'link';

	// The "Which family?" choice for each form: a family id, or 'new'.
	const firstFamily = () => data.families[0]?.id ?? 'new';
	let personalFamily = $state(firstFamily());
	let linkFamily = $state(firstFamily());
	let forName = $state('');
	let busy = $state<Section | null>(null);
	let copiedCode = $state<string | null>(null);

	const familyName = (id: string) => data.families.find((f) => f.id === id)?.name ?? t('invite.theFamily');
	const summary = (choice: string, who: string) =>
		choice === 'new' ? t('invite.summaryNew', { who }) : t('invite.summaryJoin', { who, family: familyName(choice) });
	const memberList = (names: string[]) => t('invite.members', { names: names.slice(0, 4).join(', '), more: Math.max(0, names.length - 4) });

	const inviteUrl = (code: string) => `${page.url.origin}/register?invite=${code}`;
	async function copy(code: string, input?: HTMLInputElement) {
		try {
			await navigator.clipboard.writeText(inviteUrl(code));
			copiedCode = code;
			setTimeout(() => (copiedCode = null), 1800);
		} catch {
			input?.select();
		}
	}
	const result = (section: Section) => (form && 'section' in form && form.section === section ? form : null);
	const created = (section: Section) => {
		const r = result(section);
		return r && 'created' in r ? r.created : null;
	};
	const fmtDate = (ms: number) => new Date(ms).toLocaleDateString(LOCALES[i18n.lang], { day: 'numeric', month: 'short' });

	function submit(section: Section) {
		busy = section;
		return async ({ update, result }: { update: (o?: { reset?: boolean }) => Promise<void>; result: { type: string } }) => {
			await update({ reset: result.type === 'success' });
			if (result.type === 'success' && section === 'personal') forName = '';
			busy = null;
		};
	}
</script>

<svelte:head><title>{t('invite.title')} · OpenGifts</title></svelte:head>

<h1 class="mb-2 text-3xl font-black">{t('invite.title')}</h1>
<p class="mb-8 max-w-2xl text-muted">{t('invite.intro')}</p>

{#snippet familyPicker(name: string, value: string, set: (v: string) => void)}
	<fieldset class="grid gap-2">
		<legend class="label">{t('invite.whichFamily')}</legend>
		{#each data.families as f (f.id)}
			<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm has-checked:border-accent has-checked:bg-accent/5">
				<input type="radio" {name} value={f.id} checked={value === f.id} onchange={() => set(f.id)} class="mt-1 accent-[var(--accent)]" />
				<span class="min-w-0">
					<strong class="flex items-center gap-1.5"><Users size={14} class="shrink-0" /> {f.name}</strong>
					<span class="block truncate text-xs text-muted">{memberList(f.memberNames)}</span>
				</span>
			</label>
		{/each}
		<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm has-checked:border-accent has-checked:bg-accent/5">
			<input type="radio" {name} value="new" checked={value === 'new'} onchange={() => set('new')} class="mt-1 accent-[var(--accent)]" />
			<span>
				<strong class="flex items-center gap-1.5"><Home size={14} class="shrink-0" /> {t('invite.newFamily')}</strong>
				<span class="block text-xs text-muted">{t('invite.newFamilyHint')}</span>
			</span>
		</label>
	</fieldset>
{/snippet}

{#snippet expiry(selected: string)}
	<label>
		<span class="label">{t('invite.expires')}</span>
		<select class="input" name="expires" value={selected}>
			<option value="7">{t('invite.inWeek')}</option>
			<option value="30">{t('invite.inMonth')}</option>
			<option value="0">{t('invite.never')}</option>
		</select>
	</label>
{/snippet}

{#snippet ready(code: string)}
	{@const id = `ready-${code}`}
	<div class="mt-5 grid gap-2 rounded-xl border border-mint/40 bg-mint/5 p-3" role="status">
		<p class="text-sm font-semibold text-mint">{t('invite.ready')}</p>
		<input {id} class="input py-1.5 font-mono text-xs" readonly value={inviteUrl(code)} aria-label={t('invite.link')} onfocus={(e) => e.currentTarget.select()} />
		<button type="button" class="btn-primary justify-self-start px-3 py-1.5 text-xs" onclick={() => copy(code, document.getElementById(id) as HTMLInputElement)}>
			{#if copiedCode === code}<Check size={14} /> {t('invite.copied')}{:else}<Copy size={14} /> {t('invite.copyLink')}{/if}
		</button>
	</div>
{/snippet}

{#snippet inviteList(title: string, invites: Invite[], personal: boolean)}
	{#if invites.length}
		<div class="mt-6 border-t border-line pt-5">
			<h3 class="mb-3 text-sm font-extrabold">{title}</h3>
			<ul class="grid gap-2">
				{#each invites as inv (inv.code)}
					<li class="grid gap-2 rounded-xl border p-3 text-sm {inv.active ? 'border-line' : 'border-line/50 opacity-50'} {created(personal ? 'personal' : 'link') === inv.code ? 'border-accent! bg-accent/5' : ''}">
						<div class="min-w-0">
							{#if inv.forName}<strong class="block">{t('invite.forName', { name: inv.forName })}</strong>{/if}
							<span class="flex items-center gap-1.5 {inv.forName ? 'text-muted' : 'font-bold'}">
								{#if inv.kind === 'join'}<Users size={14} class="shrink-0" /> {t('invite.joins', { family: inv.familyName ?? t('invite.theFamily') })}{:else}<Home
										size={14}
										class="shrink-0"
									/> {t('invite.startsOwn')}{/if}
							</span>
							{#if inv.wishlistrUser}<span class="block text-xs text-accent">{t('invite.withList', { username: inv.wishlistrUser })}</span>{/if}
							<span class="text-xs text-muted">
								{t('invite.used', { n: inv.uses, max: inv.maxUses })}{#if inv.expiresAt}{t('invite.expiresOn', { date: fmtDate(inv.expiresAt) })}{/if}{#if !inv.active}{t(
										'invite.inactive'
									)}{/if}
							</span>
						</div>
						{#if inv.active}
							{@const id = `invite-${inv.code}`}
							{#if inv.forName}<p class="text-xs font-semibold">{t('invite.sendOnlyTo', { name: inv.forName })}</p>{/if}
							<input {id} class="input py-1.5 font-mono text-xs" readonly value={inviteUrl(inv.code)} aria-label={t('invite.link')} onfocus={(e) => e.currentTarget.select()} />
							<div class="flex flex-wrap items-center gap-2">
								<button type="button" class="btn-ghost px-3 py-1.5 text-xs" onclick={() => copy(inv.code, document.getElementById(id) as HTMLInputElement)}>
									{#if copiedCode === inv.code}<Check size={14} /> {t('invite.copied')}{:else}<Copy size={14} /> {t('invite.copyLink')}{/if}
								</button>
								<form method="post" action="?/revoke" use:enhance class="ml-auto">
									<input type="hidden" name="code" value={inv.code} />
									<button class="btn-quiet px-2 py-1.5 text-xs">{t('invite.revoke')}</button>
								</form>
							</div>
						{/if}
					</li>
				{/each}
			</ul>
		</div>
	{/if}
{/snippet}

<div class="grid items-start gap-8 lg:grid-cols-2">
	<!-- One person: their name, optionally their Wishlistr list; works once. -->
	<section class="card p-6" id="personal">
		<h2 class="mb-1 flex items-center gap-2 text-lg font-extrabold"><UserCheck size={18} class="text-accent" /> {t('invite.personalTitle')}</h2>
		<p class="mb-5 text-sm text-muted">{t('invite.personalText')}</p>
		<form method="post" action="?/personal" class="grid gap-4" use:enhance={() => submit('personal')}>
			<label>
				<span class="label">{t('invite.name')}</span>
				<input class="input" name="forName" maxlength="60" required bind:value={forName} placeholder={t('invite.namePlaceholder')} />
			</label>
			{@render familyPicker('family', personalFamily, (v) => (personalFamily = v))}
			<label>
				<span class="label">{t('invite.wishlistr')} <span class="font-normal normal-case">{t('invite.optional')}</span></span>
				<input class="input" name="wishlistr" maxlength="300" placeholder="wishlistr.com/…" />
				<span class="mt-1 block text-xs text-muted">{t('invite.wishlistrHint')}</span>
			</label>
			<div class="grid gap-4 sm:grid-cols-2">{@render expiry('30')}</div>
			<p class="rounded-xl border border-accent/25 bg-accent/5 p-3 text-sm font-semibold">
				{summary(personalFamily, forName.trim() || t('invite.thisPerson'))}
			</p>
			{#if result('personal')?.message}<p class="text-sm text-danger">{result('personal')?.message}</p>{/if}
			<button class="btn-primary justify-self-start" disabled={busy === 'personal'}>
				{#if busy === 'personal'}<LoaderCircle size={16} class="animate-spin" />{:else}<UserPlus size={16} />{/if}
				{forName.trim() ? t('invite.makePersonalFor', { name: forName.trim().split(/\s+/)[0] }) : t('invite.makePersonal')}
			</button>
		</form>
		{#if created('personal')}
			{@render ready(created('personal')!)}
		{/if}
		{@render inviteList(t('invite.yourPersonal'), data.personal, true)}
	</section>

	<!-- Several people: one shareable link. -->
	<section class="card p-6" id="link">
		<h2 class="mb-1 flex items-center gap-2 text-lg font-extrabold"><LinkIcon size={18} class="text-accent" /> {t('invite.linkTitle')}</h2>
		<p class="mb-5 text-sm text-muted">{t('invite.linkText')}</p>
		<form method="post" action="?/link" class="grid gap-4" use:enhance={() => submit('link')}>
			{@render familyPicker('family', linkFamily, (v) => (linkFamily = v))}
			<div class="grid gap-4 sm:grid-cols-2">
				<label>
					<span class="label">{t('invite.uses')}</span>
					<select class="input" name="maxUses" value="5">
						<option value="1">{t('invite.once')}</option>
						<option value="5">{t('invite.times', { n: 5 })}</option>
						<option value="20">{t('invite.times', { n: 20 })}</option>
						<option value="50">{t('invite.times', { n: 50 })}</option>
					</select>
				</label>
				{@render expiry('7')}
			</div>
			<p class="rounded-xl border border-accent/25 bg-accent/5 p-3 text-sm font-semibold">{summary(linkFamily, t('invite.everyone'))}</p>
			{#if result('link')?.message}<p class="text-sm text-danger">{result('link')?.message}</p>{/if}
			<button class="btn-primary justify-self-start" disabled={busy === 'link'}>
				{#if busy === 'link'}<LoaderCircle size={16} class="animate-spin" />{:else}<LinkIcon size={16} />{/if}
				{t('invite.makeLink')}
			</button>
		</form>
		{#if created('link')}
			{@render ready(created('link')!)}
		{/if}
		{@render inviteList(t('invite.yourLinks'), data.links, false)}
	</section>
</div>

{#if data.joined.length}
	<p class="mt-6 text-sm text-muted">{t('invite.joinedVia', { names: data.joined.map((j) => j.name).join(', ') })}</p>
{/if}
