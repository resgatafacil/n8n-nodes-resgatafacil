import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';

import { apiData, apiPaginatedList } from '../../shared/transport';
import type { OperationHandlers } from './common';
import { encodeId, paginationProperties, readPageOptions, showFor } from './common';

const RESOURCE = 'template';

export const templateProperties: INodeProperties[] = [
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
				description: 'Busca um modelo de mensagem pelo ID',
				action: `Buscar um modelo`,
			},
			{
				name: 'Listar',
				value: 'list',
				description: 'Lista os modelos de mensagem de um número',
				action: `Listar modelos`,
			},
		],
		default: 'list',
	},
	{
		displayName: 'Número Name or ID',
		name: 'templateNumberId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getMetaNumbers' },
		default: '',
		description:
			'Cada número tem os próprios modelos. Vazio usa o número padrão da conta. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: showFor(RESOURCE, ['get', 'list']),
	},
	{
		displayName: 'ID Do Modelo',
		name: 'templateId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'tpl_123',
		displayOptions: showFor(RESOURCE, ['get']),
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
				displayName: 'Categoria',
				name: 'category',
				type: 'options',
				default: 'MARKETING',
				options: [
					{ name: 'Autenticação', value: 'AUTHENTICATION' },
					{ name: 'Marketing', value: 'MARKETING' },
					{ name: 'Utilidade', value: 'UTILITY' },
				],
			},
			{
				displayName: 'Idioma',
				name: 'language',
				type: 'string',
				default: '',
				placeholder: 'pt_BR',
			},
			{
				displayName: 'Nome Contém',
				name: 'name',
				type: 'string',
				default: '',
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'approved',
				options: [
					{ name: 'Aprovado', value: 'approved' },
					{ name: 'Desativado', value: 'disabled' },
					{ name: 'Em Análise', value: 'pending' },
					{ name: 'Em Recurso', value: 'in_appeal' },
					{ name: 'Limite Excedido', value: 'limit_exceeded' },
					{ name: 'Pausado', value: 'paused' },
					{ name: 'Reativado', value: 'reinstated' },
					{ name: 'Rejeitado', value: 'rejected' },
				],
			},
		],
	},
];

function numberQuery(context: IExecuteFunctions, itemIndex: number): IDataObject {
	const numberId = String(context.getNodeParameter('templateNumberId', itemIndex, '') ?? '');

	return numberId === '' ? {} : { number_id: numberId };
}

export const templateOperations: OperationHandlers = {
	async get(context, itemIndex) {
		const templateId = context.getNodeParameter('templateId', itemIndex) as string;

		return await apiData(
			context,
			{
				method: 'GET',
				path: `/templates/${encodeId(templateId)}`,
				qs: numberQuery(context, itemIndex),
			},
			itemIndex,
		);
	},

	async list(context, itemIndex) {
		const filters = context.getNodeParameter('filters', itemIndex, {}) as IDataObject;

		return await apiPaginatedList(
			context,
			{ method: 'GET', path: '/templates', qs: { ...filters, ...numberQuery(context, itemIndex) } },
			readPageOptions(context, itemIndex, 100),
			itemIndex,
		);
	},
};
