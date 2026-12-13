import type { INodeProperties } from 'n8n-workflow';

import type { SendTemplateInput } from '../../shared/requestBodies';
import {
	buildSendTemplateAudienceBody,
	buildSendTemplateCampaignBody,
} from '../../shared/requestBodies';
import { apiData } from '../../shared/transport';
import { approvedTemplateProperty, requireFilledVariables } from './campaign';
import type { OperationHandlers } from './common';
import {
	idempotencyKeyFor,
	readSendingNumberId,
	readTemplateVariables,
	sendingNumberProperty,
	showFor,
	templateVariablesProperty,
} from './common';

const RESOURCE = 'message';

export const messageProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [RESOURCE] } },
		options: [
			{
				name: 'Enviar Modelo Para Contato',
				value: 'sendTemplate',
				description:
					'Cria um público com um contato e uma campanha com o modelo aprovado escolhido, e devolve a campanha',
				action: `Enviar modelo para contato`,
			},
		],
		default: 'sendTemplate',
	},
	{
		displayName: 'Telefone',
		name: 'phone',
		type: 'string',
		required: true,
		default: '',
		placeholder: '(11) 98888-0001',
		description: 'Celular brasileiro em qualquer formato comum, com ou sem DDI',
		displayOptions: showFor(RESOURCE, ['sendTemplate']),
	},
	{
		displayName: 'Nome Do Contato',
		name: 'contactName',
		type: 'string',
		default: '',
		description: 'Usado quando uma variável do modelo é @nome',
		displayOptions: showFor(RESOURCE, ['sendTemplate']),
	},
	sendingNumberProperty(RESOURCE, 'sendTemplate'),
	approvedTemplateProperty(RESOURCE, 'sendTemplate'),
	templateVariablesProperty(RESOURCE, 'sendTemplate'),
	{
		displayName: 'Opções',
		name: 'sendOptions',
		type: 'collection',
		placeholder: 'Adicionar opção',
		default: {},
		displayOptions: showFor(RESOURCE, ['sendTemplate']),
		options: [
			{
				displayName: 'Nome Da Campanha',
				name: 'campaignName',
				type: 'string',
				default: '',
				description: 'Padrão: "n8n: envio para &lt;telefone&gt;"',
			},
			{
				displayName: 'Nome Do Público',
				name: 'audienceName',
				type: 'string',
				default: '',
				description: 'Padrão: "n8n: envio para &lt;telefone&gt;"',
			},
		],
	},
];

export const messageOperations: OperationHandlers = {
	async sendTemplate(context, itemIndex) {
		const variables = readTemplateVariables(context, itemIndex);
		requireFilledVariables(context, itemIndex, variables);

		const options = context.getNodeParameter('sendOptions', itemIndex, {}) as {
			campaignName?: string;
			audienceName?: string;
		};
		const input: SendTemplateInput = {
			phone: context.getNodeParameter('phone', itemIndex) as string,
			contactName: context.getNodeParameter('contactName', itemIndex, '') as string,
			numberId: readSendingNumberId(context, itemIndex),
			templateId: context.getNodeParameter('templateId', itemIndex) as string,
			variables,
			campaignName: options.campaignName ?? '',
			audienceName: options.audienceName ?? '',
		};

		const audience = await apiData(
			context,
			{
				method: 'POST',
				path: '/audiences',
				body: buildSendTemplateAudienceBody(input),
				idempotencyKey: idempotencyKeyFor(context, itemIndex, 'send-template-audience'),
			},
			itemIndex,
		);

		return await apiData(
			context,
			{
				method: 'POST',
				path: '/campaigns',
				body: buildSendTemplateCampaignBody(input, String(audience.id)),
				idempotencyKey: idempotencyKeyFor(context, itemIndex, 'send-template-campaign'),
			},
			itemIndex,
		);
	},
};
