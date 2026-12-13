import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { WEBHOOK_EVENT_OPTIONS } from '../shared/constants';
import { isValidSignature } from '../shared/signature';
import { isSubscribedEvent, parseEvent, simplifyEvent } from './events';
import {
	createWebhookEndpoint,
	deleteWebhookEndpointIfPresent,
	isUsableEndpoint,
	listWebhookEndpoints,
} from './webhookEndpoints';

interface TriggerStaticData extends IDataObject {
	webhookEndpointId?: string;
	webhookSecret?: string;
}

function staticDataOf(context: IHookFunctions | IWebhookFunctions): TriggerStaticData {
	return context.getWorkflowStaticData('node') as TriggerStaticData;
}

function selectedEvents(context: IHookFunctions | IWebhookFunctions): string[] {
	return context.getNodeParameter('events', []) as string[];
}

function webhookUrlOf(context: IHookFunctions): string {
	const url = context.getNodeWebhookUrl('default');

	if (url === undefined || url === '') {
		throw new NodeOperationError(
			context.getNode(),
			'O n8n não informou a URL do webhook deste nó.',
		);
	}

	return url;
}

function headerValue(value: string | string[] | undefined): string | undefined {
	return Array.isArray(value) ? value[0] : value;
}

export class ResgataFacilTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Resgata Fácil Trigger',
		name: 'resgataFacilTrigger',
		icon: {
			light: 'file:../../icons/resgatafacil.svg',
			dark: 'file:../../icons/resgatafacil.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description:
			'Inicia o fluxo quando a Resgata Fácil envia um evento: respostas, entregas, campanhas e modelos',
		defaults: { name: 'Resgata Fácil Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'resgataFacilApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Eventos',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['chat.message_received'],
				options: WEBHOOK_EVENT_OPTIONS,
				description:
					'Eventos que iniciam o fluxo. O gatilho cadastra um webhook com esses eventos ao ativar o fluxo e remove ao desativar.',
			},
			{
				displayName: 'Simplificar',
				name: 'simplify',
				type: 'boolean',
				default: false,
				description:
					'Whether to return only the event data plus type, ID and created instead of the full envelope',
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const { webhookEndpointId } = staticDataOf(this);

				if (webhookEndpointId === undefined || webhookEndpointId === '') {
					return false;
				}

				const endpoints = await listWebhookEndpoints(this);
				const stored = endpoints.find((endpoint) => endpoint.id === webhookEndpointId);

				return isUsableEndpoint(stored, webhookUrlOf(this), selectedEvents(this));
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const staticData = staticDataOf(this);
				const webhookUrl = webhookUrlOf(this);
				const endpoints = await listWebhookEndpoints(this);
				const staleIds = new Set(
					endpoints
						.filter((endpoint) => endpoint.url === webhookUrl)
						.map((endpoint) => endpoint.id),
				);

				if (staticData.webhookEndpointId) {
					staleIds.add(staticData.webhookEndpointId);
				}

				for (const endpointId of staleIds) {
					await deleteWebhookEndpointIfPresent(this, endpointId);
				}

				const created = await createWebhookEndpoint(this, webhookUrl, selectedEvents(this));
				staticData.webhookEndpointId = created.id;
				staticData.webhookSecret = created.secret;

				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const staticData = staticDataOf(this);

				if (staticData.webhookEndpointId) {
					await deleteWebhookEndpointIfPresent(this, staticData.webhookEndpointId);
				}

				delete staticData.webhookEndpointId;
				delete staticData.webhookSecret;

				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const request = this.getRequestObject();
		const rawBody = request.rawBody ?? Buffer.from('');
		const signatureIsValid = isValidSignature({
			rawBody,
			header: headerValue(this.getHeaderData()['x-resgata-signature']),
			secret: staticDataOf(this).webhookSecret ?? '',
		});
		if (!signatureIsValid) {
			this.getResponseObject().status(401).json({ error: 'Assinatura inválida.' });
			return { noWebhookResponse: true };
		}

		const event = parseEvent(rawBody);

		if (event === null) {
			this.getResponseObject().status(400).json({ error: 'O corpo não é um evento JSON.' });
			return { noWebhookResponse: true };
		}

		if (!isSubscribedEvent(event, selectedEvents(this))) {
			return { webhookResponse: { received: true } };
		}

		const simplify = this.getNodeParameter('simplify', false) as boolean;
		const output = simplify ? simplifyEvent(event) : event;

		return {
			webhookResponse: { received: true },
			workflowData: [this.helpers.returnJsonArray(output)],
		};
	}
}
