<script lang="ts">
	import { goto } from '$app/navigation';
	import { untrack } from 'svelte';
	import Icon from '@iconify/svelte';
	import type { PageServerData } from './$types';
	import type { PaginationSettings } from '$lib/types/common.types';
	import TenantFilter from '$lib/components/tenant-filter.svelte';
	import DateRangeSelect from '$lib/components/chatbot-analytics/date-range-select.svelte';
	import NumberCard from '$lib/components/dashboard/number.card.svelte';
	import BarChart from '$lib/components/analytics/BarChart.svelte';
	import HorizontalBarChart from '$lib/components/users-stats/charts/horizontal-bar-chart.svelte';
	import JointBarGraph from '$lib/components/analytics/JointBarGraph.svelte';
	import EmptyState from '$lib/components/analytics/EmptyState.svelte';
	import Pagination from '$lib/components/pagination/pagination.svelte';
	import { hasChartData } from '$lib/utils/chart.utils';
	import { clickOutside } from '$lib/actions/clickOutside';
	import { toWorkflowServiceEndDate } from '$lib/utils/date-range.resolver';
	import FieldValueModal from '$lib/components/workflow-insights/field-value-modal.svelte';
	import { isComplex, summarizeValue } from '$lib/components/workflow-insights/field-value.utils';
	import CustomStatsDashboard from '$lib/components/custom-stats/custom-stats-dashboard.svelte';
	import type { CustomUsersQuery } from '$lib/types/custom.stats.types';

	//////////////////////////////////////////////////////////////////////////////////////////////////////////////////

	let { data }: { data: PageServerData } = $props();

	// Custom stats user table: paging/sorting params. Reset when the tenant or date range changes.
	const CUSTOM_USERS_PARAMS = ['usersPage', 'usersSortBy', 'usersOrder'];

	function handleUsersQuery(query: CustomUsersQuery) {
		const url = new URL(window.location.href);
		url.searchParams.set('usersPage', String(query.page));
		url.searchParams.set('usersSortBy', query.sortBy);
		url.searchParams.set('usersOrder', query.order);
		goto(url.pathname + url.search, { invalidateAll: true, noScroll: true });
	}

	function handleViewChange(view: string) {
		const url = new URL(window.location.href);
		url.searchParams.set('view', view);
		goto(url.pathname + url.search, { invalidateAll: true });
	}

	function handleTenantSelect(tenant: { tenantId: string; tenantCode: string } | null) {
		const url = new URL(window.location.href);
		CUSTOM_USERS_PARAMS.forEach((param) => url.searchParams.delete(param));
		if (tenant) {
			url.searchParams.set('tenantId', tenant.tenantId);
			url.searchParams.set('tenantCode', tenant.tenantCode);
		} else {
			url.searchParams.delete('tenantId');
			url.searchParams.delete('tenantCode');
		}
		goto(url.pathname + url.search, { invalidateAll: true });
	}

	function handleRangeSelect(value: { range: string; startDate: string; endDate: string }) {
		const url = new URL(window.location.href);
		url.searchParams.delete('usersPage');
		url.searchParams.set('range', value.range);
		if (value.range === 'custom') {
			url.searchParams.set('startDate', value.startDate);
			url.searchParams.set('endDate', value.endDate);
		} else {
			url.searchParams.delete('startDate');
			url.searchParams.delete('endDate');
		}
		goto(url.pathname + url.search, { invalidateAll: true });
	}

	function handleSchemaSelect(schemaId: string) {
		const url = new URL(window.location.href);
		url.searchParams.set('schemaId', schemaId);
		goto(url.pathname + url.search, { invalidateAll: true });
	}

	///////////////////////////////////////////////////// Dashboard tab

	let series = $derived(data.series ?? []);
	let topContent = $derived(data.topContent ?? []);

	let totalNewUsers = $derived(
		series.reduce((sum: number, s: any) => sum + (s.newUsers ?? 0), 0)
	);
	let totalMessagesReceived = $derived(
		series.reduce((sum: number, s: any) => sum + (s.messagesReceived ?? 0), 0)
	);
	let totalMessagesSent = $derived(
		series.reduce((sum: number, s: any) => sum + (s.messagesSent ?? 0), 0)
	);
	let totalQuestionsAsked = $derived(
		series.reduce((sum: number, s: any) => sum + (s.questionsAsked ?? 0), 0)
	);

	let dailySeriesLabels = $derived(series.map((s: any) => s.date));
	let dailySeriesMessagesReceived = $derived(series.map((s: any) => s.messagesReceived));

	let topContentLabels = $derived(topContent.map((c: any) => c.content));
	let topContentCounts = $derived(topContent.map((c: any) => c.count));

	///////////////////////////////////////////////////// Workflow Summary tab

	let workflowTabDisabled = $derived(Boolean(data.tenantId) && !data.workflowEnabled);

	let workflows = $derived(data.workflows ?? []);

	let sortField = $state('CompletionRate');
	let sortDirection = $state('descending');

	function toggleSort(field: string) {
		if (sortField === field) {
			sortDirection = sortDirection === 'ascending' ? 'descending' : 'ascending';
		} else {
			sortField = field;
			sortDirection = 'descending';
		}
	}

	let sortedWorkflows = $derived(
		[...workflows].sort((a: any, b: any) => {
			const dir = sortDirection === 'ascending' ? 1 : -1;
			if (a[sortField] < b[sortField]) return -1 * dir;
			if (a[sortField] > b[sortField]) return 1 * dir;
			return 0;
		})
	);

	let trendLabels = $derived.by(() => {
		if (!data.resolvedFrom || !data.resolvedTo) return [];
		const labels: string[] = [];
		const cursor = new Date(`${data.resolvedFrom}T00:00:00.000Z`);
		const end = new Date(`${data.resolvedTo}T00:00:00.000Z`);
		while (cursor <= end) {
			labels.push(cursor.toISOString().split('T')[0]);
			cursor.setUTCDate(cursor.getUTCDate() + 1);
		}
		return labels;
	});
	let trendTriggered = $derived(
		trendLabels.map((date) => data.trendPoints?.find((p: any) => p.Date === date)?.Triggered ?? 0)
	);
	let trendCompleted = $derived(
		trendLabels.map((date) => data.trendPoints?.find((p: any) => p.Date === date)?.Completed ?? 0)
	);

	let insightsItems: any[] = $state([]);
	let insightsFieldDefinitions: string[] = $state([]);
	let insightsAdditionalFields: string[] = $state([]);
	let insightsLoading = $state(false);

	let columnOverrides: Record<string, boolean> = $state({});
	let columnPickerOpen = $state(false);
	let lastInsightsSchemaId = '';

	let insightsColumns = $derived([
		...insightsFieldDefinitions.map((name) => ({ name, isDefault: true })),
		...insightsAdditionalFields
			.filter((name) => !insightsFieldDefinitions.includes(name))
			.map((name) => ({ name, isDefault: false }))
	]);
	let visibleInsightsColumns = $derived(
		insightsColumns.filter((c) => columnOverrides[c.name] ?? c.isDefault).map((c) => c.name)
	);

	function isColumnVisible(column: { name: string; isDefault: boolean }) {
		return columnOverrides[column.name] ?? column.isDefault;
	}
	function toggleColumn(column: { name: string; isDefault: boolean }) {
		columnOverrides = { ...columnOverrides, [column.name]: !isColumnVisible(column) };
	}
	function resetColumns() {
		columnOverrides = {};
	}
	let paginationSettings: PaginationSettings = $state({
		page: 0,
		limit: 10,
		size: 0,
		amounts: [10, 20, 30, 50]
	});

	async function fetchInsights() {
		if (!data.selectedSchemaId || !data.tenantId) {
			insightsItems = [];
			insightsFieldDefinitions = [];
			insightsAdditionalFields = [];
			paginationSettings.size = 0;
			return;
		}
		insightsLoading = true;
		try {
			const { page, limit } = untrack(() => ({
				page: paginationSettings.page,
				limit: paginationSettings.limit
			}));
			const params = new URLSearchParams({
				tenantId: data.tenantId,
				schemaId: data.selectedSchemaId,
				pageIndex: String(page),
				itemsPerPage: String(limit)
			});
			if (data.resolvedFrom) params.set('createdDateFrom', data.resolvedFrom);
			if (data.resolvedTo) params.set('createdDateTo', toWorkflowServiceEndDate(data.resolvedTo));

			const res = await fetch(`/api/server/workflow/insights?${params}`);
			const json = await res.json();
			if (json.Status === 'success') {
				insightsItems = json.Data?.Items ?? [];
				insightsFieldDefinitions = json.Data?.FieldDefinitions ?? [];
				const pageAdditional: string[] = json.Data?.AdditionalFields ?? [];
				const known = untrack(() => insightsAdditionalFields);
				const newKeys = pageAdditional.filter((key) => !known.includes(key));
				if (newKeys.length > 0) {
					insightsAdditionalFields = [...known, ...newKeys];
				}
				paginationSettings.size = json.Data?.TotalCount ?? 0;
			} else {
				insightsItems = [];
				insightsFieldDefinitions = [];
				paginationSettings.size = 0;
			}
		} catch (err) {
			console.error('Failed to fetch workflow insights:', err);
			insightsItems = [];
		} finally {
			insightsLoading = false;
		}
	}

	$effect(() => {
		data.selectedSchemaId;
		data.tenantId;
		data.resolvedFrom;
		data.resolvedTo;
		if (data.selectedSchemaId !== lastInsightsSchemaId) {
			lastInsightsSchemaId = data.selectedSchemaId;
			insightsAdditionalFields = [];
			columnOverrides = {};
			columnPickerOpen = false;
		}
		paginationSettings.page = 0;
		fetchInsights();
	});

	function onItemsPerPageChange() {
		paginationSettings.page = 0;
		fetchInsights();
	}
	function onPageChange() {
		fetchInsights();
	}

	let fieldDetail: { field: string; instanceCode: string; value: unknown } | null = $state(null);

	function openFieldDetail(field: string, instanceCode: string, value: unknown) {
		fieldDetail = { field, instanceCode, value };
	}
</script>

<div class="px-6 pt-4">
	<div class="grid w-full grid-cols-2 gap-2 text-center md:flex md:w-auto md:space-x-4">
		<button
			type="button"
			class="btn {data.view === 'dashboard'
				? 'variant-filled-secondary'
				: 'variant-soft-secondary'} flex items-center justify-center gap-2"
			onclick={() => handleViewChange('dashboard')}
		>
			<Icon icon="material-symbols:dashboard-outline-rounded" class="h-5 w-5" />
			Dashboard
		</button>
		<button
			type="button"
			class="btn {data.view === 'workflow-summary'
				? 'variant-filled-secondary'
				: 'variant-soft-secondary'} flex items-center justify-center gap-2 {workflowTabDisabled
				? 'cursor-not-allowed opacity-50'
				: ''}"
			disabled={workflowTabDisabled}
			title={workflowTabDisabled ? 'Workflows are not enabled for this client' : undefined}
			onclick={() => handleViewChange('workflow-summary')}
		>
			<Icon icon="material-symbols:table-chart-outline-rounded" class="h-5 w-5" />
			Workflow Summary
		</button>
	</div>

	<div class="mt-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
		<div class="w-full md:w-80">
			<TenantFilter
				sessionUser={data.sessionUser}
				tenantParam="tenantCode"
				onSelect={handleTenantSelect}
			/>
		</div>
		{#if data.tenantSelected}
			<DateRangeSelect
				range={data.range}
				startDate={data.startDate}
				endDate={data.endDate}
				onSelect={handleRangeSelect}
			/>
		{/if}
	</div>
</div>

{#if !data.tenantSelected}
	<div class="flex min-h-[40vh] items-center justify-center">
		<EmptyState message="Select a tenant to view {data.view === 'workflow-summary' ? 'workflow' : 'chatbot'} analytics" />
	</div>
{:else if data.view === 'workflow-summary'}
	<dl class="dashboard-cards">
		<NumberCard cardTitle="Total Instances" cardContent={data.totalInstances.toFixed()} />
		<NumberCard cardTitle="Completed" cardContent={data.completedInstances.toFixed()} />
		<NumberCard cardTitle="Running" cardContent={data.runningInstances.toFixed()} />
	</dl>

	<div class="px-4">
		<div class="my-4 overflow-x-auto rounded-lg border border-[var(--color-outline)] shadow-lg">
			<div class="border-b border-[var(--color-outline)] px-4 py-3">
				<p class="basic-stat">Workflows</p>
				<p class="basic-des">Select a row to see its daily trend and instance-level detail.</p>
			</div>
			{#if hasChartData(sortedWorkflows)}
				<table class="w-full text-[var(--color-info)]">
					<thead>
						<tr>
							<th
								class="cursor-pointer border-b border-[var(--color-outline)] px-6 py-2 text-left text-xs md:text-sm"
								onclick={() => toggleSort('SchemaName')}
							>
								Workflow Name {sortField === 'SchemaName' ? (sortDirection === 'ascending' ? '▲' : '▼') : ''}
							</th>
							<th class="border-b border-[var(--color-outline)] px-6 py-2 text-right text-xs md:text-sm">
								Total
							</th>
							<th class="border-b border-[var(--color-outline)] px-6 py-2 text-right text-xs md:text-sm">
								Running
							</th>
							<th class="border-b border-[var(--color-outline)] px-6 py-2 text-right text-xs md:text-sm">
								Completed
							</th>
							<th
								class="cursor-pointer border-b border-[var(--color-outline)] px-6 py-2 text-right text-xs md:text-sm"
								onclick={() => toggleSort('CompletionRate')}
							>
								Completion Rate {sortField === 'CompletionRate' ? (sortDirection === 'ascending' ? '▲' : '▼') : ''}
							</th>
						</tr>
					</thead>
					<tbody>
						{#each sortedWorkflows as workflow (workflow.SchemaId)}
							<tr
								class="cursor-pointer {data.selectedSchemaId === workflow.SchemaId
									? 'bg-[var(--color-accent)]'
									: ''}"
								onclick={() => handleSchemaSelect(workflow.SchemaId)}
							>
								<td class="border-b border-[var(--color-outline)] px-6 py-2 text-xs md:text-sm">
									{workflow.SchemaName}
								</td>
								<td class="border-b border-[var(--color-outline)] px-6 py-2 text-right text-xs md:text-sm">
									{workflow.TotalInstances}
								</td>
								<td class="border-b border-[var(--color-outline)] px-6 py-2 text-right text-xs md:text-sm">
									{workflow.RunningInstances}
								</td>
								<td class="border-b border-[var(--color-outline)] px-6 py-2 text-right text-xs md:text-sm">
									{workflow.CompletedInstances}
								</td>
								<td class="border-b border-[var(--color-outline)] px-6 py-2 text-right text-xs md:text-sm">
									{workflow.CompletionRate.toFixed(1)}%
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{:else}
				<EmptyState />
			{/if}
		</div>

		{#if data.selectedSchemaId}
			<div class="my-4">
				<h4 class="basic-stat mb-3">Daily Trend — {data.selectedSchemaName}</h4>
				{#if hasChartData(trendTriggered) || hasChartData(trendCompleted)}
					<div class="h-96 border border-[var(--color-outline)] p-2 shadow-lg">
						<JointBarGraph
							labels={trendLabels}
							firstDataSource={trendTriggered}
							secondDataSource={trendCompleted}
							firstLabel="Triggered"
							secondLabel="Completed"
							title="Daily Trend"
						/>
					</div>
				{:else}
					<EmptyState />
				{/if}
			</div>

			<!-- Not overflow-x-auto here: that would clip the column picker dropdown. -->
			<div class="relative my-4 rounded-lg border border-[var(--color-outline)] shadow-lg">
				<div
					class="flex items-start justify-between gap-4 border-b border-[var(--color-outline)] px-4 py-3"
				>
					<div>
						<p class="basic-stat">Workflow Insights — {data.selectedSchemaName}</p>
						<p class="basic-des">
							Default columns come from the workflow's declared context fields. Use Columns to show
							or hide them, or to add fields recorded at runtime.
						</p>
					</div>
					{#if insightsColumns.length > 0}
						<div class="relative shrink-0" use:clickOutside={() => (columnPickerOpen = false)}>
							<button
								type="button"
								class="btn btn-sm variant-soft-secondary flex items-center gap-1"
								aria-haspopup="true"
								aria-expanded={columnPickerOpen}
								onclick={() => (columnPickerOpen = !columnPickerOpen)}
							>
								<Icon icon="material-symbols:view-column-outline-rounded" class="h-5 w-5" />
								Columns ({visibleInsightsColumns.length}/{insightsColumns.length})
							</button>
							{#if columnPickerOpen}
								<div
									class="absolute right-0 z-20 mt-2 max-h-96 w-72 overflow-y-auto rounded-lg border border-[var(--color-outline)] bg-[var(--color-primary)] p-3 text-[var(--color-info)] shadow-xl"
								>
									<div class="mb-2 flex items-center justify-between">
										<span class="text-sm font-semibold">Show columns</span>
										<button
											type="button"
											class="text-xs underline"
											onclick={resetColumns}
										>
											Reset to defaults
										</button>
									</div>

									<p class="mb-1 mt-2 text-xs font-semibold uppercase opacity-70">Default fields</p>
									{#each insightsColumns.filter((c) => c.isDefault) as column (column.name)}
										<label class="flex cursor-pointer items-center gap-2 py-1 text-sm">
											<input
												type="checkbox"
												class="checkbox"
												checked={isColumnVisible(column)}
												onchange={() => toggleColumn(column)}
											/>
											<span class="break-all">{column.name}</span>
										</label>
									{:else}
										<p class="py-1 text-xs opacity-70">None declared</p>
									{/each}

									<p class="mb-1 mt-3 text-xs font-semibold uppercase opacity-70">
										Additional fields
									</p>
									{#each insightsColumns.filter((c) => !c.isDefault) as column (column.name)}
										<label class="flex cursor-pointer items-center gap-2 py-1 text-sm">
											<input
												type="checkbox"
												class="checkbox"
												checked={isColumnVisible(column)}
												onchange={() => toggleColumn(column)}
											/>
											<span class="break-all">{column.name}</span>
										</label>
									{:else}
										<p class="py-1 text-xs opacity-70">None found yet</p>
									{/each}
								</div>
							{/if}
						</div>
					{/if}
				</div>
				{#if insightsLoading}
					<div class="p-6 text-center text-sm text-[var(--color-info)]">Loading…</div>
				{:else if hasChartData(insightsItems)}
					<div class="overflow-x-auto">
						<table class="w-full text-[var(--color-info)]">
							<thead>
								<tr>
									<th class="border-b border-[var(--color-outline)] px-6 py-2 text-left text-xs md:text-sm">
										Code
									</th>
									<th class="border-b border-[var(--color-outline)] px-6 py-2 text-left text-xs md:text-sm">
										Status
									</th>
									{#each visibleInsightsColumns as field (field)}
										<th class="border-b border-[var(--color-outline)] px-6 py-2 text-left text-xs md:text-sm">
											{field}
										</th>
									{/each}
								</tr>
							</thead>
							<tbody>
								{#each insightsItems as item (item.SchemaInstanceId)}
									<tr>
										<td class="border-b border-[var(--color-outline)] px-6 py-2 text-xs md:text-sm">
											{item.SchemaInstanceCode}
										</td>
										<td class="border-b border-[var(--color-outline)] px-6 py-2 text-xs md:text-sm">
											{item.Status}
										</td>
										{#each visibleInsightsColumns as field (field)}
											{@const value = item.Fields?.[field]}
											<td
												class="max-w-xs border-b border-[var(--color-outline)] px-6 py-2 text-xs md:text-sm"
											>
												{#if isComplex(value)}
													<button
														type="button"
														class="flex max-w-full items-center gap-1 text-left underline decoration-dotted underline-offset-2 hover:opacity-80"
														title="View details"
														onclick={() => openFieldDetail(field, item.SchemaInstanceCode, value)}
													>
														<span class="truncate">{summarizeValue(value)}</span>
														<Icon icon="material-symbols:open-in-new-rounded" class="h-3.5 w-3.5 shrink-0" />
													</button>
												{:else}
													<span class="break-words">{summarizeValue(value)}</span>
												{/if}
											</td>
										{/each}
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				{:else}
					<EmptyState />
				{/if}
			</div>
			<div class="mt-2">
				<Pagination bind:paginationSettings {onItemsPerPageChange} {onPageChange} />
			</div>
			<FieldValueModal
				isOpen={fieldDetail !== null}
				title={fieldDetail?.field ?? ''}
				subtitle={fieldDetail ? `Instance ${fieldDetail.instanceCode}` : ''}
				value={fieldDetail?.value}
				onClose={() => (fieldDetail = null)}
			/>
		{/if}
	</div>
{:else if data.isCustomTenant}
	<CustomStatsDashboard
		summary={data.customSummary}
		users={data.customUsers}
		usersSortBy={data.usersSortBy}
		usersOrder={data.usersOrder}
		onUsersQuery={handleUsersQuery}
	/>
{:else}
	<dl class="dashboard-cards">
		<NumberCard cardTitle="Number of Unique Users" cardContent={totalNewUsers.toFixed()} />
		<NumberCard
			cardTitle="Lifetime Interactions"
			cardContent={data.lifetimeInteractions.toFixed()}
		/>
		<NumberCard
			cardTitle="Lifetime Unique Users"
			cardContent={data.lifetimeUniqueUsers.toFixed()}
		/>
		<NumberCard
			cardTitle="Total Number of Questions Asked"
			cardContent={totalQuestionsAsked.toFixed()}
		/>
		<NumberCard
			cardTitle="Number of Unique Messages Received"
			cardContent={data.uniqueContentCount.toFixed()}
		/>
		<NumberCard
			cardTitle="Number of Messages Received"
			cardContent={totalMessagesReceived.toFixed()}
		/>
		<NumberCard
			cardTitle="Total Number of Messages Sent"
			cardContent={totalMessagesSent.toFixed()}
		/>
	</dl>

	<div class="patient-history-container px-4">
		<div class="grid-layout gap-8">
			<div class="centered-flex gap-10">
				<div
					class="centered-flex w-full overflow-x-auto border border-[var(--color-outline)] shadow-lg sm:px-4"
				>
					<div class="w-full">
						<div class="centered-flex">
							<h4 class="users-head">Messages Received by Date</h4>
						</div>
						<div class="h-96 p-2">
							<BarChart
								labels={dailySeriesLabels}
								dataSource={dailySeriesMessagesReceived}
								title="Messages Received by Date"
							/>
						</div>
					</div>
				</div>
			</div>
		</div>

		<div class="mt-6">
			<h4 class="basic-stat mb-3">Message Content Received</h4>
			{#if hasChartData(topContentCounts)}
				<div class="h-96 border border-[var(--color-outline)] p-2 shadow-lg">
					<HorizontalBarChart
						labels={topContentLabels}
						dataSource={topContentCounts}
						title="Message Content Received"
					/>
				</div>
			{:else}
				<EmptyState />
			{/if}
		</div>
	</div>
{/if}
