import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	IN8nHttpFullResponse,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

import { summarizeApiError } from './apiError';
import { CREDENTIAL_NAME, PRODUCTION_BASE_URL } from './constants';

export type ApiContext = IExecuteFunctions | ILoadOptionsFunctions | IHookFunctions;

export interface ApiRequest {
	method: IHttpRequestMethods;
	path: string;
	body?: IDataObject;
	qs?: IDataObject;
	idempotencyKey?: string;
}

export interface ApiResponse {
	statusCode: number;
	body: IDataObject;
}

export interface PageOptions {
	pageSize: number;
	limit?: number;
}

function asObject(value: unknown): IDataObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
		? (value as IDataObject)
		: {};
}

function isSuccessful(statusCode: number): boolean {
	return statusCode >= 200 && statusCode < 300;
}

async function resolveBaseUrl(context: ApiContext): Promise<string> {
	const credentials = await context.getCredentials(CREDENTIAL_NAME);
	const configured = typeof credentials.baseUrl === 'string' ? credentials.baseUrl.trim() : '';

	return (configured === '' ? PRODUCTION_BASE_URL : configured).replace(/\/+$/, '');
}

function compactQuery(qs: IDataObject | undefined): IDataObject | undefined {
	if (qs === undefined) {
		return undefined;
	}

	return Object.fromEntries(
		Object.entries(qs).filter(([, value]) => value !== undefined && value !== null && value !== ''),
	);
}

export async function sendRequest(context: ApiContext, request: ApiRequest): Promise<ApiResponse> {
	const baseUrl = await resolveBaseUrl(context);
	const headers: IDataObject = { Accept: 'application/json' };

	if (request.idempotencyKey !== undefined) {
		headers['Idempotency-Key'] = request.idempotencyKey;
	}

	const response = (await context.helpers.httpRequestWithAuthentication.call(
		context,
		CREDENTIAL_NAME,
		{
			method: request.method,
			url: `${baseUrl}${request.path}`,
			qs: compactQuery(request.qs),
			body: request.body,
			headers,
			json: true,
			ignoreHttpStatusErrors: true,
			returnFullResponse: true,
		},
	)) as IN8nHttpFullResponse;

	return { statusCode: response.statusCode, body: asObject(response.body) };
}

export function apiFailure(
	context: ApiContext,
	response: ApiResponse,
	itemIndex?: number,
): NodeApiError {
	const summary = summarizeApiError(response.statusCode, response.body);

	return new NodeApiError(context.getNode(), response.body as JsonObject, {
		httpCode: String(response.statusCode),
		message: summary.message,
		description: summary.description,
		itemIndex,
	});
}

export async function apiRequest(
	context: ApiContext,
	request: ApiRequest,
	itemIndex?: number,
): Promise<IDataObject> {
	const response = await sendRequest(context, request);

	if (!isSuccessful(response.statusCode)) {
		throw apiFailure(context, response, itemIndex);
	}

	return response.body;
}

export async function apiData(
	context: ApiContext,
	request: ApiRequest,
	itemIndex?: number,
): Promise<IDataObject> {
	const body = await apiRequest(context, request, itemIndex);

	return asObject(body.data);
}

export async function apiList(
	context: ApiContext,
	request: ApiRequest,
	itemIndex?: number,
): Promise<IDataObject[]> {
	const body = await apiRequest(context, request, itemIndex);

	return Array.isArray(body.data) ? (body.data as IDataObject[]) : [];
}

function nextCursor(body: IDataObject): string | null {
	const cursor = asObject(body.meta).next_cursor;

	return typeof cursor === 'string' && cursor !== '' ? cursor : null;
}

export async function apiPaginatedList(
	context: ApiContext,
	request: ApiRequest,
	page: PageOptions,
	itemIndex?: number,
): Promise<IDataObject[]> {
	const items: IDataObject[] = [];
	let cursor: string | null = null;

	do {
		const remaining = page.limit === undefined ? page.pageSize : page.limit - items.length;
		const body = await apiRequest(
			context,
			{
				...request,
				qs: { ...request.qs, limit: Math.min(page.pageSize, remaining), cursor },
			},
			itemIndex,
		);

		if (Array.isArray(body.data)) {
			items.push(...(body.data as IDataObject[]));
		}

		cursor = nextCursor(body);
	} while (cursor !== null && (page.limit === undefined || items.length < page.limit));

	return page.limit === undefined ? items : items.slice(0, page.limit);
}
