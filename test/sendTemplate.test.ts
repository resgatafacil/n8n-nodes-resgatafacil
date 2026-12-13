import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { messageOperations } from '../nodes/ResgataFacil/resources/message';
import {
	buildContact,
	buildIdempotencyKey,
	buildSendTemplateAudienceBody,
	buildSendTemplateCampaignBody,
	emptyTemplateVariableIndexes,
	type SendTemplateInput,
} from '../nodes/shared/requestBodies';

const input: SendTemplateInput = {
	phone: ' (11) 98888-0001 ',
	contactName: ' Maria Souza ',
	templateId: 'tpl_123',
	variables: [
		{ index: 2, value: ' 10% de desconto ' },
		{ index: 1, value: '@nome' },
	],
	campaignName: '',
	audienceName: '',
};

describe('buildSendTemplateAudienceBody', () => {
	it('creates a one-contact audience with a default name', () => {
		expect(buildSendTemplateAudienceBody(input)).toEqual({
			name: 'n8n: envio para (11) 98888-0001',
			contacts: [{ phone: '(11) 98888-0001', name: 'Maria Souza' }],
		});
	});

	it('omits the contact name when it is blank and keeps a custom audience name', () => {
		expect(
			buildSendTemplateAudienceBody({ ...input, contactName: '  ', audienceName: 'Leads do site' }),
		).toEqual({ name: 'Leads do site', contacts: [{ phone: '(11) 98888-0001' }] });
	});

	it('cuts names to 150 characters', () => {
		const body = buildSendTemplateAudienceBody({ ...input, audienceName: 'a'.repeat(200) });
		expect(String(body.name)).toHaveLength(150);
	});
});

describe('buildSendTemplateCampaignBody', () => {
	it('points the campaign at the audience and orders the variables', () => {
		const body = buildSendTemplateCampaignBody(input, 'aud_9');

		expect(body).toEqual({
			name: 'n8n: envio para (11) 98888-0001',
			template_id: 'tpl_123',
			audience_id: 'aud_9',
			variables: { '1': '@nome', '2': '10% de desconto' },
		});
		expect(Object.keys(body.variables as IDataObject)).toEqual(['1', '2']);
	});

	it('sends from the chosen number', () => {
		expect(buildSendTemplateCampaignBody({ ...input, numberId: 4151 }, 'aud_9').number_id).toBe(4151);
		expect(buildSendTemplateCampaignBody({ ...input, numberId: Number('') }, 'aud_9')).not.toHaveProperty(
			'number_id',
		);
	});

	it('leaves variables out for templates without variables', () => {
		const body = buildSendTemplateCampaignBody(
			{ ...input, variables: [], campaignName: 'Boas-vindas' },
			'aud_9',
		);

		expect(body).toEqual({ name: 'Boas-vindas', template_id: 'tpl_123', audience_id: 'aud_9' });
	});
});

describe('emptyTemplateVariableIndexes', () => {
	it('lists the variables without a value', () => {
		expect(
			emptyTemplateVariableIndexes([
				{ index: 1, value: 'Maria' },
				{ index: 2, value: '  ' },
				{ index: 3, value: '' },
			]),
		).toEqual([2, 3]);
	});
});

describe('buildContact', () => {
	it('reads one contact variable per line and drops trailing blank lines', () => {
		expect(
			buildContact({ phone: '11988880001', name: 'João', variables: 'Plano A\n\nSP\n\n' }),
		).toEqual({
			phone: '11988880001',
			name: 'João',
			variables: ['Plano A', '', 'SP'],
		});
	});
});

describe('buildIdempotencyKey', () => {
	const parts = {
		executionId: '812',
		nodeId: 'node-a',
		itemIndex: 0,
		step: 'send-template-audience',
	};

	it('is stable for the same execution, node, item and step', () => {
		expect(buildIdempotencyKey(parts)).toBe('n8n:812:node-a:0:send-template-audience');
		expect(buildIdempotencyKey(parts)).toBe(buildIdempotencyKey({ ...parts }));
	});

	it('differs per item and per step', () => {
		expect(buildIdempotencyKey({ ...parts, itemIndex: 1 })).not.toBe(buildIdempotencyKey(parts));
		expect(buildIdempotencyKey({ ...parts, step: 'send-template-campaign' })).not.toBe(
			buildIdempotencyKey(parts),
		);
	});

	it('keeps only visible ASCII and at most 255 characters', () => {
		const key = buildIdempotencyKey({ ...parts, nodeId: `nó ${'x'.repeat(300)}` });

		expect(key).toMatch(/^[\x21-\x7E]+$/);
		expect(key.length).toBeLessThanOrEqual(255);
	});
});

interface RecordedRequest {
	method: string;
	url: string;
	body: IDataObject;
	headers: IDataObject;
}

function fakeContext(
	parameters: IDataObject,
	responses: Array<{ statusCode: number; body: IDataObject }>,
	recorded: RecordedRequest[],
): IExecuteFunctions {
	const node = {
		id: 'node-a',
		name: 'Resgata Fácil',
		type: 'resgataFacil',
		typeVersion: 1,
		position: [0, 0],
		parameters: {},
	};

	return {
		getNodeParameter: (name: string, _itemIndex: number, fallback?: unknown) =>
			name in parameters ? parameters[name] : fallback,
		getExecutionId: () => '812',
		getNode: () => node,
		getCredentials: async () => ({ apiToken: 'rf_test_conn_x', baseUrl: 'https://api.test/v1/' }),
		helpers: {
			httpRequestWithAuthentication: async (_credential: string, options: IDataObject) => {
				recorded.push({
					method: String(options.method),
					url: String(options.url),
					body: options.body as IDataObject,
					headers: options.headers as IDataObject,
				});
				return responses.shift();
			},
		},
	} as unknown as IExecuteFunctions;
}

const sendParameters: IDataObject = {
	sendingNumberId: '4151',
	phone: '11988880001',
	contactName: 'Maria',
	templateId: 'tpl_123',
	templateVariables: { variable: [{ index: 1, value: '@nome' }] },
	sendOptions: {},
};

describe('message.sendTemplate', () => {
	it('creates the audience, then the campaign, with distinct idempotency keys', async () => {
		const recorded: RecordedRequest[] = [];
		const campaign = { id: 'cmp_1', object: 'campaign', status: 'running' };
		const context = fakeContext(
			sendParameters,
			[
				{ statusCode: 201, body: { data: { id: 'aud_7', object: 'audience' } } },
				{ statusCode: 201, body: { data: campaign } },
			],
			recorded,
		);

		const result = await messageOperations.sendTemplate(context, 3);

		expect(result).toEqual(campaign);
		expect(recorded.map((request) => `${request.method} ${request.url}`)).toEqual([
			'POST https://api.test/v1/audiences',
			'POST https://api.test/v1/campaigns',
		]);
		expect(recorded[0].body).toEqual({
			name: 'n8n: envio para 11988880001',
			contacts: [{ phone: '11988880001', name: 'Maria' }],
		});
		expect(recorded[1].body).toEqual({
			name: 'n8n: envio para 11988880001',
			number_id: 4151,
			template_id: 'tpl_123',
			audience_id: 'aud_7',
			variables: { '1': '@nome' },
		});
		expect(recorded[0].headers['Idempotency-Key']).toBe('n8n:812:node-a:3:send-template-audience');
		expect(recorded[1].headers['Idempotency-Key']).toBe('n8n:812:node-a:3:send-template-campaign');
	});

	it('stops before the campaign when the audience is refused', async () => {
		const recorded: RecordedRequest[] = [];
		const context = fakeContext(
			sendParameters,
			[
				{
					statusCode: 422,
					body: {
						error: {
							type: 'no_valid_contacts',
							message: 'Nenhum contato válido.',
							request_id: 'req_1',
						},
					},
				},
			],
			recorded,
		);

		await expect(messageOperations.sendTemplate(context, 0)).rejects.toBeInstanceOf(NodeApiError);
		expect(recorded).toHaveLength(1);
	});

	it('refuses empty variable values before calling the API', async () => {
		const recorded: RecordedRequest[] = [];
		const context = fakeContext(
			{ ...sendParameters, templateVariables: { variable: [{ index: 1, value: ' ' }] } },
			[],
			recorded,
		);

		await expect(messageOperations.sendTemplate(context, 0)).rejects.toThrow('variáveis 1');
		expect(recorded).toHaveLength(0);
	});
});
