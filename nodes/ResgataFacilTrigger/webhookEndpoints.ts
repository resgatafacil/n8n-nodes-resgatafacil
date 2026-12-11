import type { IDataObject, IHookFunctions } from 'n8n-workflow';

import { MAX_NAME_LENGTH } from '../shared/constants';
import { apiData, apiFailure, apiList, sendRequest } from '../shared/transport';

export interface WebhookEndpoint {
	id: string;
	url: string;
	status: string;
	events: string[];
}

export interface CreatedWebhookEndpoint {
	id: string;
	secret: string;
}

function toEndpoint(record: IDataObject): WebhookEndpoint {
	return {
		id: String(record.id ?? ''),
		url: String(record.url ?? ''),
		status: String(record.status ?? ''),
		events: Array.isArray(record.events) ? record.events.map(String) : [],
	};
}

export function endpointDescription(workflowName: string | undefined): string {
	const name = (workflowName ?? '').trim();

	return `n8n: ${name === '' ? 'fluxo sem nome' : name}`.slice(0, MAX_NAME_LENGTH);
}

export function sameEvents(left: string[], right: string[]): boolean {
	const sortedLeft = [...new Set(left)].sort();
	const sortedRight = [...new Set(right)].sort();

	return (
		sortedLeft.length === sortedRight.length &&
		sortedLeft.every((event, index) => event === sortedRight[index])
	);
}

export function isUsableEndpoint(
	endpoint: WebhookEndpoint | undefined,
	webhookUrl: string,
	events: string[],
): boolean {
	return (
		endpoint !== undefined &&
		endpoint.status === 'active' &&
		endpoint.url === webhookUrl &&
		sameEvents(endpoint.events, events)
	);
}

export async function listWebhookEndpoints(context: IHookFunctions): Promise<WebhookEndpoint[]> {
	const records = await apiList(context, { method: 'GET', path: '/webhook-endpoints' });

	return records.map(toEndpoint);
}

export async function deleteWebhookEndpointIfPresent(
	context: IHookFunctions,
	endpointId: string,
): Promise<void> {
	const response = await sendRequest(context, {
		method: 'DELETE',
		path: `/webhook-endpoints/${encodeURIComponent(endpointId)}`,
	});

	if (response.statusCode === 404 || (response.statusCode >= 200 && response.statusCode < 300)) {
		return;
	}

	throw apiFailure(context, response);
}

export async function createWebhookEndpoint(
	context: IHookFunctions,
	webhookUrl: string,
	events: string[],
): Promise<CreatedWebhookEndpoint> {
	const endpoint = await apiData(context, {
		method: 'POST',
		path: '/webhook-endpoints',
		body: {
			url: webhookUrl,
			events,
			description: endpointDescription(context.getWorkflow().name),
		},
	});

	return { id: String(endpoint.id ?? ''), secret: String(endpoint.secret ?? '') };
}
