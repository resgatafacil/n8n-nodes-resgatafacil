import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ResgataFacilApi implements ICredentialType {
	name = 'resgataFacilApi';

	displayName = 'Resgata Fácil API';

	icon: Icon = {
		light: 'file:../icons/resgatafacil.svg',
		dark: 'file:../icons/resgatafacil.dark.svg',
	};

	documentationUrl = 'https://github.com/resgatafacil/n8n-nodes-resgatafacil/blob/main/GUIA.md';

	properties: INodeProperties[] = [
		{
			displayName: 'Token Da API',
			name: 'apiToken',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'rf_live_conn_...',
			description:
				'Token do Workspace gerado no app da Resgata Fácil em Integração. Use um token com Acesso completo para enviar campanhas e usar o gatilho.',
		},
		{
			displayName: 'URL Base',
			name: 'baseUrl',
			type: 'string',
			default: 'https://app.resgatafacil.com/api/platform/v1',
			description:
				'Endereço da API da Plataforma. Só mude se a equipe da Resgata Fácil pedir. Tokens de sandbox (rf_test_conn_...) usam o mesmo endereço.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiToken}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/ping',
			method: 'GET',
		},
	};
}
