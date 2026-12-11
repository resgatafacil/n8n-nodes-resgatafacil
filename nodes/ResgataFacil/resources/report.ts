import type { INodeProperties } from 'n8n-workflow';

import { apiData, apiPaginatedList } from '../../shared/transport';
import type { OperationHandlers } from './common';
import { encodeId, paginationProperties, readPageOptions, showFor } from './common';

const RESOURCE = 'report';

export const reportProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [RESOURCE] } },
		options: [
			{
				name: 'Relatório Da Campanha',
				value: 'getCampaign',
				description:
					'Uma campanha do Workspace com a mensagem enviada, linha do tempo, falhas por motivo e números por dia',
				action: `Buscar o relatório de uma campanha`,
			},
			{
				name: 'Relatórios De Campanhas',
				value: 'listCampaigns',
				description: 'Todas as campanhas do Workspace, do app e da API, com o andamento',
				action: `Listar relatórios de campanhas`,
			},
		],
		default: 'getCampaign',
	},
	{
		displayName: 'ID Da Campanha',
		name: 'campaignId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'cmp_123',
		displayOptions: showFor(RESOURCE, ['getCampaign']),
	},
	...paginationProperties(RESOURCE, 'listCampaigns', 100),
	{
		displayName: 'Filtros',
		name: 'filters',
		type: 'collection',
		placeholder: 'Adicionar filtro',
		default: {},
		displayOptions: showFor(RESOURCE, ['listCampaigns']),
		options: [
			{
				displayName: 'Criadas Desde',
				name: 'since',
				type: 'dateTime',
				default: '',
				description: 'Só as campanhas criadas a partir desse momento',
			},
		],
	},
];

function toUnixSeconds(value: unknown): number | undefined {
	const milliseconds = typeof value === 'string' && value !== '' ? Date.parse(value) : NaN;

	return Number.isNaN(milliseconds) ? undefined : Math.floor(milliseconds / 1000);
}

export const reportOperations: OperationHandlers = {
	async getCampaign(context, itemIndex) {
		const campaignId = context.getNodeParameter('campaignId', itemIndex) as string;

		return await apiData(
			context,
			{ method: 'GET', path: `/reports/campaigns/${encodeId(campaignId)}` },
			itemIndex,
		);
	},

	async listCampaigns(context, itemIndex) {
		const filters = context.getNodeParameter('filters', itemIndex, {}) as { since?: string };

		return await apiPaginatedList(
			context,
			{ method: 'GET', path: '/reports/campaigns', qs: { since: toUnixSeconds(filters.since) } },
			readPageOptions(context, itemIndex, 100),
			itemIndex,
		);
	},
};
