import type { IDataObject, IExecuteFunctions, INodeProperties } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

import { MAX_CONTACTS_PER_REQUEST } from '../../shared/constants';
import type { ContactEntry } from '../../shared/requestBodies';
import {
	buildAudienceBody,
	buildContact,
	chunkList,
	collectItemContacts,
} from '../../shared/requestBodies';
import { apiData, apiPaginatedList } from '../../shared/transport';
import type { OperationHandlers } from './common';
import {
	encodeId,
	idempotencyKeyFor,
	paginationProperties,
	readPageOptions,
	showFor,
} from './common';

const RESOURCE = 'audience';

export const audienceProperties: INodeProperties[] = [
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
				description: 'Busca um público pelo ID, com quantos contatos foram aceitos',
				action: `Buscar um público`,
			},
			{
				name: 'Criar',
				value: 'create',
				description: 'Cria um público a partir de uma lista de contatos',
				action: `Criar um público`,
			},
			{
				name: 'Listar',
				value: 'list',
				description: 'Lista os públicos criados por este token',
				action: `Listar públicos`,
			},
		],
		default: 'create',
	},
	{
		displayName: 'Nome Do Público',
		name: 'audienceName',
		type: 'string',
		default: '',
		placeholder: 'Leads de novembro',
		description: 'Até 150 caracteres',
		displayOptions: showFor(RESOURCE, ['create']),
	},
	{
		displayName: 'Contatos Por',
		name: 'contactsInputMode',
		type: 'options',
		noDataExpression: true,
		default: 'items',
		displayOptions: showFor(RESOURCE, ['create']),
		options: [
			{
				name: 'Um Contato Por Item',
				value: 'items',
				description:
					'Cada item que chega no nó vira um contato, como as linhas de uma planilha. Cria um único público com todos eles.',
			},
			{
				name: 'Campos',
				value: 'fields',
				description: 'Preencha telefone, nome e variáveis de cada contato',
			},
			{
				name: 'JSON',
				value: 'json',
				description: 'Envie a lista de contatos no formato da API',
			},
		],
	},
	{
		displayName: 'Telefone',
		name: 'itemPhone',
		type: 'string',
		required: true,
		default: '',
		placeholder: '={{ $json.telefone }}',
		description:
			'O telefone de cada item, em qualquer formato comum, com ou sem DDI. Arraste a coluna da planilha para cá. Itens sem telefone são ignorados.',
		displayOptions: showFor(RESOURCE, ['create'], { contactsInputMode: ['items'] }),
	},
	{
		displayName: 'Nome Do Contato',
		name: 'itemName',
		type: 'string',
		default: '',
		placeholder: '={{ $json.nome }}',
		description: 'Usado no lugar de @nome nas variáveis da campanha',
		displayOptions: showFor(RESOURCE, ['create'], { contactsInputMode: ['items'] }),
	},
	{
		displayName: 'Variáveis Do Contato',
		name: 'itemVariables',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Adicionar variável',
		default: {},
		description:
			'Colunas extras de cada contato, na ordem: a primeira é @variavel_1, a segunda @variavel_2, e assim por diante (até 15)',
		displayOptions: showFor(RESOURCE, ['create'], { contactsInputMode: ['items'] }),
		options: [
			{
				displayName: 'Variável',
				name: 'variable',
				values: [
					{
						displayName: 'Valor',
						name: 'value',
						type: 'string',
						default: '',
						placeholder: '={{ $json.plano }}',
					},
				],
			},
		],
	},
	{
		displayName: 'Contatos',
		name: 'contacts',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Adicionar contato',
		default: {},
		displayOptions: showFor(RESOURCE, ['create'], { contactsInputMode: ['fields'] }),
		options: [
			{
				displayName: 'Contato',
				name: 'contact',
				values: [
					{
						displayName: 'Telefone',
						name: 'phone',
						type: 'string',
						default: '',
						placeholder: '(11) 98888-0001',
						description: 'Celular brasileiro em qualquer formato comum, com ou sem DDI',
					},
					{
						displayName: 'Nome',
						name: 'name',
						type: 'string',
						default: '',
					},
					{
						displayName: 'Variáveis Do Contato',
						name: 'variables',
						type: 'string',
						typeOptions: { rows: 3 },
						default: '',
						description:
							'Um valor por linha. A primeira linha é @variavel_1, a segunda @variavel_2, e assim por diante (até 15).',
					},
				],
			},
		],
	},
	{
		displayName: 'Contatos (JSON)',
		name: 'contactsJson',
		type: 'json',
		required: true,
		default: '[\n  { "phone": "11988880001", "name": "Maria", "variables": ["Plano A"] }\n]',
		description: 'Lista de contatos com phone, name e variables, até 5.000 por público',
		displayOptions: showFor(RESOURCE, ['create'], { contactsInputMode: ['json'] }),
	},
	{
		displayName: 'ID Do Público',
		name: 'audienceId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'aud_123',
		displayOptions: showFor(RESOURCE, ['get']),
	},
	...paginationProperties(RESOURCE, 'list', 100),
];

function contactsFromFields(context: IExecuteFunctions, itemIndex: number): IDataObject[] {
	const collection = context.getNodeParameter('contacts', itemIndex, {}) as {
		contact?: ContactEntry[];
	};

	return (collection.contact ?? [])
		.filter((entry) => String(entry.phone ?? '').trim() !== '')
		.map((entry) => buildContact({ ...entry, phone: String(entry.phone) }));
}

function parseJsonList(value: unknown): IDataObject[] | null {
	if (Array.isArray(value)) {
		return value as IDataObject[];
	}

	if (typeof value !== 'string') {
		return null;
	}

	try {
		const parsed: unknown = JSON.parse(value);
		return Array.isArray(parsed) ? (parsed as IDataObject[]) : null;
	} catch {
		return null;
	}
}

function contactsFromJson(context: IExecuteFunctions, itemIndex: number): IDataObject[] {
	const contacts = parseJsonList(context.getNodeParameter('contactsJson', itemIndex));

	if (contacts === null) {
		throw new NodeOperationError(
			context.getNode(),
			'Contatos (JSON) precisa ser uma lista JSON, como [{ "phone": "11988880001", "name": "Maria" }].',
			{ itemIndex },
		);
	}

	return contacts;
}

export function createsOneAudienceFromAllItems(context: IExecuteFunctions): boolean {
	return (
		context.getNodeParameter('resource', 0) === RESOURCE &&
		context.getNodeParameter('operation', 0) === 'create' &&
		context.getNodeParameter('contactsInputMode', 0, '') === 'items'
	);
}

function variablesOfItem(context: IExecuteFunctions, itemIndex: number): string[] {
	const collection = context.getNodeParameter('itemVariables', itemIndex, {}) as {
		variable?: Array<{ value?: unknown }>;
	};

	return (collection.variable ?? []).map((variable) =>
		variable.value === null || variable.value === undefined ? '' : String(variable.value),
	);
}

export async function createAudienceFromAllItems(
	context: IExecuteFunctions,
	itemCount: number,
): Promise<IDataObject> {
	const collected = collectItemContacts(
		Array.from({ length: itemCount }, (_, itemIndex) => ({
			phone: context.getNodeParameter('itemPhone', itemIndex, ''),
			name: context.getNodeParameter('itemName', itemIndex, ''),
			variables: variablesOfItem(context, itemIndex),
		})),
	);

	if (collected.contacts.length === 0) {
		throw new NodeOperationError(
			context.getNode(),
			`Nenhum dos ${itemCount} itens tem telefone. Confira o campo Telefone, por exemplo {{ $json.telefone }}.`,
		);
	}

	const name = context.getNodeParameter('audienceName', 0, '') as string;
	const [first, ...rest] = chunkList(collected.contacts, MAX_CONTACTS_PER_REQUEST);
	let audience = await apiData(
		context,
		{
			method: 'POST',
			path: '/audiences',
			body: buildAudienceBody(name, first),
			idempotencyKey: idempotencyKeyFor(context, 0, 'audience'),
		},
		0,
	);

	for (const [batchIndex, batch] of rest.entries()) {
		audience = await apiData(
			context,
			{
				method: 'POST',
				path: `/audiences/${encodeId(String(audience.id))}/contacts`,
				body: { contacts: batch },
				idempotencyKey: idempotencyKeyFor(context, 0, `audience:batch:${batchIndex + 2}`),
			},
			0,
		);
	}

	return {
		...audience,
		skipped_items: {
			without_phone: collected.withoutPhone.length,
			phone_too_long: collected.phoneTooLong.length,
		},
	};
}

export const audienceOperations: OperationHandlers = {
	async create(context, itemIndex) {
		const mode = context.getNodeParameter('contactsInputMode', itemIndex) as string;
		const contacts =
			mode === 'json'
				? contactsFromJson(context, itemIndex)
				: contactsFromFields(context, itemIndex);

		if (contacts.length === 0) {
			throw new NodeOperationError(
				context.getNode(),
				'Informe pelo menos um contato com telefone.',
				{
					itemIndex,
				},
			);
		}

		const name = context.getNodeParameter('audienceName', itemIndex, '') as string;

		return await apiData(
			context,
			{
				method: 'POST',
				path: '/audiences',
				body: buildAudienceBody(name, contacts),
				idempotencyKey: idempotencyKeyFor(context, itemIndex, 'audience'),
			},
			itemIndex,
		);
	},

	async get(context, itemIndex) {
		const audienceId = context.getNodeParameter('audienceId', itemIndex) as string;

		return await apiData(
			context,
			{ method: 'GET', path: `/audiences/${encodeId(audienceId)}` },
			itemIndex,
		);
	},

	async list(context, itemIndex) {
		return await apiPaginatedList(
			context,
			{ method: 'GET', path: '/audiences' },
			readPageOptions(context, itemIndex, 100),
			itemIndex,
		);
	},
};
