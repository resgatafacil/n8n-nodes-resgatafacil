# n8n e a API da Plataforma Resgata Fácil

Guia para ligar o n8n à Resgata Fácil: enviar modelos de WhatsApp aprovados, criar públicos e campanhas, consultar relatórios e iniciar fluxos com os eventos da Resgata. Usa a mesma API da Plataforma e os mesmos webhooks dos parceiros, com a referência completa no [portal de desenvolvedores](https://developers.resgatafacil.com/documentacao).

O pacote é [`n8n-nodes-resgatafacil`](https://www.npmjs.com/package/n8n-nodes-resgatafacil), com o código neste repositório. Ele traz dois nós:

- **Resgata Fácil**: as ações (modelos, públicos, campanhas, envio para um contato, números, relatórios e conta).
- **Resgata Fácil Trigger**: inicia o fluxo quando a Resgata envia um evento (resposta de contato, entrega, leitura, campanha terminada, modelo aprovado…).

## Pré-requisitos

1. Workspace no **plano Pro** (ou liberado pela Resgata como parceiro).
2. A pessoa raiz ou um admin ativa a API em **Integração**, no menu do perfil do app, e aceita os Termos de Uso da API.
3. Na mesma tela, gere um token **Acesso completo** (`rf_live_conn_…`). O token aparece uma única vez: copie na hora.
   - Tokens **Somente leitura** servem para consultar (modelos, campanhas, relatórios), mas não criam públicos nem campanhas e não ativam o gatilho, que precisa da permissão `webhooks:write`.
   - Tokens de sandbox (`rf_test_conn_…`) usam o mesmo endereço e nada sai para o WhatsApp.
4. Para enviar, a conta oficial do WhatsApp Business da Meta precisa estar vinculada e pronta (veja Conta › Configuração da conexão) e precisa haver pelo menos um modelo aprovado.

## Instalação

### Nó da comunidade

No n8n: **Settings › Community Nodes › Install**, informe `n8n-nodes-resgatafacil` e confirme. No n8n Cloud o nó aparece depois que a n8n verifica o pacote; até lá, use os fluxos de exemplo abaixo.

### Sem o nó (n8n self-hosted)

A pasta [`examples/`](examples/) tem dois fluxos que só usam nós nativos do n8n. Importe pelo menu do fluxo (**Import from File**):

- `webhook-signature-check.json`: Webhook (corpo cru ligado, responde na hora) → Code que verifica `X-Resgata-Signature` → IF → "Processar evento". Cadastre a URL de produção do Webhook em **Integração › Webhook** no app da Resgata e guarde o segredo `whsec_…` na variável de ambiente `RESGATA_WEBHOOK_SECRET` do n8n. O Code usa o módulo `crypto` e lê `$env`, então o n8n precisa de `NODE_FUNCTION_ALLOW_BUILTIN=crypto` e `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`. Como o Webhook responde na hora, entregas com assinatura inválida também recebem `200`: o IF só descarta o evento.
- `lead-to-whatsapp-template.json`: Webhook que recebe um lead (`{ "name", "phone" }`) → HTTP Request `POST /audiences` → HTTP Request `POST /campaigns`. Crie uma credencial **Header Auth** com nome `Authorization` e valor `Bearer rf_live_conn_…`, escolha-a nos dois HTTP Request e troque `tpl_SEU_MODELO` pelo id de um modelo aprovado (`GET /templates?status=approved`).

## Credencial

Crie uma credencial **Resgata Fácil API**:

| Campo | |
|---|---|
| Token da API | O token `rf_live_conn_…` (ou `rf_test_conn_…`) gerado em Integração |
| URL base | `https://app.resgatafacil.com/api/platform/v1`. Só mude se a equipe da Resgata pedir |

O n8n testa a credencial com `GET /ping`. Cada requisição leva `Authorization: Bearer <token>`.

## Ações (nó Resgata Fácil)

As operações de lista têm **Return All** (segue `meta.next_cursor` até o fim) e **Limit**. Os erros da API aparecem com a mensagem em português, o código (`error.type`) e o ID da requisição (`req_…`), que você informa ao suporte.

### Mensagem

**Enviar modelo para contato**: o jeito mais curto de mandar um modelo aprovado para uma pessoa. O nó cria um público com esse contato (`POST /audiences`) e uma campanha com o modelo escolhido (`POST /campaigns`) e devolve a campanha.

| Campo | |
|---|---|
| Número que envia | Um número da Meta oficial do Workspace. Cada número tem os próprios modelos |
| Telefone | Celular brasileiro em qualquer formato comum |
| Nome do contato | Opcional. Preenche `@nome` |
| Modelo | Lista os modelos `approved` e `reinstated` do número que envia |
| Variáveis do modelo | Um valor por `{{n}}` do corpo. `@nome` usa o nome do contato; o resto vai como está |
| Opções | Nome da campanha e do público (padrão `n8n: envio para <telefone>`) |

O envio sai pelo número escolhido (`number_id` em `POST /campaigns`). As duas chamadas levam um `Idempotency-Key` formado pelo id da execução, o nó e o item, então repetir a mesma execução não cria um segundo envio. Não existe envio avulso fora de campanha.

### Modelo

- **Buscar**: `GET /templates/{id}`.
- **Listar**: `GET /templates`, com filtros de status, categoria, idioma e parte do nome.

Nas duas, o campo **Número** escolhe de qual número são os modelos (`number_id`): cada número tem os próprios, mesmo quando o nome se repete. Vazio usa o número padrão da conta.

### Público

- **Criar**: `POST /audiences`. Três jeitos de informar os contatos:
  - **Um contato por item** (padrão): cada item que chega no nó vira um contato, e o nó cria **um único público** com todos eles. É o modo para planilhas e listas de CRM. Mapeie Telefone, Nome do contato e as Variáveis do contato (a primeira é `@variavel_1`) a partir das colunas. Itens sem telefone são pulados e contados em `skipped_items`. Listas acima de 5.000 contatos são enviadas em lotes ao mesmo público (`POST /audiences/{id}/contacts`). O nó devolve um item só, com o público.
  - **Campos**: contatos digitados no próprio nó (telefone, nome e variáveis, uma por linha).
  - **JSON**: a lista no formato da API (`[{ "phone", "name", "variables" }]`).

  A resposta mostra quantos contatos foram aceitos e os recusados por motivo (`rejections`: inválido, duplicado, opt-out…).
- **Buscar**: `GET /audiences/{id}`.
- **Listar**: `GET /audiences` (os públicos criados por este token).

### Planilha (Excel ou CSV) para campanha

O fluxo [`examples/spreadsheet-to-campaign.json`](examples/spreadsheet-to-campaign.json) faz isso com o nó:

1. **Form Trigger** com um campo de arquivo chamado `planilha` (ou Google Drive, e-mail, FTP: qualquer nó que traga o arquivo).
2. **Extract from File** na operação **XLSX** (ou **CSV**), lendo o campo binário `planilha`. Cada linha vira um item, com os nomes da primeira linha da planilha como campos (`telefone`, `nome`…).
3. **Resgata Fácil › Público › Criar** em **Um contato por item**: Telefone `{{ $json.telefone }}`, Nome do contato `{{ $json.nome }}` e, se o modelo usar outras colunas, uma Variável do contato para cada uma (`{{ $json.plano }}` vira `@variavel_1`).
4. **Resgata Fácil › Campanha › Criar** com o número que envia, ID do público `{{ $json.id }}`, o modelo e as variáveis do modelo (`{{1}}` = `@nome`, `{{2}}` = `@variavel_1`…).

Sai **uma** campanha com todas as linhas. Não use **Mensagem › Enviar modelo para contato** para uma planilha: ele cria uma campanha por linha, e as campanhas do mesmo número entram numa fila, uma de cada vez.

Os telefones podem vir em qualquer formato comum, com ou sem DDI e como número ou texto. A Resgata descarta os inválidos, os repetidos e os que pediram para sair da lista, e conta cada motivo em `rejections`. Se a planilha tiver os nomes das colunas em outra linha que não a primeira, ajuste em **Extract from File › Options › Header Row**.

### Campanha

- **Criar**: `POST /campaigns` com o número que envia, nome, modelo (da lista de modelos desse número), ID do público, variáveis e as opções agendar para, enviar até, limite diário de envios e limite de contatos.
- **Buscar**: `GET /campaigns/{id}`, qualquer campanha do Workspace.
- **Listar**: `GET /campaigns` (as campanhas criadas por este token), com filtro por nome.
- **Pausar** e **Retomar**: `POST /campaigns/{id}/pause` e `/resume`, com as mesmas travas do botão do app.

### Número

- **Listar**: `GET /numbers`.
- **Listar etiquetas** e **Listar contatos**: `GET /numbers/{id}/tags` e `GET /numbers/{id}/contacts`, só para números conectados por QR code. Os contatos podem ser filtrados por etiqueta e por busca.

### Relatório

- **Relatório da campanha**: `GET /reports/campaigns/{id}`, com a mensagem enviada, a linha do tempo, as falhas por motivo e os números por dia.
- **Relatórios de campanhas**: `GET /reports/campaigns`, todas as campanhas do Workspace (do app e da API), com filtro "criadas desde".

### Conta

- **Configuração da conexão**: `GET /connection/setup`, o checklist da conta oficial da Meta (`ready` e `steps`).
- **Dados do Workspace**: `GET /workspace`, plano, saldo de envios do mês e vagas de número.
- **Limites**: `GET /limits`, limites de disparo e recursos do plano.

## Gatilho (nó Resgata Fácil Trigger)

Escolha os eventos e ative o fluxo. O gatilho:

1. Cadastra um endpoint de webhook na sua conexão (`POST /webhook-endpoints`) com a URL do n8n, os eventos marcados e a descrição `n8n: <nome do fluxo>`, e guarda o id e o segredo no próprio fluxo.
2. Confere a assinatura de cada entrega (`X-Resgata-Signature`, HMAC-SHA256, tolerância de 300 segundos, aceita qualquer `v1` durante a troca de segredo). Entrega com assinatura inválida recebe `401` e não inicia o fluxo.
3. Responde `200` na hora e entrega o evento ao fluxo: o envelope completo (`id`, `type`, `created`, `environment`, `connection`, `data`) ou, com **Simplificar**, o `data` mais `id`, `type` e `created`.
4. Remove o endpoint quando o fluxo é desativado.

Ao reativar, o gatilho confere se o endpoint guardado ainda existe, está ativo e tem a mesma URL e os mesmos eventos. Se não, apaga o antigo (e qualquer outro endpoint com a mesma URL, cujo segredo não dá para recuperar, como num fluxo importado) e cria um novo. Desativar e ativar o fluxo de novo resolve um endpoint desativado.

O n8n precisa estar acessível pela internet em `https` (no self-hosted, configure `WEBHOOK_URL`). Eventos não marcados são ignorados, inclusive o `ping`, que só inicia o fluxo quando marcado.

### Eventos

| Evento | Quando |
|---|---|
| `chat.message_received` | Chegou uma mensagem de um contato em qualquer número do Workspace, mesmo fora de campanha (padrão do gatilho). Traz `message.from`, `message.from_name`, `message.text` e o `number` que recebeu. Grupos e mensagens enviadas pelo próprio número ficam de fora; `from` vem `null` quando o WhatsApp esconde o número do contato |
| `message.received` | Um contato respondeu a uma campanha |
| `message.sent`, `message.delivered`, `message.read`, `message.failed` | Andamento de cada mensagem de campanha |
| `contact.opted_out` | Um contato pediu para sair da lista |
| `campaign.started`, `campaign.paused`, `campaign.finished`, `campaign.failed` | Andamento das campanhas, inclusive as criadas no app |
| `template.approved`, `template.rejected`, `template.status_changed` | A Meta mudou o status de um modelo |
| `number.connected`, `number.disconnected` | Um número do Workspace conectou ou caiu |
| `connection.created`, `connection.revoked` | A conexão foi criada ou a API foi desativada |
| `ping` | Teste |

O formato de cada evento está no catálogo de eventos do [portal de desenvolvedores](https://developers.resgatafacil.com/documentacao). A entrega é pelo menos uma vez e sem ordem garantida: se o fluxo grava algo, deduplique pelo `id` do evento.

## Limites

- 120 requisições por minuto por token. Listas grandes com Return All contam uma requisição por página.
- Até 25 endpoints de webhook por conexão (cada fluxo ativo com o gatilho usa um).
- Envio só por campanha, com modelo aprovado na Meta oficial. Valem as mesmas regras das campanhas criadas no app, inclusive o plano e as listas de opt-out.
- Até 5.000 contatos por requisição de público (200 no sandbox). Em **Um contato por item**, o nó divide listas maiores em lotes ao mesmo público. Um público usado em campanha não recebe mais contatos.

## Problemas comuns

| Sintoma | O que fazer |
|---|---|
| `401` / "Token da Resgata Fácil inválido ou revogado" | O token foi revogado, a API foi desativada ou o token foi copiado pela metade. Gere outro em Integração e atualize a credencial |
| `403` com `permission_error` | O token não tem a permissão da operação (o campo `scope` diz qual). Tokens Somente leitura não criam públicos, campanhas nem webhooks: use um token Acesso completo |
| `403` em qualquer rota | O Workspace saiu do plano Pro. Volte ao Pro ou peça a liberação de parceiro |
| Gatilho não ativa: `422 invalid_url` | A URL do webhook do n8n não é `https` público (por exemplo, `localhost`). Configure `WEBHOOK_URL` com o endereço público do n8n |
| Gatilho não ativa: `409 webhook_endpoint_limit` | A conexão já tem 25 endpoints. Desative os fluxos com o gatilho que não usa mais: cada desativação remove o endpoint dele |
| O fluxo parou de receber eventos | Depois de 10 entregas abandonadas seguidas, a Resgata desativa o endpoint (e avisa por notificação no app). Corrija o n8n e desative e ative o fluxo: o gatilho cria um endpoint novo |
| `409 meta_not_ready` ou `no_slot_available` ao enviar | A conta da Meta não está pronta ou não tem vaga de número. Veja Conta › Configuração da conexão |
| `409 template_not_approved` | O modelo ainda não foi aprovado ou foi pausado pela Meta |
| `409 audience_in_use` | O público já foi usado em uma campanha. Crie um público novo para a nova lista |
| Saiu uma campanha por linha da planilha | O nó de público estava em **Campos** com expressões, ou o envio foi por **Enviar modelo para contato**. Use **Público › Criar** em **Um contato por item** |
| `429` | Limite de 120 requisições por minuto. Diminua o ritmo ou use Limit em vez de Return All |
