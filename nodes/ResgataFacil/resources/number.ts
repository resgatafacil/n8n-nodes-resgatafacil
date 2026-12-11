import type { IDataObject, INodeProperties } from 'n8n-workflow';

import { apiList, apiPaginatedList } from '../../shared/transport';
import type { OperationHandlers } from './common';
import { encodeId, paginationProperties, readPageOptions, showFor } from './common';

const RESOURCE = 'number';

export const numberProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [RESOURCE] } },
		options: [
			{
				name: 'Listar',
				value: 'list',
				description: 'Lista os números que ocupam vaga no plano',
				action: `Listar números`,
			},
			{
				name: 'Listar Contatos',
				value: 'getContacts',
				description: 'Lista os contatos sincronizados de um número conectado por QR code',
				action: `Listar contatos de um número`,
			},
			{
				name: 'Listar Etiquetas',
				value: 'getTags',
				description: 'Lista as etiquetas do WhatsApp de um número conectado por QR code',
				action: `Listar etiquetas de um número`,
			},
		],
		default: 'list',
	},
	{
		displayName: 'Número Name or ID',
		name: 'numberId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getNumbers' },
		required: true,
		default: '',
		description:
			'Número conectado por QR code. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: showFor(RESOURCE, ['getTags', 'getContacts']),
	},
	...paginationProperties(RESOURCE, 'getContacts', 1000),
	{
		displayName: 'Filtros',
		name: 'filters',
		type: 'collection',
		placeholder: 'Adicionar filtro',
		default: {},
		displayOptions: showFor(RESOURCE, ['getContacts']),
		options: [
			{
				displayName: 'Busca',
				name: 'search',
				type: 'string',
				default: '',
				description: 'Parte do nome ou do telefone',
			},
			{
				displayName: 'Etiqueta Name or ID',
				name: 'tag',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getNumberTags', loadOptionsDependsOn: ['numberId'] },
				default: '',
				description:
					'Só os contatos dessa etiqueta. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
		],
	},
];

export const numberOperations: OperationHandlers = {
	async list(context, itemIndex) {
		return await apiList(context, { method: 'GET', path: '/numbers' }, itemIndex);
	},

	async getTags(context, itemIndex) {
		const numberId = String(context.getNodeParameter('numberId', itemIndex));

		return await apiList(
			context,
			{ method: 'GET', path: `/numbers/${encodeId(numberId)}/tags` },
			itemIndex,
		);
	},

	async getContacts(context, itemIndex) {
		const numberId = String(context.getNodeParameter('numberId', itemIndex));
		const filters = context.getNodeParameter('filters', itemIndex, {}) as IDataObject;

		return await apiPaginatedList(
			context,
			{ method: 'GET', path: `/numbers/${encodeId(numberId)}/contacts`, qs: filters },
			readPageOptions(context, itemIndex, 1000),
			itemIndex,
		);
	},
};
