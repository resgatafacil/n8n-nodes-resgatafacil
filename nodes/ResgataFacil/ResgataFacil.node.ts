import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { getApprovedTemplates, getMetaNumbers, getNumberTags, getNumbers } from './loadOptions';
import { accountOperations, accountProperties } from './resources/account';
import {
	audienceOperations,
	audienceProperties,
	createAudienceFromAllItems,
	createsOneAudienceFromAllItems,
} from './resources/audience';
import { campaignOperations, campaignProperties } from './resources/campaign';
import type { OperationHandler, OperationHandlers } from './resources/common';
import { messageOperations, messageProperties } from './resources/message';
import { numberOperations, numberProperties } from './resources/number';
import { reportOperations, reportProperties } from './resources/report';
import { templateOperations, templateProperties } from './resources/template';

const HANDLERS: Record<string, OperationHandlers> = {
	account: accountOperations,
	audience: audienceOperations,
	campaign: campaignOperations,
	message: messageOperations,
	number: numberOperations,
	report: reportOperations,
	template: templateOperations,
};

function findHandler(resource: string, operation: string): OperationHandler | undefined {
	return HANDLERS[resource]?.[operation];
}

function asFailure(context: IExecuteFunctions, error: unknown, itemIndex?: number) {
	return error instanceof NodeApiError || error instanceof NodeOperationError
		? error
		: new NodeOperationError(context.getNode(), error as Error, { itemIndex });
}

async function runOnceForAllItems(
	context: IExecuteFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	const pairedItem = items.map((_, itemIndex) => ({ item: itemIndex }));

	try {
		return [{ json: await createAudienceFromAllItems(context, items.length), pairedItem }];
	} catch (error) {
		if (!context.continueOnFail()) {
			throw asFailure(context, error);
		}

		return [{ json: { error: asFailure(context, error).message }, pairedItem }];
	}
}

function toItems(result: IDataObject | IDataObject[], itemIndex: number): INodeExecutionData[] {
	const records = Array.isArray(result) ? result : [result];

	return records.map((json) => ({ json, pairedItem: { item: itemIndex } }));
}

export class ResgataFacil implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Resgata Fácil',
		name: 'resgataFacil',
		icon: {
			light: 'file:../../icons/resgatafacil.svg',
			dark: 'file:../../icons/resgatafacil.dark.svg',
		},
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Envie modelos de WhatsApp, crie públicos e campanhas e consulte relatórios na Resgata Fácil',
		defaults: { name: 'Resgata Fácil' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'resgataFacilApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Campanha', value: 'campaign' },
					{ name: 'Conta', value: 'account' },
					{ name: 'Mensagem', value: 'message' },
					{ name: 'Modelo', value: 'template' },
					{ name: 'Número', value: 'number' },
					{ name: 'Público', value: 'audience' },
					{ name: 'Relatório', value: 'report' },
				],
				default: 'message',
			},
			...messageProperties,
			...templateProperties,
			...audienceProperties,
			...campaignProperties,
			...numberProperties,
			...reportProperties,
			...accountProperties,
		],
	};

	methods = {
		loadOptions: {
			getApprovedTemplates,
			getNumbers,
			getMetaNumbers,
			getNumberTags,
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		if (createsOneAudienceFromAllItems(this)) {
			return [await runOnceForAllItems(this, items)];
		}

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			const resource = this.getNodeParameter('resource', itemIndex) as string;
			const operation = this.getNodeParameter('operation', itemIndex) as string;
			const handler = findHandler(resource, operation);

			if (handler === undefined) {
				throw new NodeOperationError(
					this.getNode(),
					`A operação "${operation}" não existe para "${resource}".`,
					{ itemIndex },
				);
			}

			try {
				returnData.push(...toItems(await handler(this, itemIndex), itemIndex));
			} catch (error) {
				const failure = asFailure(this, error, itemIndex);

				if (!this.continueOnFail()) {
					throw failure;
				}

				returnData.push({ json: { error: failure.message }, pairedItem: { item: itemIndex } });
			}
		}

		return [returnData];
	}
}
