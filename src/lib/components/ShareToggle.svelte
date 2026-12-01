<script lang="ts">
	import { page } from '$app/state';
	import { Check, Copy, Link as LinkIcon, LoaderCircle, RefreshCw, Users } from '@lucide/svelte';
	import { useI18n } from '#lib/i18n/context.ts';

	/**
	 * "Only my family" or "My family, and people I send a link to" for one list. Changes save
	 * straight away (the link must exist to be copied); the server keeps the code.
	 */
	let {
		listId,
		title = null,
		code = $bindable<string | null>(null)
	}: { listId: string; title?: string | null; code?: string | null } = $props();

	const { t } = useI18n();
	let busy = $state(false);
	let failed = $state(false);
	let copied = $state(false);
	let confirmRenew = $state(false);
	let input: HTMLInputElement | undefined = $state();
	const url = $derived(code ? `${page.url.origin}/s/${code}` : '');
	const name = $derived(`share-${listId}`);

	async function send(action: 'on' | 'off' | 'renew') {
		busy = true;
		failed = false;
		try {
			const res = await fetch(`/api/lists/${listId}/share`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ action })
			});
			if (!res.ok) throw new Error(String(res.status));
			code = ((await res.json()) as { code: string | null }).code;
		} catch {
			failed = true;
		} finally {
			busy = false;
			confirmRenew = false;
		}
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(url);
			copied = true;
			setTimeout(() => (copied = false), 1800);
		} catch {
			input?.select();
		}
	}
</script>

<fieldset class="grid gap-2" disabled={busy}>
	{#if title}<legend class="mb-1 font-extrabold">{title}</legend>{/if}
	<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm has-checked:border-accent has-checked:bg-accent/5">
		<input type="radio" {name} checked={!code} onchange={() => send('off')} class="mt-1 accent-[var(--accent)]" />
		<span>
			<strong class="flex items-start gap-1.5"><Users size={14} class="mt-1 shrink-0" /> {t('share.onlyFamily')}</strong>
			<span class="block text-xs text-muted">{t('share.onlyFamilyHint')}</span>
		</span>
	</label>
	<label class="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 text-sm has-checked:border-accent has-checked:bg-accent/5">
		<input type="radio" {name} checked={!!code} onchange={() => send('on')} class="mt-1 accent-[var(--accent)]" />
		<span>
			<strong class="flex items-start gap-1.5"><LinkIcon size={14} class="mt-1 shrink-0" /> {t('share.withLink')}</strong>
			<span class="block text-xs text-muted">{t('share.withLinkHint')}</span>
		</span>
	</label>
	{#if busy}<LoaderCircle size={16} class="animate-spin justify-self-center text-muted" />{/if}
	{#if failed}<p class="text-sm text-danger" role="alert">{t('share.failed')}</p>{/if}
	{#if code}
		<div class="grid gap-2 rounded-xl border border-line bg-surface-2/50 p-3">
			<span class="label mb-0">{t('share.linkLabel')}</span>
			<input bind:this={input} class="input py-1.5 font-mono text-xs" readonly value={url} aria-label={t('share.linkLabel')} onfocus={(e) => e.currentTarget.select()} />
			<div class="flex flex-wrap items-center gap-2">
				<button type="button" class="btn-ghost px-3 py-1.5 text-xs" onclick={copy}>
					{#if copied}<Check size={14} /> {t('share.copied')}{:else}<Copy size={14} /> {t('share.copy')}{/if}
				</button>
				{#if !confirmRenew}
					<button type="button" class="btn-quiet ml-auto px-2 py-1.5 text-xs" onclick={() => (confirmRenew = true)}><RefreshCw size={13} /> {t('share.renew')}</button>
				{/if}
			</div>
			{#if confirmRenew}
				<div class="grid gap-2 rounded-lg border border-danger/30 bg-danger/5 p-2.5 text-xs">
					<p>{t('share.renewConfirm')}</p>
					<div class="flex gap-2">
						<button type="button" class="btn-danger px-2.5 py-1 text-xs" onclick={() => send('renew')}>{t('share.renewYes')}</button>
						<button type="button" class="btn-quiet px-2.5 py-1 text-xs" onclick={() => (confirmRenew = false)}>{t('share.cancel')}</button>
					</div>
				</div>
			{/if}
		</div>
	{/if}
</fieldset>
