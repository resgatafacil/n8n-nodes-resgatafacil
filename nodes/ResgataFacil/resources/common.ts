import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { randomUUID } from 'crypto';

import type { PageOptions } from '../../shared/transport';
import type { TemplateVariableEntry } from '../../shared/requestBodies';
import { buildIdempotencyKey } from '../../shared/requestBodies';

export type OperationHandler = (
	context: IExecuteFunctions,
	itemIndex: number,
) => Promise<IDataObject | IDataObject[]>;

export type OperationHandlers = Record<string, OperationHandler>;

export function showFor(resource: string, operations: string[], extra: IDataObject = {}) {
	return { show: { resource: [resource], operation: operations, ...extra } };
}

export function paginationProperties(
	resource: string,
	operation: string,
	maxLimit: number,
): INodeProperties[] {
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			description: 'Whether to return all results or only up to a given limit',
			displayOptions: showFor(resource, [operation]),
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			typeOptions: { minValue: 1, maxValue: maxLimit },
			default: 50,
			description: 'Max number of results to return',
			displayOptions: showFor(resource, [operation], { returnAll: [false] }),
		},
	];
}

export function readPageOptions(
	context: IExecuteFunctions,
	itemIndex: number,
	pageSize: number,
): PageOptions {
	const returnAll = context.getNodeParameter('returnAll', itemIndex, false) as boolean;

	if (returnAll) {
		return { pageSize };
	}

	return { pageSize, limit: context.getNodeParameter('limit', itemIndex, 50) as number };
}

export function sendingNumberProperty(resource: string, operation: string): INodeProperties {
	return {
		displayName: 'Número Que Envia Name or ID',
		name: 'sendingNumberId',
		type: 'options',
		typeOptions: { loadOptionsMethod: 'getMetaNumbers' },
		required: true,
		default: '',
		description:
			'Número da Meta oficial que envia. Cada número tem os próprios modelos: a lista de modelos mostra os deste número. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		displayOptions: showFor(resource, [operation]),
	};
}

export function readSendingNumberId(context: IExecuteFunctions, itemIndex: number): number {
	return Number(context.getNodeParameter('sendingNumberId', itemIndex));
}

export function templateVariablesProperty(resource: string, operation: string): INodeProperties {
	return {
		displayName: 'Variáveis Do Modelo',
		name: 'templateVariables',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Adicionar variável',
		default: {},
		description:
			'Um valor para cada variável numerada do corpo do modelo. Use @nome para o nome do contato e @variavel_1, @variavel_2… para as variáveis de cada contato do público.',
		displayOptions: showFor(resource, [operation]),
		options: [
			{
				displayName: 'Variável',
				name: 'variable',
				values: [
					{
						displayName: 'Número Da Variável',
						name: 'index',
						type: 'number',
						typeOptions: { minValue: 1, maxValue: 15 },
						default: 1,
						description:
							'A posição da variável no corpo do modelo: 1 para a primeira, 2 para a segunda',
					},
					{
						displayName: 'Valor',
						name: 'value',
						type: 'string',
						default: '',
						description:
							'Texto que entra no lugar da variável. @nome usa o nome do contato e @variavel_1 a primeira variável dele.',
					},
				],
			},
		],
	};
}

export function readTemplateVariables(
	context: IExecuteFunctions,
	itemIndex: number,
): TemplateVariableEntry[] {
	const collection = context.getNodeParameter('templateVariables', itemIndex, {}) as {
		variable?: Array<{ index?: number; value?: string }>;
	};

	return (collection.variable ?? []).map((variable) => ({
		index: Number(variable.index ?? 0),
		value: String(variable.value ?? ''),
	}));
}

export function idempotencyKeyFor(
	context: IExecuteFunctions,
	itemIndex: number,
	step: string,
): string {
	const executionId = context.getExecutionId();

	return buildIdempotencyKey({
		executionId: executionId === undefined || executionId === '' ? randomUUID() : executionId,
		nodeId: context.getNode().id,
		itemIndex,
		step,
	});
}

export function encodeId(value: string): string {
	return encodeURIComponent(value.trim());
}
