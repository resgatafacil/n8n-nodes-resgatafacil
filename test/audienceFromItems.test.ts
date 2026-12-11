import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { ResgataFacil } from '../nodes/ResgataFacil/ResgataFacil.node';
import { chunkList, collectItemContacts } from '../nodes/shared/requestBodies';

describe('collectItemContacts', () => {
	it('turns spreadsheet rows into contacts and counts the rows it had to skip', () => {
		const collected = collectItemContacts([
			{ phone: 41999998888, name: ' Maria ', variables: ['Plano A', 30, ''] },
			{ phone: '', name: 'Sem telefone' },
			{ phone: null },
			{ phone: '1'.repeat(41) },
			{ phone: '(11) 98888-0001', name: 'x'.repeat(200), variables: 'linha 1\nlinha 2' },
		]);

		expect(collected.contacts).toEqual([
			{ phone: '41999998888', name: 'Maria', variables: ['Plano A', '30'] },
			{ phone: '(11) 98888-0001', name: 'x'.repeat(150), variables: ['linha 1', 'linha 2'] },
		]);
		expect(collected.withoutPhone).toEqual([1, 2]);
		expect(collected.phoneTooLong).toEqual([3]);
	});

	it('keeps at most 15 variables per contact', () => {
		const variables = Array.from({ length: 20 }, (_, index) => `v${index + 1}`);

		expect(collectItemContacts([{ phone: '11988880001', variables }]).contacts[0].variables).toHaveLength(15);
	});
});

describe('chunkList', () => {
	it('splits a list in batches of the given size', () => {
		expect(chunkList([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
		expect(chunkList([], 2)).toEqual([]);
	});
});

interface RecordedRequest {
	url: string;
	body: IDataObject;
	headers: IDataObject;
}

function rows(count: number): IDataObject[] {
	return Array.from({ length: count }, (_, index) => ({
		telefone: String(11900000000 + index),
		nome: `Contato ${index + 1}`,
	}));
}

function fakeContext(
	items: IDataObject[],
	parameters: IDataObject,
	recorded: RecordedRequest[],
	continueOnFail = false,
): IExecuteFunctions {
	const node = {
		id: 'node-a',
		name: 'Resgata Fácil',
		type: 'resgataFacil',
		typeVersion: 1,
		position: [0, 0],
		parameters: {},
	};
	const perItem: Record<string, (row: IDataObject) => unknown> = {
		itemPhone: (row) => row.telefone,
		itemName: (row) => row.nome,
		itemVariables: (row) => ({ variable: [{ value: row.plano }] }),
	};

	return {
		getInputData: () => items.map((json) => ({ json })),
		getNodeParameter: (name: string, itemIndex: number, fallback?: unknown) => {
			if (name in perItem) {
				return perItem[name](items[itemIndex]);
			}

			return name in parameters ? parameters[name] : fallback;
		},
		getExecutionId: () => '812',
		getNode: () => node,
		continueOnFail: () => continueOnFail,
		getCredentials: async () => ({ apiToken: 'rf_test_conn_x', baseUrl: 'https://api.test/v1/' }),
		helpers: {
			httpRequestWithAuthentication: async (_credential: string, options: IDataObject) => {
				const body = options.body as IDataObject;
				recorded.push({ url: String(options.url), body, headers: options.headers as IDataObject });
				const sent = (body.contacts as IDataObject[]).length;
				const accepted = recorded.reduce((total, request) => total + (request.body.contacts as IDataObject[]).length, 0);

				return {
					statusCode: recorded.length === 1 ? 201 : 200,
					body: {
						data: {
							id: 'aud_1',
							object: 'audience',
							contacts: { received: accepted, accepted, rejected: 0, last_batch: sent },
						},
					},
				};
			},
		},
	} as unknown as IExecuteFunctions;
}

const parameters: IDataObject = {
	resource: 'audience',
	operation: 'create',
	contactsInputMode: 'items',
	audienceName: 'Planilha de dezembro',
};

describe('Público › Criar with one contact per item', () => {
	it('creates a single audience from every input item and returns one item', async () => {
		const recorded: RecordedRequest[] = [];
		const items = [...rows(3), { telefone: '', nome: 'Sem telefone' }];

		const [output] = await new ResgataFacil().execute.call(fakeContext(items, parameters, recorded));

		expect(recorded).toHaveLength(1);
		expect(recorded[0].url).toBe('https://api.test/v1/audiences');
		expect(recorded[0].body.name).toBe('Planilha de dezembro');
		expect(recorded[0].body.contacts).toEqual([
			{ phone: '11900000000', name: 'Contato 1' },
			{ phone: '11900000001', name: 'Contato 2' },
			{ phone: '11900000002', name: 'Contato 3' },
		]);
		expect(output).toHaveLength(1);
		expect(output[0].json.id).toBe('aud_1');
		expect(output[0].json.skipped_items).toEqual({ without_phone: 1, phone_too_long: 0 });
		expect(output[0].pairedItem).toEqual([{ item: 0 }, { item: 1 }, { item: 2 }, { item: 3 }]);
	});

	it('sends lists over 5,000 contacts in batches to the same audience', async () => {
		const recorded: RecordedRequest[] = [];

		const [output] = await new ResgataFacil().execute.call(fakeContext(rows(12001), parameters, recorded));

		expect(recorded.map((request) => request.url)).toEqual([
			'https://api.test/v1/audiences',
			'https://api.test/v1/audiences/aud_1/contacts',
			'https://api.test/v1/audiences/aud_1/contacts',
		]);
		expect(recorded.map((request) => (request.body.contacts as IDataObject[]).length)).toEqual([5000, 5000, 2001]);
		expect(recorded[1].body).not.toHaveProperty('name');
		expect(new Set(recorded.map((request) => request.headers['Idempotency-Key'])).size).toBe(3);
		expect(output).toHaveLength(1);
		expect((output[0].json.contacts as IDataObject).accepted).toBe(12001);
	});

	it('explains what to fix when no item has a phone', async () => {
		const items = [{ nome: 'Maria' }, { nome: 'João' }];

		await expect(new ResgataFacil().execute.call(fakeContext(items, parameters, []))).rejects.toThrow(
			'Nenhum dos 2 itens tem telefone',
		);

		const [output] = await new ResgataFacil().execute.call(fakeContext(items, parameters, [], true));
		expect(output).toHaveLength(1);
		expect(String(output[0].json.error)).toContain('Nenhum dos 2 itens tem telefone');
	});
});
