import type { INodePropertyOptions } from 'n8n-workflow';

export const CREDENTIAL_NAME = 'resgataFacilApi';

export const PRODUCTION_BASE_URL = 'https://app.resgatafacil.com/api/platform/v1';

export const MAX_NAME_LENGTH = 150;

export const MAX_CONTACTS_PER_REQUEST = 5000;

export const MAX_PHONE_LENGTH = 40;

export const MAX_CONTACT_VARIABLES = 15;

export const WEBHOOK_EVENT_OPTIONS: INodePropertyOptions[] = [
	{
		name: 'Campanha Falhou (campaign.failed)',
		value: 'campaign.failed',
		description: 'Nenhuma mensagem da campanha pôde ser enviada',
	},
	{
		name: 'Campanha Iniciada (campaign.started)',
		value: 'campaign.started',
		description: 'As primeiras mensagens da campanha entraram na fila',
	},
	{
		name: 'Campanha Pausada (campaign.paused)',
		value: 'campaign.paused',
		description: 'A campanha foi pausada por você, pelo cliente ou pela Resgata',
	},
	{
		name: 'Campanha Terminou (campaign.finished)',
		value: 'campaign.finished',
		description: 'A campanha terminou de enviar',
	},
	{
		name: 'Conexão Criada (connection.created)',
		value: 'connection.created',
		description: 'Uma conexão foi criada',
	},
	{
		name: 'Conexão Revogada (connection.revoked)',
		value: 'connection.revoked',
		description: 'A integração foi desativada ou a conexão foi revogada',
	},
	{
		name: 'Contato Saiu Da Lista (contact.opted_out)',
		value: 'contact.opted_out',
		description: 'Um contato pediu para não receber mais mensagens',
	},
	{
		name: 'Mensagem Entregue (message.delivered)',
		value: 'message.delivered',
		description: 'Uma mensagem de campanha foi entregue',
	},
	{
		name: 'Mensagem Enviada (message.sent)',
		value: 'message.sent',
		description: 'Uma mensagem de campanha foi enviada',
	},
	{
		name: 'Mensagem Falhou (message.failed)',
		value: 'message.failed',
		description: 'Uma mensagem de campanha não pôde ser entregue',
	},
	{
		name: 'Mensagem Lida (message.read)',
		value: 'message.read',
		description: 'Uma mensagem de campanha foi lida',
	},
	{
		name: 'Mensagem Recebida (message.received)',
		value: 'message.received',
		description: 'Um contato respondeu a uma campanha',
	},
	{
		name: 'Mensagem Recebida Em Qualquer Conversa (chat.message_received)',
		value: 'chat.message_received',
		description:
			'Chegou uma mensagem de um contato em qualquer número do Workspace, mesmo fora de campanha',
	},
	{
		name: 'Modelo Aprovado (template.approved)',
		value: 'template.approved',
		description: 'A Meta aprovou ou reativou um modelo',
	},
	{
		name: 'Modelo Mudou De Status (template.status_changed)',
		value: 'template.status_changed',
		description: 'Um modelo foi pausado, desativado, entrou em recurso ou voltou para análise',
	},
	{
		name: 'Modelo Rejeitado (template.rejected)',
		value: 'template.rejected',
		description: 'A Meta rejeitou um modelo',
	},
	{
		name: 'Número Conectado (number.connected)',
		value: 'number.connected',
		description: 'Um número do Workspace foi conectado',
	},
	{
		name: 'Número Desconectado (number.disconnected)',
		value: 'number.disconnected',
		description: 'Um número do Workspace foi desconectado',
	},
	{
		name: 'Teste (Ping)',
		value: 'ping',
		description: 'Evento de teste enviado pelo botão de teste ou pelo sandbox',
	},
];
