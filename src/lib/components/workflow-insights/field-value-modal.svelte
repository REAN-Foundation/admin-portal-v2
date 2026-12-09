<script lang="ts">
	import Icon from '@iconify/svelte';
	import FieldValueView from './field-value-view.svelte';
	import { toCopyText } from './field-value.utils';

	let {
		isOpen = false,
		title = '',
		subtitle = '',
		value = null,
		onClose = () => {}
	}: {
		isOpen?: boolean;
		title?: string;
		subtitle?: string;
		value?: unknown;
		onClose?: () => void;
	} = $props();

	// One style for all header actions: same height, border, radius and font, centred content.
	// Widths are fixed per button so toggling a label (Raw JSON/Readable view, Copy/Copied)
	// never resizes it.
	const actionButton =
		'inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--color-outline)] text-sm font-medium whitespace-nowrap transition-colors hover:bg-[var(--color-primary)]';

	let showRaw = $state(false);
	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | undefined;

	let rawText = $derived(toCopyText(value));

	$effect(() => {
		if (isOpen) {
			showRaw = false;
			copied = false;
		}
	});

	async function copyValue() {
		try {
			await navigator.clipboard.writeText(rawText);
		} catch {
			// Clipboard API needs a secure context; fall back for plain-http hosts.
			const area = document.createElement('textarea');
			area.value = rawText;
			document.body.appendChild(area);
			area.select();
			document.execCommand('copy');
			area.remove();
		}
		copied = true;
		clearTimeout(copyTimer);
		copyTimer = setTimeout(() => (copied = false), 1500);
	}

	function onKeydown(event: KeyboardEvent) {
		if (isOpen && event.key === 'Escape') onClose();
	}
</script>

<svelte:window onkeydown={onKeydown} />

{#if isOpen}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
		onclick={(e) => e.target === e.currentTarget && onClose()}
	>
		<div
			class="relative flex max-h-[85vh] w-[90%] max-w-3xl flex-col rounded-xl border border-[var(--color-outline)] bg-[var(--color-secondary)] text-[var(--color-info)] shadow-lg"
			role="dialog"
			aria-modal="true"
			aria-label={title}
		>
			<div class="flex items-start justify-between gap-4 border-b border-[var(--color-outline)] px-5 py-3">
				<div class="min-w-0">
					<h2 class="break-words text-lg font-semibold">{title}</h2>
					{#if subtitle}
						<p class="text-xs opacity-70">{subtitle}</p>
					{/if}
				</div>
				<div class="flex shrink-0 items-center gap-2">
					<button type="button" class="{actionButton} w-36" onclick={() => (showRaw = !showRaw)}>
						<Icon
							icon={showRaw ? 'material-symbols:list-alt-outline-rounded' : 'material-symbols:data-object-rounded'}
							class="h-4 w-4 shrink-0"
						/>
						{showRaw ? 'Readable view' : 'Raw JSON'}
					</button>
					<button type="button" class="{actionButton} w-24" onclick={copyValue}>
						<Icon
							icon={copied ? 'material-symbols:check-rounded' : 'material-symbols:content-copy-outline-rounded'}
							class="h-4 w-4 shrink-0"
						/>
						{copied ? 'Copied' : 'Copy'}
					</button>
					<button type="button" class="{actionButton} w-9" aria-label="Close" title="Close" onclick={onClose}>
						<Icon icon="material-symbols:close-rounded" class="h-5 w-5 shrink-0" />
					</button>
				</div>
			</div>
			<div class="overflow-y-auto px-5 py-4 select-text">
				{#if showRaw}
					<pre class="whitespace-pre-wrap break-words text-xs">{rawText}</pre>
				{:else}
					<FieldValueView {value} />
				{/if}
			</div>
		</div>
	</div>
{/if}
