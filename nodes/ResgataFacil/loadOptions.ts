import type { IDataObject, ILoadOptionsFunctions, INodePropertyOptions } from 'n8n-workflow';

import { apiList, apiPaginatedList } from '../shared/transport';

const USABLE_TEMPLATE_STATUSES = ['approved', 'reinstated'];

const META_CHANNEL = 'meta_oficial';

function templateOption(template: IDataObject): INodePropertyOptions {
	const variables = (template.variables ?? {}) as IDataObject;
	const count = Number(variables.count ?? 0);
	const language = template.language ? ` (${String(template.language)})` : '';

	return {
		name: `${String(template.name)}${language}`,
		value: String(template.id),
		description: `${String(template.category ?? 'Sem categoria')}, ${count} ${count === 1 ? 'variável' : 'variáveis'}`,
	};
}

function numberOption(number: IDataObject): INodePropertyOptions {
	const label = String(number.name ?? 'Número sem nome');
	const phone = number.phone ? ` (${String(number.phone)})` : '';

	return {
		name: `${label}${phone}`,
		value: String(number.id),
		description: number.connected === true ? 'Conectado' : 'Desconectado',
	};
}

function sendingNumberQuery(context: ILoadOptionsFunctions): IDataObject {
	const numberId = String(context.getCurrentNodeParameter('sendingNumberId') ?? '');

	return numberId === '' ? {} : { number_id: numberId };
}

export async function getApprovedTemplates(
	this: ILoadOptionsFunctions,
): Promise<INodePropertyOptions[]> {
	const numberQuery = sendingNumberQuery(this);
	const pages = await Promise.all(
		USABLE_TEMPLATE_STATUSES.map(
			async (status) =>
				await apiPaginatedList(
					this,
					{ method: 'GET', path: '/templates', qs: { status, ...numberQuery } },
					{ pageSize: 100 },
				),
		),
	);

	return pages
		.flat()
		.map(templateOption)
		.sort((left, right) => left.name.localeCompare(right.name));
}

export async function getNumbers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const numbers = await apiList(this, { method: 'GET', path: '/numbers' });

	return numbers.map(numberOption);
}

export async function getMetaNumbers(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const numbers = await apiList(this, { method: 'GET', path: '/numbers' });

	return numbers.filter((number) => number.channel === META_CHANNEL).map(numberOption);
}

export async function getNumberTags(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	const numberId = String(this.getCurrentNodeParameter('numberId') ?? '');

	if (numberId === '') {
		return [];
	}

	const tags = await apiList(this, {
		method: 'GET',
		path: `/numbers/${encodeURIComponent(numberId)}/tags`,
	});

	return tags.map((tag) => ({
		name: `${String(tag.name ?? tag.id)} (${Number(tag.contacts_total ?? 0)})`,
		value: String(tag.id),
	}));
}
