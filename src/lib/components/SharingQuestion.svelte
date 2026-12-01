<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Modal from './Modal.svelte';
	import ShareToggle from './ShareToggle.svelte';
	import { useI18n } from '#lib/i18n/context.ts';

	/**
	 * Asked once of accounts made before share links: who can see each list. Changes save as
	 * they're made; closing the dialog any way counts as an answer, so it never comes back.
	 */
	let { lists }: { lists: { id: string; title: string; shareCode: string | null }[] } = $props();
	const { t } = useI18n();
	let open = $state(true);
	let answered = false;

	async function answer() {
		if (answered) return;
		answered = true;
		open = false;
		try {
			await fetch('/api/sharing/chosen', { method: 'POST' });
		} catch {
			/* asked again next time */
		}
		invalidateAll();
	}

	$effect(() => {
		if (!open) answer();
	});
</script>

<Modal bind:open title={t('share.updateTitle')}>
	<div class="grid gap-5">
		<p class="text-sm text-muted">{t('share.updateText')}</p>
		{#each lists as l (l.id)}
			<ShareToggle listId={l.id} title={l.title} code={l.shareCode} />
		{/each}
		<button class="btn-primary justify-self-start" onclick={answer}>{t('share.save')}</button>
	</div>
</Modal>
