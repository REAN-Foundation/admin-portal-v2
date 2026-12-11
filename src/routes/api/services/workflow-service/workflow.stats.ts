import { WORKFLOW_SERVICE_URL } from '$env/static/private';
import { DashboardManager } from '../../cache/dashboard/dashboard.manager';
import { get } from './common.workflow-service';

////////////////////////////////////////////////////////////////

const CACHE_BUCKET_MS = 5 * 60 * 1000;

const withBucketCache = async <T>(keyBase: string, fetcher: () => Promise<T>): Promise<T> => {
	const bucket = Math.floor(Date.now() / CACHE_BUCKET_MS);
	const key = `${keyBase}:${bucket}`;

	if (await DashboardManager.has(key)) {
		return await DashboardManager.get(key);
	}

	const result = await fetcher();
	await DashboardManager.set(key, result);
	return result;
};

const buildQuery = (params: Record<string, string | number | undefined>): string => {
	const search = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		if (value !== undefined && value !== null && value !== '') {
			search.set(key, String(value));
		}
	}
	return search.toString();
};

export const getWorkflowInstanceStats = async (
	sessionId: string,
	tenantId: string,
	createdDateFrom?: string,
	createdDateTo?: string
) => {
	const query = buildQuery({ tenantId, createdDateFrom, createdDateTo });
	const keyBase = `session-${sessionId}:workflow-service:workflow-instances:${query}`;
	return withBucketCache(keyBase, async () => {
		const url = WORKFLOW_SERVICE_URL + `/statistics/workflow-instances?${query}`;
		return await get(url);
	});
};

export const tenantHasWorkflows = async (sessionId: string, tenantId: string): Promise<boolean> => {
	if (!tenantId) return false;
	try {
		const result = await getWorkflowInstanceStats(sessionId, tenantId);
		return result?.Status === 'success' && Number(result.Data?.TotalCount ?? 0) > 0;
	} catch (err) {
		console.error('Failed to check whether the tenant has workflows:', err);
		return false;
	}
};

export const getWorkflowDefinitionStats = async (
	sessionId: string,
	tenantId: string,
	createdDateFrom?: string,
	createdDateTo?: string,
	schemaId?: string
) => {
	const query = buildQuery({ tenantId, schemaId, createdDateFrom, createdDateTo });
	const keyBase = `session-${sessionId}:workflow-service:workflows:${query}`;
	return withBucketCache(keyBase, async () => {
		const url = WORKFLOW_SERVICE_URL + `/statistics/workflows?${query}`;
		return await get(url);
	});
};

export const getDailyTrend = async (
	sessionId: string,
	tenantId: string,
	schemaId: string,
	createdDateFrom?: string,
	createdDateTo?: string
) => {
	const query = buildQuery({ tenantId, schemaId, createdDateFrom, createdDateTo });
	const keyBase = `session-${sessionId}:workflow-service:daily-trend:${query}`;
	return withBucketCache(keyBase, async () => {
		const url = WORKFLOW_SERVICE_URL + `/statistics/daily-trend?${query}`;
		return await get(url);
	});
};

export const getWorkflowInsights = async (
	sessionId: string,
	tenantId: string,
	schemaId: string,
	createdDateFrom?: string,
	createdDateTo?: string,
	pageIndex?: number,
	itemsPerPage?: number
) => {
	const query = buildQuery({
		tenantId,
		schemaId,
		createdDateFrom,
		createdDateTo,
		pageIndex,
		itemsPerPage
	});
	const keyBase = `session-${sessionId}:workflow-service:workflow-insights:${query}`;
	return withBucketCache(keyBase, async () => {
		const url = WORKFLOW_SERVICE_URL + `/statistics/workflow-insights?${query}`;
		return await get(url);
	});
};
