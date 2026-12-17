<script lang="ts">
	import { enhance } from '$app/forms';
	import { CalendarHeart, Check, UserPlus } from '@lucide/svelte';
	import Avatar from '#lib/components/Avatar.svelte';
	import Modal from '#lib/components/Modal.svelte';
	import { formatBirthday } from '#lib/dates.ts';
	import { countdownText, formatDayMonth, occasionLabel } from '#lib/occasions.ts';
	import { useI18n } from '#lib/i18n/context.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i18n = useI18n();
	const t = i18n.t;

	/** The family the "Add people" dialog is open for. */
	let addTo = $state<string | null>(null);
	let addOpen = $state(false);
	const adding = $derived(data.families.find((f) => f.id === addTo));
	let selected = $state<string[]>([]);
	function openAdd(id: string) {
		addTo = id;
		selected = [];
		addOpen = true;
	}
</script>

<svelte:head><title>{t('pages.familyTitle')} · OpenGifts</title></svelte:head>

<h1 class="mb-6 text-3xl font-black">{t('pages.familyTitle')}</h1>

{#if data.occasions.length}
	<section class="mb-10">
		<h2 class="mb-3 flex items-center gap-2 text-lg font-extrabold"><CalendarHeart size={18} class="text-gold" /> {t('occasion.comingUp')}</h2>
		<ol class="flex gap-3 overflow-x-auto pb-2">
			{#each data.occasions as g (g.date)}
				<li class="card flex w-60 shrink-0 flex-col gap-2 p-4">
					<p class="flex items-baseline justify-between gap-2">
						<span class="text-sm font-semibold first-letter:uppercase">{formatDayMonth(g.date, i18n.lang)}</span>
						<span class="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-bold text-accent">{countdownText(g.days, i18n.lang)}</span>
					</p>
					{#each g.items as o, i (i)}
						<svelte:element this={o.href ? 'a' : 'div'} href={o.href} class="flex items-center gap-2 font-bold {o.href ? 'hover:text-accent' : ''}">
							{#if o.person && o.kind === 'birthday'}<Avatar name={o.person.name} image={o.person.image} size={28} />{:else}<span class="grid size-7 place-items-center text-lg">{o.emoji}</span>{/if}
							<span class="min-w-0">{occasionLabel(o, i18n.lang)}</span>
						</svelte:element>
					{/each}
				</li>
			{/each}
		</ol>
	</section>
{/if}

{#each data.families as f (f.id)}
	<section class="mb-10">
		<div class="mb-4 flex flex-wrap items-center justify-between gap-2">
			<h2 class="text-xl font-extrabold">{f.name} <span class="text-sm font-semibold text-muted">· {f.members.length}</span></h2>
			<button type="button" class="btn-ghost px-3 py-1.5 text-sm" onclick={() => openAdd(f.id)}><UserPlus size={16} /> {t('pages.addPeople')}</button>
		</div>
		{#if form?.familyId === f.id && form.asked}
			<p class="mb-4 flex items-center gap-1.5 text-sm font-semibold text-mint" role="status"><Check size={14} /> {t('pages.askedN', { n: form.asked })}</p>
		{/if}
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each f.members as m (m.id)}
				<a href="/u/{m.username}" class="card group flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:bg-surface-2">
					<Avatar name={m.name} image={m.image} size={56} />
					<div class="min-w-0 flex-1">
						<strong class="block truncate text-lg font-extrabold">
							{m.name}{#if m.id === data.me?.id}<span class="ml-1 text-xs font-semibold text-muted">{t('pages.you')}</span>{/if}
						</strong>
						<span class="text-sm text-muted">{t('pages.wishCount', { n: m.itemCount })}</span>
						{#if m.birthday}<span class="block text-xs text-muted">🎂 {formatBirthday(m.birthday, i18n.lang)}</span>{/if}
					</div>
				</a>
			{/each}
		</div>
	</section>
{:else}
	<p class="text-muted">{t('pages.noFamily')}</p>
{/each}

<Modal bind:open={addOpen} title={adding ? t('pages.addPeopleTo', { family: adding.name }) : t('pages.addPeople')}>
	{#if adding}
		<div class="grid gap-6">
			{#if adding.suggestable.length}
				<form
					method="post"
					action="?/suggestMembers"
					class="grid gap-3"
					use:enhance={() =>
						async ({ update }) => {
							await update();
							addOpen = false;
						}}
				>
					<input type="hidden" name="familyId" value={adding.id} />
					<div>
						<h3 class="font-extrabold">{t('pages.knownTitle')}</h3>
						<p class="text-sm text-muted">{t('pages.knownText', { family: adding.name })}</p>
					</div>
					<div class="flex flex-wrap gap-2">
						{#each adding.suggestable as s (s.id)}
							<label
								class="flex items-center gap-2 rounded-full border border-line py-1 pr-3 pl-1 text-sm has-checked:border-accent has-checked:bg-accent/10 {s.pending ? 'opacity-60' : 'cursor-pointer'}"
							>
								<input type="checkbox" name="userId" value={s.id} class="sr-only" disabled={s.pending} bind:group={selected} />
								<Avatar name={s.name} image={s.image} size={24} />
								{s.name}{#if s.pending}<span class="text-xs text-muted">· {t('settings.asked')}</span>{/if}
							</label>
						{/each}
					</div>
					<button class="btn-primary justify-self-start" disabled={!selected.length}><UserPlus size={16} /> {t('settings.askToJoin')}</button>
				</form>
			{/if}
			<div class="grid gap-2 {adding.suggestable.length ? 'border-t border-line pt-5' : ''}">
				<h3 class="font-extrabold">{adding.suggestable.length ? t('pages.someoneElse') : t('pages.inviteTitle')}</h3>
				<p class="text-sm text-muted">{t('pages.inviteText')}</p>
				<a href="/invite?family={adding.id}" class="btn-ghost justify-self-start">{t('pages.toInvite')}</a>
			</div>
		</div>
	{/if}
</Modal>

{#if data.shared.length}
	<section class="mb-10">
		<h2 class="text-xl font-extrabold">{t('share.sharedWithYou')}</h2>
		<p class="mb-4 text-sm text-muted">{t('share.sharedWithYouText')}</p>
		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			{#each data.shared as l (l.id)}
				<a href={l.href} class="card flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:bg-surface-2">
					<Avatar name={l.ownerName} image={l.ownerImage} size={48} />
					<span class="min-w-0">
						<strong class="block truncate font-extrabold">{l.title}</strong>
						<span class="text-sm text-muted">{l.ownerName}</span>
					</span>
				</a>
			{/each}
		</div>
	</section>
{/if}
