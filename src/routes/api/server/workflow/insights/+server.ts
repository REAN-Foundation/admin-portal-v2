import type { RequestEvent } from '@sveltejs/kit';
import { ResponseHandler } from '$lib/utils/response.handler';
import { getWorkflowInsights } from '../../../services/workflow-service/workflow.stats';

//////////////////////////////////////////////////////////////

export const GET = async (event: RequestEvent) => {
	try {
		const sessionId = event.locals?.sessionUser?.sessionId;
		if (!sessionId) {
			return ResponseHandler.handleError(401, null, new Error('Access denied: Invalid session.'));
		}

		const tenantId = event.url.searchParams.get('tenantId');
		const schemaId = event.url.searchParams.get('schemaId');
		if (!tenantId || !schemaId) {
			return ResponseHandler.handleError(
				422,
				null,
				new Error('Both tenantId and schemaId are required.')
			);
		}

		const createdDateFrom = event.url.searchParams.get('createdDateFrom') ?? undefined;
		const createdDateTo = event.url.searchParams.get('createdDateTo') ?? undefined;
		const pageIndex = Number(event.url.searchParams.get('pageIndex') ?? 0);
		const itemsPerPage = Number(event.url.searchParams.get('itemsPerPage') ?? 25);

		const response = await getWorkflowInsights(
			sessionId,
			tenantId,
			schemaId,
			createdDateFrom,
			createdDateTo,
			pageIndex,
			itemsPerPage
		);
		return ResponseHandler.success(response);
	} catch (error) {
		console.error('Error retrieving workflow insights:', error);
		return ResponseHandler.handleError(500, null, error);
	}
};
