import type { PageServerLoad } from './$types';
import { error, redirect, type RequestEvent } from '@sveltejs/kit';
import {
	getDailySeries,
	getContentFrequency,
	getLifetimeStats
} from '../../../api/services/bot-wrapper/chat.stats';
import {
	getCustomStatsSummary,
	getCustomStatsUsers,
	isCustomStatsTenant
} from '../../../api/services/bot-wrapper/custom.stats';
import type {
	CustomStatsSummary,
	CustomStatsUsersPage,
	CustomUsersOrder,
	CustomUsersSortBy
} from '$lib/types/custom.stats.types';
import {
	getWorkflowInstanceStats,
	getWorkflowDefinitionStats,
	getDailyTrend,
	tenantHasWorkflows
} from '../../../api/services/workflow-service/workflow.stats';
import { resolveDateRange, toWorkflowServiceEndDate } from '$lib/utils/date-range.resolver';

//////////////////////////////////////////////////////////////////////////

const DEFAULT_RANGE = 'yearToDate';
const DEFAULT_VIEW = 'dashboard';

const CUSTOM_USERS_PAGE_SIZE = 20;

const defaultDashboardData = {
	series: [],
	uniqueContentCount: 0,
	topContent: [],
	lifetimeInteractions: 0,
	lifetimeUniqueUsers: 0,
	// Custom stats (only for tenants in CUSTOM_STATS_TENANTS)
	isCustomTenant: false,
	customSummary: null as CustomStatsSummary | null,
	customUsers: null as CustomStatsUsersPage | null,
	usersSortBy: 'interactions' as CustomUsersSortBy,
	usersOrder: 'desc' as CustomUsersOrder
};

const defaultWorkflowSummaryData = {
	totalInstances: 0,
	completedInstances: 0,
	runningInstances: 0,
	workflows: [],
	selectedSchemaId: '',
	selectedSchemaName: '',
	trendPoints: [],
	resolvedFrom: '',
	resolvedTo: ''
};

// Custom dashboard for tenants listed in CUSTOM_STATS_TENANTS (replaces the common cards/charts
// on the Dashboard tab; the Workflow Summary tab is unaffected).
async function loadCustomStats(
	event: RequestEvent,
	sessionId: string,
	tenantCode: string,
	range: string,
	startDate: string,
	endDate: string
) {
	const params = event.url.searchParams;
	const usersPage = Math.max(1, parseInt(params.get('usersPage') ?? '1', 10) || 1);
	const usersSortBy: CustomUsersSortBy =
		params.get('usersSortBy') === 'firstMessageOn' ? 'firstMessageOn' : 'interactions';
	const usersOrder: CustomUsersOrder = params.get('usersOrder') === 'asc' ? 'asc' : 'desc';

	const [summaryResult, usersResult] = await Promise.allSettled([
		getCustomStatsSummary(sessionId, tenantCode, range, startDate, endDate),
		getCustomStatsUsers(
			sessionId,
			tenantCode,
			range,
			startDate,
			endDate,
			usersPage,
			CUSTOM_USERS_PAGE_SIZE,
			usersSortBy,
			usersOrder
		)
	]);

	let customSummary: CustomStatsSummary | null = null;
	if (summaryResult.status === 'fulfilled' && summaryResult.value?.success) {
		customSummary = summaryResult.value.data ?? null;
	} else {
		console.error(
			'Failed to fetch custom stats summary:',
			summaryResult.status === 'rejected' ? summaryResult.reason : summaryResult.value?.message
		);
	}

	let customUsers: CustomStatsUsersPage | null = null;
	if (usersResult.status === 'fulfilled' && usersResult.value?.success) {
		customUsers = usersResult.value.data ?? null;
	} else {
		console.error(
			'Failed to fetch custom stats users:',
			usersResult.status === 'rejected' ? usersResult.reason : usersResult.value?.message
		);
	}

	return {
		isCustomTenant: true,
		customSummary,
		customUsers,
		usersSortBy,
		usersOrder
	};
}

async function loadDashboard(
	sessionId: string,
	tenantCode: string,
	range: string,
	startDate: string,
	endDate: string
) {
	const [seriesResult, contentResult, lifetimeResult] = await Promise.allSettled([
		getDailySeries(sessionId, tenantCode, range, startDate, endDate),
		getContentFrequency(sessionId, tenantCode, range, startDate, endDate),
		getLifetimeStats(sessionId, tenantCode)
	]);

	let series = [];
	if (seriesResult.status === 'fulfilled' && seriesResult.value?.success) {
		series = seriesResult.value.data?.series ?? [];
	} else if (seriesResult.status === 'rejected') {
		console.error('Failed to fetch chat daily series:', seriesResult.reason);
	}

	let uniqueContentCount = 0;
	let topContent = [];
	if (contentResult.status === 'fulfilled' && contentResult.value?.success) {
		uniqueContentCount = contentResult.value.data?.uniqueContentCount ?? 0;
		topContent = contentResult.value.data?.topContent ?? [];
	} else if (contentResult.status === 'rejected') {
		console.error('Failed to fetch chat content frequency:', contentResult.reason);
	}

	let lifetimeInteractions = 0;
	let lifetimeUniqueUsers = 0;
	if (lifetimeResult.status === 'fulfilled' && lifetimeResult.value?.success) {
		lifetimeInteractions = lifetimeResult.value.data?.lifetimeInteractions ?? 0;
		lifetimeUniqueUsers = lifetimeResult.value.data?.lifetimeUniqueUsers ?? 0;
	} else if (lifetimeResult.status === 'rejected') {
		console.error('Failed to fetch lifetime chat stats:', lifetimeResult.reason);
	}

	return { series, uniqueContentCount, topContent, lifetimeInteractions, lifetimeUniqueUsers };
}

async function loadWorkflowSummary(
	sessionId: string,
	tenantId: string,
	createdDateFrom: string,
	createdDateTo: string,
	schemaId: string
) {
	const [instanceResult, definitionResult] = await Promise.allSettled([
		getWorkflowInstanceStats(sessionId, tenantId, createdDateFrom, createdDateTo),
		getWorkflowDefinitionStats(sessionId, tenantId, createdDateFrom, createdDateTo)
	]);

	let totalInstances = 0;
	let completedInstances = 0;
	let runningInstances = 0;
	if (instanceResult.status === 'fulfilled' && instanceResult.value?.Status === 'success') {
		const data = instanceResult.value.Data;
		totalInstances = data?.TotalCount ?? 0;
		completedInstances = data?.CompletedInstances ?? 0;
		runningInstances = data?.RunningInstances ?? 0;
	} else if (instanceResult.status === 'rejected') {
		console.error('Failed to fetch workflow instance stats:', instanceResult.reason);
	}

	let workflows = [];
	if (definitionResult.status === 'fulfilled' && definitionResult.value?.Status === 'success') {
		workflows = definitionResult.value.Data?.Items ?? [];
	} else if (definitionResult.status === 'rejected') {
		console.error('Failed to fetch workflow definition stats:', definitionResult.reason);
	}

	const selected =
		workflows.find((w: any) => w.SchemaId === schemaId) ??
		workflows.reduce(
			(best: any, w: any) => (!best || w.CompletionRate > best.CompletionRate ? w : best),
			null
		);
	const selectedSchemaId: string = selected?.SchemaId ?? '';
	const selectedSchemaName: string = selected?.SchemaName ?? '';

	let trendPoints = [];
	if (selectedSchemaId) {
		try {
			const trendResult = await getDailyTrend(
				sessionId,
				tenantId,
				selectedSchemaId,
				createdDateFrom,
				createdDateTo
			);
			if (trendResult?.Status === 'success') {
				trendPoints = trendResult.Data?.Points ?? [];
			}
		} catch (err) {
			console.error('Failed to fetch daily trend:', err);
		}
	}

	return {
		totalInstances,
		completedInstances,
		runningInstances,
		workflows,
		selectedSchemaId,
		selectedSchemaName,
		trendPoints
	};
}

export const load: PageServerLoad = async (event: RequestEvent) => {
	const sessionId: any = event.cookies.get('sessionId');

	if (!event.locals.sessionUser) {
		throw error(401, 'Unauthorized Access');
	}

	const roleName = event.locals.sessionUser.roleName;
	if (
		roleName !== 'System admin' &&
		roleName !== 'System user' &&
		roleName !== 'Tenant admin' &&
		roleName !== 'Tenant user'
	) {
		throw error(401, 'Unauthorized Access');
	}

	const isSystemAdmin = roleName === 'System admin' || roleName === 'System user';
	const explicitTenantCode = event.url.searchParams.get('tenantCode');
	const explicitTenantId = event.url.searchParams.get('tenantId');
	const tenantCode = isSystemAdmin
		? (explicitTenantCode ?? '')
		: (event.locals.sessionUser.tenantCode ?? '');
	const tenantId = isSystemAdmin
		? (explicitTenantId ?? '')
		: (event.locals.sessionUser.tenantId ?? '');

	const view = event.url.searchParams.get('view') || DEFAULT_VIEW;
	const range = event.url.searchParams.get('range') || DEFAULT_RANGE;
	const startDate = event.url.searchParams.get('startDate') ?? '';
	const endDate = event.url.searchParams.get('endDate') ?? '';
	const schemaId = event.url.searchParams.get('schemaId') ?? '';

	const workflowEnabled = await tenantHasWorkflows(sessionId, tenantId);
	if (view === 'workflow-summary' && tenantId && !workflowEnabled) {
		const url = new URL(event.url);
		url.searchParams.set('view', DEFAULT_VIEW);
		url.searchParams.delete('schemaId');
		throw redirect(302, url.pathname + url.search);
	}

	// Bot-wrapper's stats API has no all-tenants aggregate, and workflow-service
	// requires a tenantId on every call - a concrete tenant is required either way.
	const tenantSelected = view === 'workflow-summary' ? Boolean(tenantId) : Boolean(tenantCode);

	const shared = {
		tenantSelected,
		tenantCode,
		tenantId,
		workflowEnabled,
		view,
		range,
		startDate,
		endDate,
		schemaId
	};

	if (!tenantSelected) {
		return { ...shared, ...defaultDashboardData, ...defaultWorkflowSummaryData };
	}

	if (view === 'workflow-summary') {
		const { from, to } = resolveDateRange(range, startDate, endDate);
		// Next day is sent as the end date so the whole `to` day is included (see
		// toWorkflowServiceEndDate); resolvedFrom/resolvedTo below stay as the user's range.
		const workflowSummary = await loadWorkflowSummary(
			sessionId,
			tenantId,
			from,
			toWorkflowServiceEndDate(to),
			schemaId
		);
		return {
			...shared,
			...defaultDashboardData,
			...workflowSummary,
			resolvedFrom: from,
			resolvedTo: to
		};
	}

	if (isCustomStatsTenant(tenantCode)) {
		const customStats = await loadCustomStats(
			event,
			sessionId,
			tenantCode,
			range,
			startDate,
			endDate
		);
		return { ...shared, ...defaultDashboardData, ...customStats, ...defaultWorkflowSummaryData };
	}

	const dashboard = await loadDashboard(sessionId, tenantCode, range, startDate, endDate);
	return { ...shared, ...defaultDashboardData, ...dashboard, ...defaultWorkflowSummaryData };
};
