<script lang="ts">
	import { Bell } from '@lucide/svelte';
	import { joinNames, timeAgo } from '#lib/dates.ts';
	import { userPath } from '#lib/username.ts';
	import { useI18n } from '#lib/i18n/context.ts';
	import Avatar from './Avatar.svelte';

	type Update =
		| { kind: 'items'; at: number; names: string[]; username: string; image: string | null; listTitle: string; listSlug: string; count: number }
		| { kind: 'joined'; at: number; name: string; username: string; image: string | null; familyName: string }
		| { kind: 'familyRequest'; at: number; name: string; image: string | null; familyName: string };

	let { data }: { data: { updates: Update[]; unseen: number } } = $props();
	const i18n = useI18n();
	const t = i18n.t;
	const nameOf = (u: Update) => (u.kind === 'items' ? joinNames(u.names, i18n.lang) : u.name);

	let open = $state(false);
	let cleared = $state(false);
	// Remember what was unread when the panel opened so it can stay highlighted.
	let unreadAtOpen = $state(0);
	const unseen = $derived(cleared ? 0 : data.unseen);

	$effect(() => {
		void data;
		cleared = false;
	});

	function toggle() {
		open = !open;
		if (open && data.unseen > 0) {
			unreadAtOpen = data.unseen;
			cleared = true;
			void fetch('/api/updates/seen', { method: 'POST' });
		}
	}
</script>

<svelte:window
	onclick={(e) => {
		if (open && !(e.target as HTMLElement).closest('[data-bell]')) open = false;
	}}
/>

<div class="relative" data-bell>
	<button class="icon-btn relative" onclick={toggle} aria-label={t('nav.newSince')} aria-expanded={open} title={t('nav.newSince')}>
		<Bell size={16} />
		{#if unseen > 0}
			<span class="absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-black text-accent-ink">
				{unseen > 9 ? '9+' : unseen}
			</span>
		{/if}
	</button>
	{#if open}
		<div class="card fixed inset-x-3 top-16 z-40 overflow-hidden sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-80">
			<h3 class="border-b border-line px-4 py-3 text-sm font-extrabold">{t('nav.newSince')}</h3>
			{#if data.updates.length === 0}
				<p class="px-4 py-6 text-center text-sm text-muted">{t('nav.nothingNew')}</p>
			{:else}
				<ul class="max-h-96 overflow-y-auto p-1">
					{#each data.updates as u, i (i)}
						<li>
							<a
								href={u.kind === 'items' ? userPath(u.username, u.listSlug) : u.kind === 'joined' ? userPath(u.username) : '/settings#families'}
								class="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-2"
								onclick={() => (open = false)}
							>
								<Avatar name={nameOf(u)} image={u.image} size={32} />
								<span class="min-w-0 flex-1 text-sm">
									{#if u.kind === 'items'}
										<strong>{nameOf(u)}</strong> {t('nav.addedWishes', { n: u.count })}
										<em class="not-italic text-accent">{u.listTitle}</em>
									{:else if u.kind === 'joined'}
										<strong>{u.name}</strong> {t('nav.joined', { family: u.familyName })}
									{:else}
										<strong>{u.name}</strong> {t('nav.askedToJoin', { family: u.familyName })}
									{/if}
									<span class="block text-xs text-muted">{timeAgo(u.at, i18n.lang)}</span>
								</span>
								{#if i < unreadAtOpen}<span class="mt-2 size-2 shrink-0 rounded-full bg-accent"></span>{/if}
							</a>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</div>
