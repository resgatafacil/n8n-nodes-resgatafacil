import type { IDataObject } from 'n8n-workflow';

export function parseEvent(rawBody: Buffer | string): IDataObject | null {
	try {
		const parsed: unknown = JSON.parse(rawBody.toString());
		return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
			? (parsed as IDataObject)
			: null;
	} catch {
		return null;
	}
}

export function simplifyEvent(event: IDataObject): IDataObject {
	const data =
		typeof event.data === 'object' && event.data !== null && !Array.isArray(event.data)
			? (event.data as IDataObject)
			: {};

	return { ...data, id: event.id, type: event.type, created: event.created };
}

export function isSubscribedEvent(event: IDataObject, subscribedEvents: string[]): boolean {
	return typeof event.type === 'string' && subscribedEvents.includes(event.type);
}
