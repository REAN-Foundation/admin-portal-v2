<script lang="ts">
	import { getDoughnutColors } from '$lib/themes/theme.selector';
	import EmptyState from '$lib/components/analytics/EmptyState.svelte';
	import type { CustomStatsSummary } from '$lib/types/custom.stats.types';

	//////////////////////////////////////////////////////////////////////////

	let { summary }: { summary: CustomStatsSummary } = $props();

	const palette = getDoughnutColors();

	const nonNegative = (value: number | null | undefined) => Math.max(0, Number(value ?? 0) || 0);
	const fmt = (value: number) => value.toLocaleString('en-IN');
	const pct = (part: number, whole: number) =>
		whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '0.0%';

	let total = $derived(nonNegative(summary.totalUniqueUsers));
	let noInfo = $derived(nonNegative(summary.usersWithoutInfo));
	let shared = $derived(nonNegative(summary.usersWithInfo));
	let interacted = $derived(nonNegative(summary.usersWithInfoAndInteraction));
	let dropOff = $derived(Math.max(0, shared - interacted));

	let steps = $derived([
		{ label: 'Total Users', value: total, note: '100%', color: palette[0] },
		{
			label: 'Shared Details',
			value: shared,
			note: `${pct(shared, total)} of total users`,
			color: palette[1 % palette.length]
		},
		{
			label: 'Interacted (1+ interactions)',
			value: interacted,
			note: `${pct(interacted, shared)} of users who shared details`,
			color: palette[2 % palette.length]
		}
	]);

	let losses = $derived([
		{ label: 'No Info', value: noInfo, note: `${pct(noInfo, total)} of total users` },
		{
			label: 'Dropped Off After Sharing Details',
			value: dropOff,
			note: `${pct(dropOff, shared)} of users who shared details`
		}
	]);
</script>

<div class="rounded-lg border border-[var(--color-outline)] p-4 shadow-lg">
	<h4 class="basic-stat">User Funnel</h4>
	<p class="mb-3 text-sm text-[var(--color-info)] opacity-80">
		How users move from first contact to sharing details and interacting.
	</p>

	{#if total === 0}
		<EmptyState />
	{:else}
		<div class="flex flex-col items-center gap-6 md:flex-row md:justify-center md:gap-10">
			<!-- Legend -->
			<ul class="flex flex-col gap-3 text-sm text-[var(--color-info)]">
				{#each steps as step (step.label)}
					<li class="flex items-start gap-3">
						<span
							class="mt-0.5 inline-block h-3.5 w-3.5 shrink-0 rounded-full border-[3px] border-solid"
							style="border-color: {step.color}"
						></span>
						<span>
							<span class="font-semibold">{step.label}</span>: {fmt(step.value)}
							<span class="block text-xs opacity-80">{step.note}</span>
						</span>
					</li>
				{/each}
				{#each losses as loss (loss.label)}
					<li class="flex items-start gap-3">
						<span
							class="mt-0.5 inline-block h-3.5 w-3.5 shrink-0 rounded-full border-[3px] border-solid border-[var(--color-error)]"
						></span>
						<span>
							<span class="font-semibold text-[var(--color-error)]">{loss.label}</span>: {fmt(
								loss.value
							)}
							<span class="block text-xs opacity-80">{loss.note}</span>
						</span>
					</li>
				{/each}
			</ul>

			<!-- Funnel shape -->
			<svg
				viewBox="0 0 400 260"
				class="w-full max-w-[420px]"
				role="img"
				aria-label="User funnel: {fmt(total)} total users, {fmt(shared)} shared details, {fmt(
					interacted
				)} interacted"
			>
				<!-- Step 1: Total Users (wide bowl) -->
				<path
					d="M 40 0 H 360 Q 380 0 380 20 V 40 L 260 130 H 140 L 20 40 V 20 Q 20 0 40 0 Z"
					fill={steps[0].color}
				/>
				<text
					x="200"
					y="62"
					text-anchor="middle"
					dominant-baseline="middle"
					class="fill-white text-[15px] font-semibold">{fmt(total)}</text
				>

				<!-- Step 2: Shared Details -->
				<rect x="140" y="130" width="120" height="60" fill={steps[1].color} />
				<text
					x="200"
					y="165"
					text-anchor="middle"
					dominant-baseline="middle"
					class="fill-white text-[15px] font-semibold">{fmt(shared)}</text
				>

				<!-- Step 3: Interacted -->
				<path
					d="M 140 190 H 260 V 238 Q 260 250 248 250 H 152 Q 140 250 140 238 Z"
					fill={steps[2].color}
				/>
				<text
					x="200"
					y="225"
					text-anchor="middle"
					dominant-baseline="middle"
					class="fill-white text-[15px] font-semibold">{fmt(interacted)}</text
				>

				<!-- Users lost at each step -->
				<text
					x="272"
					y="150"
					dominant-baseline="middle"
					class="fill-[var(--color-error)] text-[11px] font-semibold">−{fmt(noInfo)} no info</text
				>
				<text
					x="272"
					y="210"
					dominant-baseline="middle"
					class="fill-[var(--color-error)] text-[11px] font-semibold"
					>−{fmt(dropOff)} dropped off</text
				>
			</svg>
		</div>
	{/if}
</div>
