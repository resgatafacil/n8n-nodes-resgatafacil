import type { INodeProperties } from 'n8n-workflow';

import { apiData, apiRequest } from '../../shared/transport';
import type { OperationHandlers } from './common';

const RESOURCE = 'account';

export const accountProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: [RESOURCE] } },
		options: [
			{
				name: 'Configuração Da Conexão',
				value: 'getSetup',
				description:
					'Checklist da conta oficial da Meta: o que falta para enviar campanhas (ready e steps)',
				action: `Buscar a configuração da conexão`,
			},
			{
				name: 'Dados Do Workspace',
				value: 'getWorkspace',
				description: 'Nome, plano, saldo de envios do mês e vagas de número',
				action: `Buscar os dados do workspace`,
			},
			{
				name: 'Limites',
				value: 'getLimits',
				description: 'Limites de disparo do plano: diário, mensal, campanhas com IA e recursos',
				action: `Buscar os limites do plano`,
			},
		],
		default: 'getSetup',
	},
];

export const accountOperations: OperationHandlers = {
	async getSetup(context, itemIndex) {
		return await apiRequest(context, { method: 'GET', path: '/connection/setup' }, itemIndex);
	},

	async getWorkspace(context, itemIndex) {
		return await apiData(context, { method: 'GET', path: '/workspace' }, itemIndex);
	},

	async getLimits(context, itemIndex) {
		return await apiData(context, { method: 'GET', path: '/limits' }, itemIndex);
	},
};
