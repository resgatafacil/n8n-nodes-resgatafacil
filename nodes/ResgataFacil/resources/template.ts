import type { IDataObject, INodeProperties } from 'n8n-workflow';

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
				description: 'Lista os modelos de mensagem da conta do WhatsApp Business vinculada',
				action: `Listar modelos`,
			},
		],
		default: 'list',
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

export const templateOperations: OperationHandlers = {
	async get(context, itemIndex) {
		const templateId = context.getNodeParameter('templateId', itemIndex) as string;

		return await apiData(
			context,
			{ method: 'GET', path: `/templates/${encodeId(templateId)}` },
			itemIndex,
		);
	},

	async list(context, itemIndex) {
		const filters = context.getNodeParameter('filters', itemIndex, {}) as IDataObject;

		return await apiPaginatedList(
			context,
			{ method: 'GET', path: '/templates', qs: filters },
			readPageOptions(context, itemIndex, 100),
			itemIndex,
		);
	},
};
