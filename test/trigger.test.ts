import { describe, expect, it } from 'vitest';

import { isSubscribedEvent, parseEvent, simplifyEvent } from '../nodes/ResgataFacilTrigger/events';
import {
	endpointDescription,
	isUsableEndpoint,
	sameEvents,
} from '../nodes/ResgataFacilTrigger/webhookEndpoints';
import { summarizeApiError } from '../nodes/shared/apiError';

const webhookUrl = 'https://n8n.example.com/webhook/abc/webhook';

describe('isUsableEndpoint', () => {
	const endpoint = {
		id: 'we_1',
		url: webhookUrl,
		status: 'active',
		events: ['message.received', 'campaign.finished'],
	};

	it('accepts the active endpoint with the same URL and events', () => {
		expect(isUsableEndpoint(endpoint, webhookUrl, ['campaign.finished', 'message.received'])).toBe(
			true,
		);
	});

	it('rejects a missing, disabled or changed endpoint', () => {
		expect(isUsableEndpoint(undefined, webhookUrl, ['message.received'])).toBe(false);
		expect(isUsableEndpoint({ ...endpoint, status: 'disabled' }, webhookUrl, endpoint.events)).toBe(
			false,
		);
		expect(isUsableEndpoint(endpoint, 'https://other.example.com/hook', endpoint.events)).toBe(
			false,
		);
		expect(isUsableEndpoint(endpoint, webhookUrl, ['message.received'])).toBe(false);
	});
});

describe('sameEvents', () => {
	it('ignores order and duplicates', () => {
		expect(sameEvents(['a', 'b', 'b'], ['b', 'a'])).toBe(true);
		expect(sameEvents(['a'], ['a', 'b'])).toBe(false);
	});
});

describe('endpointDescription', () => {
	it('names the workflow and falls back for unnamed ones', () => {
		expect(endpointDescription('Leads do site')).toBe('n8n: Leads do site');
		expect(endpointDescription(undefined)).toBe('n8n: fluxo sem nome');
	});
});

describe('events', () => {
	const event = {
		id: 'evt_1',
		object: 'event',
		type: 'message.received',
		created: 1793000000,
		data: { message: { from: '5511988880001', text: 'Quero agendar' } },
	};

	it('parses the raw body and refuses non-objects', () => {
		expect(parseEvent(Buffer.from(JSON.stringify(event)))).toEqual(event);
		expect(parseEvent('[1,2]')).toBeNull();
		expect(parseEvent('not json')).toBeNull();
	});

	it('simplifies to data plus id, type and created', () => {
		expect(simplifyEvent(event)).toEqual({
			message: { from: '5511988880001', text: 'Quero agendar' },
			id: 'evt_1',
			type: 'message.received',
			created: 1793000000,
		});
	});

	it('only accepts selected event types, so ping is ignored unless chosen', () => {
		expect(isSubscribedEvent({ type: 'ping' }, ['message.received'])).toBe(false);
		expect(isSubscribedEvent({ type: 'ping' }, ['ping'])).toBe(true);
	});
});

describe('summarizeApiError', () => {
	it('explains that the trigger needs a full access token', () => {
		const summary = summarizeApiError(403, {
			error: {
				type: 'permission_error',
				message: 'Missing scope.',
				scope: 'webhooks:write',
				request_id: 'req_9',
			},
		});

		expect(summary.message).toContain('Acesso completo');
		expect(summary.description).toContain('req_9');
	});

	it('lists field errors', () => {
		const summary = summarizeApiError(422, {
			error: {
				type: 'invalid_request_error',
				message: 'Campos inválidos.',
				fields: { url: ['URL inválida.'] },
			},
		});

		expect(summary.message).toBe('Campos inválidos.');
		expect(summary.description).toContain('url: URL inválida.');
	});

	it('says why every contact of a list was refused', () => {
		const summary = summarizeApiError(422, {
			error: {
				type: 'no_valid_contacts',
				message: 'Nenhum contato válido foi encontrado, então o público não foi criado.',
				rejections: { invalid: 2, duplicated: 1 },
				rejected_samples: [
					{ index: 0, phone: 'abc', reason: 'invalid' },
					{ index: 1, phone: '83999990000', reason: 'duplicated' },
				],
			},
		});

		expect(summary.description).toContain(
			'Contatos recusados: telefone inválido: 2, telefone repetido: 1.',
		);
		expect(summary.description).toContain(
			'Exemplos: abc (telefone inválido); 83999990000 (telefone repetido).',
		);
	});
});
