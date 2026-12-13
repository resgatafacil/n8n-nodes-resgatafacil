import type { IDataObject } from 'n8n-workflow';

export interface ApiErrorSummary {
	message: string;
	description: string;
}

const WEBHOOK_SCOPE = 'webhooks:write';

const REJECTION_SAMPLES_SHOWN = 5;

const REJECTION_REASONS: Record<string, string> = {
	invalid: 'telefone inválido',
	duplicated: 'telefone repetido',
	quarantined: 'contato em quarentena',
	internacional_nao_habilitado: 'número internacional não habilitado',
	variable_too_long: 'variável longa demais',
	incomplete: 'dados incompletos',
};

function asObject(value: unknown): IDataObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
		? (value as IDataObject)
		: {};
}

function asText(value: unknown): string | null {
	return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function headline(statusCode: number, apiMessage: string, missingScope: string | null): string {
	if (statusCode === 401) {
		return 'Token da Resgata Fácil inválido ou revogado. Confira a credencial ou gere um novo token na tela Integração do app.';
	}

	if (statusCode === 403 && missingScope === WEBHOOK_SCOPE) {
		return 'Este token não pode cadastrar webhooks. O gatilho da Resgata Fácil precisa de um token com Acesso completo; tokens Somente leitura não têm a permissão webhooks:write.';
	}

	if (statusCode === 403 && missingScope !== null) {
		return `O token não tem a permissão ${missingScope}. Gere um token com Acesso completo na tela Integração do app.`;
	}

	if (statusCode === 429) {
		return 'Limite de 120 requisições por minuto da API atingido. Espere alguns segundos e tente de novo.';
	}

	return apiMessage;
}

function describeFields(fields: IDataObject): string | null {
	const lines = Object.entries(fields).map(([field, messages]) => {
		const text = Array.isArray(messages) ? messages.join(' ') : String(messages);
		return `${field}: ${text}`;
	});

	return lines.length === 0 ? null : lines.join('\n');
}

function reasonLabel(reason: string): string {
	return REJECTION_REASONS[reason] ?? reason;
}

function describeRejections(rejections: IDataObject, samples: unknown): string | null {
	const counts = Object.entries(rejections).map(
		([reason, count]) => `${reasonLabel(reason)}: ${String(count)}`,
	);

	if (counts.length === 0) {
		return null;
	}

	const examples = (Array.isArray(samples) ? samples : [])
		.slice(0, REJECTION_SAMPLES_SHOWN)
		.map((sample) => asObject(sample))
		.map((sample) => `${String(sample.phone ?? '')} (${reasonLabel(String(sample.reason ?? ''))})`);

	return [
		`Contatos recusados: ${counts.join(', ')}.`,
		examples.length === 0 ? null : `Exemplos: ${examples.join('; ')}.`,
	]
		.filter((line): line is string => line !== null)
		.join('\n');
}

export function summarizeApiError(statusCode: number, responseBody: unknown): ApiErrorSummary {
	const error = asObject(asObject(responseBody).error);
	const type = asText(error.type);
	const apiMessage =
		asText(error.message) ?? `A API da Resgata Fácil respondeu com o status ${statusCode}.`;
	const message = headline(statusCode, apiMessage, asText(error.scope));
	const requestId = asText(error.request_id);

	const details = [
		message === apiMessage ? null : apiMessage,
		type === null ? null : `Código: ${type}`,
		requestId === null ? null : `ID da requisição: ${requestId}`,
		describeFields(asObject(error.fields)),
		describeRejections(asObject(error.rejections), error.rejected_samples),
	].filter((line): line is string => line !== null);

	return { message, description: details.join('\n') };
}
