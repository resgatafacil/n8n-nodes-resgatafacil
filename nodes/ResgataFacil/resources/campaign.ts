import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import type { TemplateVariableEntry } from '../../shared/requestBodies';
import { buildCampaignBody, emptyTemplateVariableIndexes } from '../../shared/requestBodies';
import { apiData, apiPaginatedList } from '../../shared/transport';
import type { OperationHandlers } from './common';
import {
	encodeId,
	idempotencyKeyFor,
	paginationProperties,
	readPageOptions,
	readSendingNumberId,
	readTemplateVariables,
	sendingNumberProperty,
	showFor,
	templateVariablesProperty,
} from './common';

const RESOURCE = 'campaign';

export const approvedTemplateProperty = (resource: string, operation: string): INodeProperties => ({
	displayName: 'Modelo Name or ID',
	name: 'templateId',
	type: 'options',
	typeOptions: { loadOptionsMethod: 'getApprovedTemplates', loadOptionsDependsOn: ['sendingNumberId'] },
	required: true,
	default: '',
	description:
		'Modelo aprovado do número que envia. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
	displayOptions: showFor(resource, [operation]),
});

export const campaignProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [RESOURCE] } },
		options: [
			{
				name: 'Buscar',
				value: 'get',
				description: 'Busca uma campanha do Workspace com o andamento',
				action: `Buscar uma campanha`,
			},
			{
				name: 'Criar',
				value: 'create',
				description: 'Inicia uma campanha: um modelo aprovado enviado a um público',
				action: `Criar uma campanha`,
			},
			{
				name: 'Listar',
				value: 'list',
				description: 'Lista as campanhas criadas por este token',
				action: `Listar campanhas`,
			},
			{
				name: 'Pausar',
				value: 'pause',
				description: 'Pausa uma campanha do Workspace',
				action: `Pausar uma campanha`,
			},
			{
				name: 'Retomar',
				value: 'resume',
				description: 'Retoma uma campanha pausada',
				action: `Retomar uma campanha`,
			},
		],
		default: 'create',
	},
	{
		displayName: 'Nome Da Campanha',
		name: 'campaignName',
		type: 'string',
		default: '',
		placeholder: 'Black Friday',
		description: 'Até 150 caracteres',
		displayOptions: showFor(RESOURCE, ['create']),
	},
	sendingNumberProperty(RESOURCE, 'create'),
	approvedTemplateProperty(RESOURCE, 'create'),
	{
		displayName: 'ID Do Público',
		name: 'audienceId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'aud_123',
		description: 'O ID devolvido pela operação Público › Criar',
		displayOptions: showFor(RESOURCE, ['create']),
	},
	templateVariablesProperty(RESOURCE, 'create'),
	{
		displayName: 'Opções',
		name: 'campaignOptions',
		type: 'collection',
		placeholder: 'Adicionar opção',
		default: {},
		displayOptions: showFor(RESOURCE, ['create']),
		options: [
			{
				displayName: 'Agendar Para',
				name: 'scheduleAt',
				type: 'dateTime',
				default: '',
				description: 'Data futura para iniciar o envio. Exige um plano com agendamento.',
			},
			{
				displayName: 'Enviar Até',
				name: 'sendUntil',
				type: 'dateTime',
				default: '',
				description: 'Depois desse momento a campanha para de enviar',
			},
			{
				displayName: 'Limite Diário De Envios',
				name: 'dailySendLimit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 100,
				description: 'Quantos contatos receber por dia. Não use junto com Limite De Contatos.',
			},
			{
				displayName: 'Limite De Contatos',
				name: 'contactsLimit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 100,
				description: 'Pausa a campanha depois dessa quantidade de contatos',
			},
		],
	},
	{
		displayName: 'ID Da Campanha',
		name: 'campaignId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'cmp_123',
		displayOptions: showFor(RESOURCE, ['get', 'pause', 'resume']),
	},
	...paginationProperties(RESOURCE, 'list', 100),
	{
		displayName: 'Filtros',
		name: 'filters',
		type: 'collection',
		placeholder: 'Adicionar filtro',
		default: {},
		displayOptions: showFor(RESOURCE, ['list']),
		options: [
			{
				displayName: 'Nome Contém',
				name: 'name',
				type: 'string',
				default: '',
			},
		],
	},
];

export function requireFilledVariables(
	context: IExecuteFunctions,
	itemIndex: number,
	variables: TemplateVariableEntry[],
): void {
	const emptyIndexes = emptyTemplateVariableIndexes(variables);

	if (emptyIndexes.length > 0) {
		throw new NodeOperationError(
			context.getNode(),
			`Preencha o valor das variáveis ${emptyIndexes.join(', ')} do modelo.`,
			{ itemIndex },
		);
	}
}

async function transition(
	context: IExecuteFunctions,
	itemIndex: number,
	action: 'pause' | 'resume',
): Promise<IDataObject> {
	const campaignId = context.getNodeParameter('campaignId', itemIndex) as string;

	return await apiData(
		context,
		{
			method: 'POST',
			path: `/campaigns/${encodeId(campaignId)}/${action}`,
			idempotencyKey: idempotencyKeyFor(context, itemIndex, action),
		},
		itemIndex,
	);
}

export const campaignOperations: OperationHandlers = {
	async create(context, itemIndex) {
		const variables = readTemplateVariables(context, itemIndex);
		requireFilledVariables(context, itemIndex, variables);

		const options = context.getNodeParameter('campaignOptions', itemIndex, {}) as IDataObject;
		const body = buildCampaignBody(
			context.getNodeParameter('campaignName', itemIndex, '') as string,
			context.getNodeParameter('templateId', itemIndex) as string,
			context.getNodeParameter('audienceId', itemIndex) as string,
			variables,
			{
				numberId: readSendingNumberId(context, itemIndex),
				scheduleAt: options.scheduleAt as string | undefined,
				sendUntil: options.sendUntil as string | undefined,
				dailySendLimit: options.dailySendLimit as number | undefined,
				contactsLimit: options.contactsLimit as number | undefined,
			},
		);

		return await apiData(
			context,
			{
				method: 'POST',
				path: '/campaigns',
				body,
				idempotencyKey: idempotencyKeyFor(context, itemIndex, 'campaign'),
			},
			itemIndex,
		);
	},

	async get(context, itemIndex) {
		const campaignId = context.getNodeParameter('campaignId', itemIndex) as string;

		return await apiData(
			context,
			{ method: 'GET', path: `/campaigns/${encodeId(campaignId)}` },
			itemIndex,
		);
	},

	async list(context, itemIndex) {
		const filters = context.getNodeParameter('filters', itemIndex, {}) as IDataObject;

		return await apiPaginatedList(
			context,
			{ method: 'GET', path: '/campaigns', qs: filters },
			readPageOptions(context, itemIndex, 100),
			itemIndex,
		);
	},

	async pause(context, itemIndex) {
		return await transition(context, itemIndex, 'pause');
	},

	async resume(context, itemIndex) {
		return await transition(context, itemIndex, 'resume');
	},
};
