# n8n-nodes-resgatafacil

Nós do [n8n](https://n8n.io) para a API da Plataforma [Resgata Fácil](https://resgatafacil.com): envie modelos de WhatsApp aprovados, crie públicos e campanhas, consulte relatórios e inicie fluxos com os eventos da sua conta.

- **Resgata Fácil**: ações de modelos, públicos, campanhas, envio para um contato, números, relatórios e conta.
- **Resgata Fácil Trigger**: inicia o fluxo quando chega um evento (resposta de contato, entrega, leitura, campanha terminada, modelo aprovado e outros).

## Instalação

No n8n, abra **Settings › Community Nodes › Install** e informe `n8n-nodes-resgatafacil`. Veja o [guia de nós da comunidade](https://docs.n8n.io/integrations/community-nodes/installation/).

## Pré-requisitos

1. Workspace da Resgata Fácil no plano Pro (ou liberado pela Resgata como parceiro).
2. Em **Integração** (menu do perfil do app), a pessoa raiz ou um admin ativa a API.
3. Gere um token **Acesso completo** (`rf_live_conn_…`). Tokens Somente leitura só consultam dados e não ativam o gatilho.

## Credencial

Crie uma credencial **Resgata Fácil API** com o token. A URL base padrão é `https://app.resgatafacil.com/api/platform/v1`; tokens de sandbox (`rf_test_conn_…`) usam o mesmo endereço.

## Operações

| Recurso | Operações |
|---|---|
| Mensagem | Enviar modelo para contato (cria um público com o contato e uma campanha com o modelo) |
| Modelo | Buscar, Listar |
| Público | Criar, Buscar, Listar |
| Campanha | Criar, Buscar, Listar, Pausar, Retomar |
| Número | Listar, Listar etiquetas, Listar contatos |
| Relatório | Relatório da campanha, Relatórios de campanhas |
| Conta | Configuração da conexão, Dados do Workspace, Limites |

O envio de mensagens acontece só por campanhas, com modelos aprovados pela Meta.

## Gatilho

Marque os eventos e ative o fluxo. O nó cadastra o webhook na Resgata, verifica a assinatura `X-Resgata-Signature` de cada entrega e remove o webhook quando o fluxo é desativado. O n8n precisa estar acessível pela internet em `https`.

## Limites

- 120 requisições por minuto por token.
- Até 25 webhooks por conexão.

## Fluxos sem o nó

A pasta [`examples/`](examples/) tem três fluxos: planilha para uma campanha (com este nó) e dois que usam só nós nativos do n8n, verificação de assinatura do webhook e envio de modelo para um lead de formulário.

## Documentação

Guia completo, planilha para campanha, eventos e problemas comuns: [GUIA.md](GUIA.md). Referência da API: [portal de desenvolvedores](https://developers.resgatafacil.com/documentacao).

## Desenvolvimento

```sh
npm install
npm run build
npm run lint
npm test
npm run dev
```

## Licença

[MIT](LICENSE.md)
