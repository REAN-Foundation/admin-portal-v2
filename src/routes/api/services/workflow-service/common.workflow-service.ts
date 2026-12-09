import { WORKFLOW_SERVICE_CLIENT_API_KEY } from '$env/static/private';
import { get_ } from '../common';

export const get = async (url: string) => {
	return await get_(url, false, undefined, WORKFLOW_SERVICE_CLIENT_API_KEY);
};
