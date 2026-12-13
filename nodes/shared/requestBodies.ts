import type { IDataObject } from 'n8n-workflow';

import { MAX_CONTACT_VARIABLES, MAX_NAME_LENGTH, MAX_PHONE_LENGTH } from './constants';

export interface TemplateVariableEntry {
	index: number;
	value: string;
}

export interface ContactEntry {
	phone: string;
	name?: string;
	variables?: string;
}

export interface ItemContactEntry {
	phone?: unknown;
	name?: unknown;
	variables?: unknown;
}

export interface ItemContacts {
	contacts: IDataObject[];
	withoutPhone: number[];
	phoneTooLong: number[];
}

export interface SendTemplateInput {
	numberId?: number;
	phone: string;
	contactName: string;
	templateId: string;
	variables: TemplateVariableEntry[];
	campaignName: string;
	audienceName: string;
}

export interface IdempotencyKeyParts {
	executionId: string;
	nodeId: string;
	itemIndex: number;
	step: string;
}

export interface CampaignOptions {
	numberId?: number;
	scheduleAt?: string;
	sendUntil?: string;
	dailySendLimit?: number;
	contactsLimit?: number;
}

const IDEMPOTENCY_KEY_MAX_LENGTH = 255;

export function truncateName(name: string): string {
	return name.trim().slice(0, MAX_NAME_LENGTH);
}

export function buildIdempotencyKey(parts: IdempotencyKeyParts): string {
	return ['n8n', parts.executionId, parts.nodeId, String(parts.itemIndex), parts.step]
		.join(':')
		.replace(/[^\x21-\x7E]/g, '')
		.slice(0, IDEMPOTENCY_KEY_MAX_LENGTH);
}

export function splitContactVariables(text: string | undefined): string[] {
	const values = (text ?? '').split(/\r?\n/).map((value) => value.trim());

	while (values.length > 0 && values[values.length - 1] === '') {
		values.pop();
	}

	return values;
}

export function buildContact(entry: ContactEntry): IDataObject {
	const contact: IDataObject = { phone: entry.phone.trim() };
	const name = (entry.name ?? '').trim();
	const variables = splitContactVariables(entry.variables);

	if (name !== '') {
		contact.name = name;
	}

	if (variables.length > 0) {
		contact.variables = variables;
	}

	return contact;
}

function cellText(value: unknown): string {
	if (value === null || value === undefined) {
		return '';
	}

	return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function itemVariables(value: unknown): string[] {
	if (!Array.isArray(value)) {
		return splitContactVariables(cellText(value));
	}

	const values = value.map((cell) => cellText(cell).trim());

	while (values.length > 0 && values[values.length - 1] === '') {
		values.pop();
	}

	return values;
}

export function collectItemContacts(entries: ItemContactEntry[]): ItemContacts {
	const collected: ItemContacts = { contacts: [], withoutPhone: [], phoneTooLong: [] };

	entries.forEach((entry, itemIndex) => {
		const phone = cellText(entry.phone).trim();

		if (phone === '') {
			collected.withoutPhone.push(itemIndex);
			return;
		}

		if (phone.length > MAX_PHONE_LENGTH) {
			collected.phoneTooLong.push(itemIndex);
			return;
		}

		const contact: IDataObject = { phone };
		const name = truncateName(cellText(entry.name));
		const variables = itemVariables(entry.variables).slice(0, MAX_CONTACT_VARIABLES);

		if (name !== '') {
			contact.name = name;
		}

		if (variables.length > 0) {
			contact.variables = variables;
		}

		collected.contacts.push(contact);
	});

	return collected;
}

export function chunkList<T>(list: T[], size: number): T[][] {
	const chunks: T[][] = [];

	for (let start = 0; start < list.length; start += size) {
		chunks.push(list.slice(start, start + size));
	}

	return chunks;
}

export function buildAudienceBody(name: string, contacts: IDataObject[]): IDataObject {
	const trimmedName = truncateName(name);

	return trimmedName === '' ? { contacts } : { name: trimmedName, contacts };
}

export function emptyTemplateVariableIndexes(variables: TemplateVariableEntry[]): number[] {
	return variables
		.filter((variable) => variable.value.trim() === '')
		.map((variable) => variable.index);
}

export function buildCampaignVariables(variables: TemplateVariableEntry[]): IDataObject {
	return Object.fromEntries(
		[...variables]
			.sort((left, right) => left.index - right.index)
			.map((variable) => [String(variable.index), variable.value.trim()]),
	);
}

export function buildCampaignBody(
	name: string,
	templateId: string,
	audienceId: string,
	variables: TemplateVariableEntry[],
	options: CampaignOptions = {},
): IDataObject {
	const body: IDataObject = { template_id: templateId, audience_id: audienceId };
	const trimmedName = truncateName(name);

	if (options.numberId !== undefined && Number.isInteger(options.numberId) && options.numberId > 0) {
		body.number_id = options.numberId;
	}

	if (trimmedName !== '') {
		body.name = trimmedName;
	}

	if (variables.length > 0) {
		body.variables = buildCampaignVariables(variables);
	}

	if (options.scheduleAt) {
		body.schedule_at = options.scheduleAt;
	}

	if (options.sendUntil) {
		body.send_until = options.sendUntil;
	}

	if (options.dailySendLimit) {
		body.daily_send_limit = options.dailySendLimit;
	}

	if (options.contactsLimit) {
		body.contacts_limit = options.contactsLimit;
	}

	return body;
}

export function defaultSendTemplateName(phone: string): string {
	return `n8n: envio para ${phone.trim()}`;
}

export function buildSendTemplateAudienceBody(input: SendTemplateInput): IDataObject {
	const name =
		input.audienceName.trim() === '' ? defaultSendTemplateName(input.phone) : input.audienceName;

	return buildAudienceBody(name, [buildContact({ phone: input.phone, name: input.contactName })]);
}

export function buildSendTemplateCampaignBody(
	input: SendTemplateInput,
	audienceId: string,
): IDataObject {
	const name =
		input.campaignName.trim() === '' ? defaultSendTemplateName(input.phone) : input.campaignName;

	return buildCampaignBody(name, input.templateId, audienceId, input.variables, {
		numberId: input.numberId,
	});
}
