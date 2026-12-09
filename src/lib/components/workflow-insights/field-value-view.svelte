<script lang="ts">
	import FieldValueView from './field-value-view.svelte';
	import {
		formatPrimitive,
		humanizeKey,
		isEmpty,
		isLatLong,
		isPlainObject,
		isPrimitive,
		tableColumnsFor
	} from './field-value.utils';

	const MAX_DEPTH = 6;

	let { value, depth = 0 }: { value: unknown; depth?: number } = $props();

	let tableColumns = $derived(Array.isArray(value) ? tableColumnsFor(value) : null);

	function cellText(v: unknown): string {
		return isLatLong(v) ? `${v.Latitude}, ${v.Longitude}` : formatPrimitive(v);
	}
</script>

{#if isEmpty(value)}
	<span class="opacity-60">—</span>
{:else if isLatLong(value)}
	<span>{value.Latitude}, {value.Longitude}</span>
{:else if isPrimitive(value)}
	<span class="whitespace-pre-wrap break-words" title={String(value)}>{formatPrimitive(value)}</span>
{:else if depth >= MAX_DEPTH}
	<pre class="whitespace-pre-wrap break-words text-xs">{JSON.stringify(value, null, 2)}</pre>
{:else if Array.isArray(value)}
	{#if value.every(isPrimitive)}
		<ul class="list-disc space-y-0.5 pl-5">
			{#each value as entry, i (i)}
				<li class="break-words">{formatPrimitive(entry)}</li>
			{/each}
		</ul>
	{:else if tableColumns}
		<div class="overflow-x-auto rounded border border-[var(--color-outline)]">
			<table class="w-full text-xs md:text-sm">
				<thead>
					<tr>
						<th class="border-b border-[var(--color-outline)] px-3 py-1.5 text-left">#</th>
						{#each tableColumns as column (column)}
							<th class="border-b border-[var(--color-outline)] px-3 py-1.5 text-left" title={column}>
								{humanizeKey(column)}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each value as row, i (i)}
						<tr>
							<td class="border-b border-[var(--color-outline)] px-3 py-1.5 opacity-60">{i + 1}</td>
							{#each tableColumns as column (column)}
								<td class="border-b border-[var(--color-outline)] px-3 py-1.5 break-words">
									{cellText((row as Record<string, unknown>)[column])}
								</td>
							{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else}
		<div class="space-y-2">
			{#each value as entry, i (i)}
				<div class="rounded border border-[var(--color-outline)] p-2">
					<p class="mb-1 text-xs font-semibold opacity-70">Item {i + 1}</p>
					<FieldValueView value={entry} depth={depth + 1} />
				</div>
			{/each}
		</div>
	{/if}
{:else if isPlainObject(value)}
	<dl class="grid grid-cols-[minmax(7rem,max-content)_1fr] gap-x-4 gap-y-1.5">
		{#each Object.entries(value) as [key, entry] (key)}
			<dt class="text-sm font-medium opacity-70" title={key}>{humanizeKey(key)}</dt>
			<dd class="min-w-0 text-sm">
				<FieldValueView value={entry} depth={depth + 1} />
			</dd>
		{/each}
	</dl>
{/if}
