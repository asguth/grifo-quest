# Auditoria de segurança e LGPD — Grifo Quest

Data: 2026-12-06 · Escopo: app `Grifo-Quest` (Tauri 2 + React, branch `feat/monetizacao`, com as mudanças
não commitadas) e servidor `grifo-cloud` (migrações, RLS, Edge Functions `ai`, `checkout`, `mp-webhook`,
`cancel`, `backup-retention`, `scripts/mp-segredos.ps1`, também com as mudanças não commitadas).

Método: checklists das skills de [goul4rt/lgpd-skills](https://github.com/goul4rt/lgpd-skills)
(mapeamento de dados, base legal, encarregado, direitos do titular, retenção e exclusão, fornecedores e
transferência internacional, criptografia, logs, incidentes, ECA Digital, retrofit de legado). Nenhum
script do repositório foi executado. Leitura do código dos dois repositórios e consultas **só leitura**
ao banco de produção (`icrxzxulueekcsumbuhj`): RLS e privilégios de cada tabela, privilégios de execução
de cada função, políticas, colunas visíveis e buckets.

> Isto é revisão técnica, não parecer jurídico. Os itens marcados **[validação externa]** dependem de
> contrato, painel ou decisão que o código não mostra (DPA, região, configuração do Auth, advogado).

Estado no dia da auditoria: 1 conta em `auth.users` (produção ainda sem usuários reais), Mercado Pago
recém-configurado com a conta real.

> **Atualização 2026-12-06:** as correções feitas e o que falta estão em
> [Resolução](#resolução-2026-12-06), no fim.

## Resumo

| Prioridade | Qtde | Itens |
|---|---|---|
| Crítico | 0 | nenhuma falha que exponha dado de terceiros sem login ou permita fraude direta |
| Alto | 5 | A1 exclusão de conta · A2 Gemini gratuito · A3 mural legível por qualquer conta · A4 segredos vazados/troca para produção · A5 WebView sem CSP com SDK de terceiro |
| Médio | 10 | M1–M10 |
| Baixo | 10 | B1–B10 |

Antes do deploy com cobrança, eu faria pelo menos: **A4** (operacional, minutos), **A3** e **M2** (uma
migração), **A2** (decisão: opt-in ou nível pago) e um caminho mínimo para **A1** (pedido por e-mail
documentado + função de exclusão que preserve o registro fiscal).

---

## Alto

### A1. Não existe exclusão de conta, e a exclusão "crua" apagaria o registro fiscal
- **Onde:** nenhuma função/tela de exclusão nos dois repositórios (busca por `delete_account`,
  `deleteUser`, "excluir conta"). A política promete: `docs/legal/privacidade.md:72-74` ("Ao excluir a
  conta, apagamos em até 30 dias, salvo o que a lei obrigar a guardar"; pagamentos por 5 anos).
  `grifo-cloud/supabase/migrations/20261127001000_payments.sql:20` — `payments.user_id ... on delete cascade`
  (idem `coin_ledger`, `ai_usage`: `20261127000000_monetization.sql:115,218`).
- **Risco:** art. 18, VI (eliminação) e art. 16 (término do tratamento) sem mecanismo; o pedido só pode
  ser atendido à mão pelo painel do Supabase, e apagar o usuário no painel **apaga em cascata os
  pagamentos**, contrariando a própria política (guarda fiscal, CTN art. 173) e a prova de cobrança em
  caso de disputa (CDC). Fotos no bucket público `media` e arquivos de backup não seguem a cascata (o
  backup acaba apagado pelo job de retenção; as fotos ficam para sempre).
- **Correção:** função `delete_my_account()` (Edge Function com a service role, Bearer da pessoa,
  confirmação no app) que: cancela a recorrência no MP (reusar `cancel`); apaga Storage (`backups/<uid>/`,
  `media/avatars/<uid>/`); apaga perfil, comunidade, mensagens, `account_private`; **antes** de apagar
  `auth.users`, troca `payments.user_id` por nulo (ou move para uma tabela `payments_archive` com
  `user_hash`, valor, data, plano) — trocar o FK para `on delete set null`. Registrar o pedido (data, quem,
  o que foi apagado) num log de DSAR. Até existir, documentar o fluxo manual (e-mail → script que faz o
  mesmo) e não usar "Delete user" do painel.

### A2. IA na nuvem no nível gratuito do Gemini: o Google pode usar o conteúdo, com base legal frágil
- **Onde:** `grifo-cloud/supabase/functions/ai/providers/google.ts:55` (API `generativelanguage` com chave
  do nível gratuito); aviso em `docs/legal/privacidade.md:46-53`; base legal "Execução de contrato" em
  `privacidade.md:29`. Rota automática do app: `src-tauri/src/ai.rs:262` (`Provider::Grifo`) — no
  "Automático" a nuvem entra quando não há IA local/logada.
- **Risco:** no nível gratuito o Google trata o texto para fins próprios (melhorar produtos, revisão
  humana) — papel de **controlador independente**, não de operador. Execução de contrato não cobre esse
  compartilhamento; as dúvidas do tira-dúvidas e as falas transcritas da sala de aula são texto livre da
  pessoa e podem conter dado pessoal (até sensível). É também transferência internacional (EUA, sem
  adequação) sem cláusulas-padrão (Res. CD/ANPD 19/2024). O aviso existe, mas não há escolha: quem tem o
  plano e usa o "Automático" manda texto ao Google sem um ato afirmativo.
- **Correção (uma das duas):** (a) passar para o **nível pago** do Gemini (os termos pagos tratam o Google
  como operador e não usam os dados para treino) e atualizar a política; ou (b) manter o gratuito com
  **consentimento específico e destacado** (art. 8º, §4º; art. 33, VIII) antes do primeiro pedido à nuvem,
  registrado com versão e data, revogável em Config → IA, e **nunca** escolher a nuvem pelo "Automático"
  sem esse consentimento. Nos dois casos, registrar o fornecedor (DPA/termos aceitos) **[validação externa]**.

### A3. Mural, comentários, fórum e recados são legíveis por qualquer conta, ignorando amigos e bloqueios
- **Onde:** políticas SELECT no banco de produção (conferidas hoje): `feed_items` "mural visível",
  `feed_comments`, `feathers`, `topics`, `posts`, `scraps` = `community_member()` apenas.
  Origem: `grifo-cloud/supabase/migrations/20261125000300_feed.sql:315,324,331`
  (+ `20261130000000_open_beta.sql`, que trocou `subscribed()` por `community_member()`). O próprio
  esquema diz que post sem comunidade é "só no dos amigos" (`20261125000300_feed.sql:64`), e o
  `home_feed` filtra por amigos e bloqueios (`:128-144`), mas o filtro está só na função, não no RLS.
- **Risco:** qualquer pessoa que crie uma conta (cadastro livre, idade autodeclarada) lê pela API do
  PostgREST, com a chave publicável que está dentro do app, **todas** as publicações e atividades de
  estudo de todo mundo, inclusive de quem a bloqueou. Expectativa de privacidade quebrada (art. 6º, I e
  III; art. 46) — vazamento de conteúdo que a pessoa achou que era só para amigos.
- **Correção:** levar o filtro para o RLS: `feed_items` visível se autor = eu, ou amizade aceita, ou
  `community_id` não nulo e (comunidade aberta ou `is_member`), e nunca se o autor me bloqueou
  (`not blocked_by(author_id)`); `feed_comments`/`feathers` herdam do item (`exists` no item visível).
  Teste SQL em `grifo-cloud/tests/sql` com três contas (amigo, estranho, bloqueado).

### A4. Segredos expostos no chat e troca para produção
- **Onde:** nota da sessão de testes do Mercado Pago (pasta de notas compartilhada) e o chat em que a
  **senha da conta compradora de teste** e a **assinatura secreta do webhook de teste** apareceram.
  Segredos no Supabase: `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `MP_PUBLIC_KEY`, `CHECKOUT_BACK_URL`
  (`grifo-cloud/supabase/functions/checkout/index.ts:2,15-17`, `mp-webhook/index.ts:2,15`).
- **Risco:** a assinatura secreta permite forjar avisos que passam pelo HMAC
  (`_shared/billing.ts:151-171`); o webhook sempre reconsulta a API do MP, então o estrago direto é
  pequeno, mas um segredo vazado não deve ficar em uso. A conta de teste não tem dinheiro real, mas a
  senha deve ser trocada. O risco maior é ir para produção com o token/segredo/chave da aplicação de
  teste ainda gravados.
- **Correção:** trocar a senha do comprador de teste; **regenerar** a assinatura secreta no painel do MP;
  gravar os três valores da aplicação **de produção** (conta real) com `scripts/mp-segredos.ps1` e
  configurar o webhook de produção nessa aplicação; conferir depois com uma cobrança real pequena e o
  `payment_events`. Nunca colar segredos no chat (o script já lê com `-AsSecureString`, `mp-segredos.ps1:12-15`).

### A5. WebView sem CSP e SDK do Mercado Pago rodando no contexto com acesso ao IPC do Tauri
- **Onde:** `src-tauri/tauri.conf.json:43` (`"csp": null`); `src/features/settings/CardCheckout.tsx:36,41-54`
  injeta `https://sdk.mercadopago.com/js/v2` na janela principal; `src-tauri/src/commands/account.rs:50`
  (`account_access`) devolve o token da sessão ao front.
- **Risco:** todo script da janela principal pode chamar qualquer comando do app (ler o banco de estudos,
  pegar o token da conta, abrir links, apagar dados). O SDK do MP é confiável, mas é código de terceiro
  carregado da rede a cada abertura, que por sua vez carrega outros scripts/iframes; um comprometimento
  da CDN ou um XSS futuro em qualquer tela vira controle total do app. Sem CSP não há segunda barreira.
- **Correção:** abrir o formulário de cartão numa **janela/webview própria** (label `checkout`) sem
  capacidades no `capabilities/default.json` e sem IPC, que só devolve o token ao app por um canal mínimo
  (evento) — ou, no mínimo, definir uma CSP (`default-src 'self'; script-src 'self' https://sdk.mercadopago.com https://*.mercadopago.com https://*.mlstatic.com; frame-src https://*.mercadopago.com https://*.mercadolibre.com; connect-src 'self' ipc: http://ipc.localhost https://*.supabase.co https://api.mercadopago.com ...; img-src 'self' data: https:`) e testar o Brick com ela. Hoje a superfície de XSS é pequena (o
  Markdown do tira-dúvidas escapa HTML, `src/features/study/lite-markdown.ts:6`; materiais em iframe
  `sandbox=""`), o que torna a CSP barata de adotar agora.

---

## Médio

### M1. O perfil entrega à comunidade colunas que a pessoa escolheu esconder
- **Onde:** `profiles` com SELECT em todas as colunas para `authenticated` (conferido no banco): inclui
  `exam_name`/`exam_date` mesmo com `share_exam = false` (`20261125000300_feed.sql:12-16`), `level`/`xp`/
  `streak` mesmo com `show_stats = false` (`20261125000000_community.sql:58-61`), `last_seen_at`
  (`20261127000000_monetization.sql:88`), `terms_version`, `terms_accepted_at`, `fundador`.
- **Risco:** a escolha de privacidade só vale na tela; pela API qualquer conta vê a prova e a data da
  prova de todo mundo e quando cada um entrou pela última vez. A política diz que o último acesso serve
  para "medir retenção de forma agregada" (`privacidade.md:31`) — expô-lo a terceiros é outra finalidade
  (art. 6º, I e III).
- **Correção:** revogar o SELECT dessas colunas e expor uma view `public_profiles` (`security_invoker`)
  que zera `exam_*` sem `share_exam`, números sem `show_stats`, e não traz `last_seen_at`/`terms_*`; o
  dono lê o próprio perfil por função (`my_profile()`).

### M2. `notify()` pode ser chamada por qualquer conta: notificações falsas em nome de outra pessoa
- **Onde:** `20261125000300_feed.sql:166-172` (`security definer`, recebe `recipient`, `actor`, `what`,
  `ref`). A migração revoga de `anon, public`, mas o padrão do Supabase dá EXECUTE direto a
  `authenticated`: no banco, `has_function_privilege('authenticated', notify)` = **true**.
- **Risco:** `rpc/notify` cria para qualquer pessoa uma notificação "Fulano pediu amizade/comentou" com
  qualquer autor — assédio, golpe, spam sem limite (não passa pelo `rate_limit`).
- **Correção:** `revoke execute on function public.notify(uuid, uuid, text, uuid) from authenticated;`
  (os gatilhos rodam como dono e continuam funcionando). Vale uma varredura: toda função auxiliar
  `security definer` criada depois de `20261125000000_community.sql:345` herda EXECUTE para
  `authenticated`; acrescentar no fim de cada migração um teste/consulta que liste funções `prosecdef`
  executáveis por `authenticated`/`anon` e compare com uma lista permitida.

### M3. Prazos de retenção prometidos ou necessários sem job que os cumpra
- **Onde:** `privacidade.md:75` promete 2 anos para o uso da IA, mas não há rotina que apague
  `ai_usage`; sem prazo nenhum: `payment_events` (`20261127001000_payments.sql:31`), `cancel_reasons`
  com texto livre de até 1000 caracteres (`20261127000800_admin_metrics.sql:18`,
  `cancel/handler.ts:19,36`), `feedback` (`20261126000000_admin_feedback_mods.sql:51`), `reports`
  (`20261125000000_community.sql:315`), `announcement_views` (com id de aparelho de quem não tem conta),
  `waitlist`. Já bom: respostas da IA apagadas em 1 dia (`monetization.sql:461`) e backups em 30 dias.
- **Risco:** art. 15/16 (término do tratamento) e art. 6º, III; a promessa escrita não é cumprida.
- **Correção:** um `pg_cron` diário `retention_sweep()`: `ai_usage` > 2 anos (ou agregar e apagar o
  detalhe), `payment_events` > 1 ano, `cancel_reasons.texto` anonimizado após 1 ano, `feedback`/`reports`
  resolvidos > 1 ano, `announcement_views` > 6 meses, `waitlist` quando a pessoa criar conta ou após 1
  ano. Documentar a tabela de prazos na política.

### M4. Direitos do titular sem caminho no produto (acesso, portabilidade, correção)
- **Onde:** não há exportação dos dados da nuvem (perfil, publicações, mensagens, pagamentos, uso da
  IA, moedas); celular e nascimento só mudam reabrindo `complete_signup`
  (`20261130000200_signup_details.sql:49-87`), sem tela; troca de e-mail não existe no app. Política
  promete resposta em 2 dias úteis (`privacidade.md:83`).
- **Risco:** art. 18, II, III e V e art. 19 (declaração completa em até 15 dias) atendidos só à mão, sem
  registro do pedido.
- **Correção:** Config → Conta → "Baixar meus dados" (Edge Function que monta um JSON/ZIP com tudo que
  tem `user_id` da pessoa + metadados dos backups); "Editar celular/nascimento"; registro de pedidos
  DSAR (data, tipo, resposta). O banco local já é portátil (backup em arquivo) — dizer isso na política.

### M5. Cadastro sem confirmação de e-mail
- **Onde:** `src-tauri/src/account.rs:390-392` ("Confirm email" do Supabase desligado, conforme o
  CLAUDE.md).
- **Risco:** qualquer pessoa cria conta com o e-mail de outra; esse e-mail vai como `payer_email` ao
  Mercado Pago (`_shared/billing.ts:73,87`) e recebe avisos da conta. É tratamento de dado de terceiro
  sem base e abre porta a fraude (conta em nome alheio, mensagens na comunidade).
- **Correção:** confirmar o e-mail antes de liberar comunidade, teste grátis e pagamento (o código de 6
  dígitos já existe no Rust: `send_code`/`verify`, `account.rs:377-390`), ou ligar "Confirm email" com o
  template de código. Ligar também a proteção contra senhas vazadas do Supabase Auth **[validação externa]**.

### M6. Conta de administrador sem segundo fator
- **Onde:** `20261126000000_admin_feedback_mods.sql:14-17` (`is_admin()` só confere a tabela `admins`);
  `admin_users` devolve o e-mail de todas as contas (`20261204000100_admin_users.sql:244,277`);
  admin lê `coin_ledger`, `payments`, `ai_usage`, `cancel_reasons`, `feedback`.
- **Risco:** a senha (ou a conta Google) do admin é a chave de todos os e-mails e pagamentos.
- **Correção:** MFA (TOTP) no Supabase Auth para a conta admin e `is_admin()` exigir
  `(auth.jwt() ->> 'aal') = 'aal2'`. Registrar acessos do admin a dados de terceiros (tabela append-only).

### M7. Checkout sem limite de tentativas de cartão
- **Onde:** `grifo-cloud/supabase/functions/checkout/handler.ts:59-69` — cada `card_token_id` vira uma
  chamada `POST /preapproval` sem limite por conta.
- **Risco:** "teste de cartão" (fraudador valida cartões roubados contra a sua conta do MP) — gera
  chargeback, bloqueio da conta no MP e cobranças indevidas de terceiros.
- **Correção:** limite no banco (ex.: 5 tentativas de cartão por conta por hora, 10 por dia; reusar o
  padrão de `ai_rate_hit`) e exigir cadastro completo e e-mail confirmado (M5) antes do checkout.

### M8. Transferência internacional e fornecedores sem registro
- **Onde:** `privacidade.md:40` ("[REVISAR: região do projeto]"), `:55-56` ("[REVISAR]").
- **Risco:** art. 33 e Res. CD/ANPD 19/2024: Supabase (região a confirmar), Google (login e Gemini, EUA)
  precisam de mecanismo de transferência e de DPA aceito. Mercado Pago é **controlador independente** dos
  dados do cartão, não operador — a política deve dizer isso. Brevo está listado mas ainda não é usado.
- **Correção:** **[validação externa]** confirmar a região do projeto Supabase e aceitar o DPA dele;
  guardar o DPA/termos do Google Cloud (pago) e as cláusulas-padrão; uma ficha por fornecedor
  (papel, dados, região, mecanismo, revisão) em `docs/legal/fornecedores.md` ou no repositório privado.

### M9. Idade só autodeclarada num produto com rede social e IA generativa
- **Onde:** `20261130000200_signup_details.sql:23-26,60-62` (`is_adult` sobre data digitada).
- **Risco:** a Lei 15.211/2025 (ECA Digital) trata redes sociais e IA generativa como produtos de
  provável acesso por adolescentes; autodeclaração não afasta a lei. Concursos com idade mínima de 16–17
  anos (escolas militares) tornam o público adolescente plausível.
- **Correção:** **[validação externa]** decisão jurídica sobre enquadramento; no mínimo, canal de
  denúncia de conta de menor, remoção documentada (a política já promete, `privacidade.md:94-96`), e
  nenhum perfilamento/publicidade (já não há).

### M10. Documentação obrigatória ou esperada ainda não existe
- **O quê:** registro das operações (art. 37 — modelo simplificado de agente de pequeno porte serve),
  plano de resposta a incidentes (Res. 15/2024: comunicar ANPD e titulares em 3 dias úteis, 6 para
  pequeno porte; registro interno por 5 anos), relatório de impacto (RIPD) recomendado para IA na nuvem +
  comunidade, LIA para os itens em "legítimo interesse" (`privacidade.md:26,28,31,32`), dados do
  controlador (`privacidade.md:10-12`: CNPJ/endereço) e confirmação de que `contato@grifoquest.com.br`
  recebe e-mail.
- **Correção:** criar `docs/legal/` privados (ou no `grifo-cloud`): `ropa.md`, `incidentes.md`
  (runbook + log), `lia-*.md`; posso gerar os modelos a partir deste mapeamento.

---

## Baixo

- **B1. Sem conta, algo sai do PC.** `src/app/Announcement.tsx:18,78` envia um id de aparelho a
  `announcement_seen` mesmo sem login (`20261130000200_signup_details.sql:145-165`), e `offer`/
  `announcements` chamam o Supabase (IP nos logs). A política diz "Sem conta, nada sai do seu PC"
  (`privacidade.md:16`). Correção: contar visto só com conta, ou ajustar a frase ("o app busca avisos e
  preços; sem conta, conta só um identificador aleatório do aparelho").
- **B2. Enumeração de @ sem login.** `handle_available` liberada a `anon`
  (`20261130000200_signup_details.sql:92`). Aceitável (os @ são públicos na comunidade); se quiser,
  exigir login ou limitar por IP.
- **B3. `waitlist` aceita inserção anônima sem limite** (`20261127000000_monetization.sql:577-578`) e sem
  registro de consentimento/origem. Limitar e apagar (M3).
- **B4. Bucket `media` é público.** Foto e capa abrem por URL sem login (caminho com o UUID da pessoa).
  Aceitável para foto de perfil; documentar na política e apagar na exclusão de conta (A1).
- **B5. `billing_payment` não confere o valor pago contra o preço do plano**
  (`20261127001000_payments.sql:84-140`). O `external_reference` só é criado pelo servidor, então é
  defesa em profundidade: recusar `approved` com `amount_cents` menor que `plans.preco_centavos`.
- **B6. Deduplicação do webhook usa `body.id`, que não é coberto pela assinatura**
  (`mp-webhook/handler.ts:36`), e o HMAC não cobre o tópico. Impacto baixo porque tudo é reconsultado na
  API e as funções são idempotentes; preferir `x-request-id` + `data.id` como chave.
- **B7. Logs das Edge Functions** gravam até 300 caracteres da resposta do MP/Google
  (`_shared/billing.ts:57`, `ai/handler.ts:213`) e o `user_id` em falhas da retenção
  (`backup-retention/handler.ts:51`). Sem e-mail, cartão ou prompt: risco baixo; evitar ampliar.
- **B8. Backup na nuvem sem criptografia do lado do cliente** (`src-tauri/src/cloud_backup.rs:4`, banco
  inteiro, inclusive diário/anotações) e com o nome do PC (`cloud_backup.rs:124-125`). O Storage
  criptografa em repouso; opcional: senha de backup (AES-GCM no app) para quem quiser.
- **B9. CORS `*`** (`grifo-cloud/supabase/functions/_shared/cors.ts:6`). Correto como está (Bearer
  obrigatório, sem cookies, `userOf` em toda chamada); dá para restringir a
  `http://tauri.localhost` sem custo.
- **B10. Ajustes de texto na política:** Mercado Pago como controlador independente; logs de IP do
  Supabase Auth; motivo de cancelamento e pedidos de ajuda na tabela da seção 3; "dia, sem hora" do último
  acesso hoje é visível à comunidade (M1); prazos de M3; tirar Brevo até usar.

Observação fora do escopo de segurança: `set_member_role` ainda exige `subscribed()`
(`20261126000000_admin_feedback_mods.sql:86`), enquanto a comunidade do beta usa `community_member()` —
moderador sem plano não consegue nomear outro.

---

## O que já está bom

- **Segredos fora do repositório público.** Nenhuma chave, URL do projeto ou token no histórico do
  `Grifo-Quest` (varredura por `sb_secret_`, `sb_publishable_` real, `APP_USR-`, `AIza`, JWT e o id do
  projeto); `src-tauri/cloud.env` no `.gitignore`; o workflow de release recusa chave que não seja a
  publicável (`.github/workflows/release.yml:94`). O `grifo-cloud` também só tem chaves fictícias nos testes.
- **RLS ligado em todas as tabelas do `public`** (conferido no banco) e nada legível por `anon` além de
  `plans`, `ai_models` e avisos ativos. A view `coin_balance` usa `security_invoker`.
- **Funções de dinheiro fechadas:** `ai_reserve`, `ai_settle`, `billing_*`, `coin_*`, `grant_trial`,
  `founder_hold`, `backup_retention_*` sem EXECUTE para `anon` nem `authenticated`; todas as `security
  definer` têm `search_path = ''`.
- **Celular e nascimento separados** em `account_private`, só o dono lê, e fora da lista do admin
  (`20261204000100_admin_users.sql:223-224`).
- **Pagamento sem dado de cartão no Grifo:** Card Payment Brick tokeniza no MP; o servidor só aceita um
  token com formato validado (`checkout/handler.ts:36`) e o preço vem do banco, nunca do app.
- **Webhook robusto:** HMAC-SHA256 do `x-signature` com janela de 5 min e comparação em tempo constante
  (`_shared/billing.ts:151-171`); o corpo nunca é confiado (reconsulta na API); aplicação idempotente por
  id de evento e de pagamento; 500 só quando nada foi gravado.
- **Edge Functions autenticam em toda chamada** (`userOf` no Auth), com idempotência por UUID na IA e
  limites de tamanho/taxa/teto diário no banco.
- **IA: prompts não são guardados no servidor;** a resposta fica 1 dia e é apagada pelo cron
  (`monetization.sql:461`). Aviso claro do nível gratuito na política e em Config → IA.
- **Backup com regras no servidor:** só o dono lê, 50 MB, 6 arquivos, limites por dia, SHA-256 conferido
  na restauração, recusa de esquema mais novo, retenção de 30 dias automática via `pg_cron` com segredo
  no Vault.
- **Sessão e chaves de API no Cofre de Credenciais do Windows**, nunca no `grifo.db` (`account.rs:327-347`,
  `cloud.rs:68-92`) — por isso não vão no backup.
- **Login com Google por PKCE S256** e servidor de retorno só em `127.0.0.1`.
- **Sem telemetria, sem anúncios, sem SDK de analytics.** Logs do app só em stderr, sem dados pessoais.
- **Superfície de XSS pequena:** Markdown da IA escapa HTML antes de formatar; materiais em iframe
  `sandbox=""`; textos legais embutidos no app.
- **Termos versionados** (`current_terms_version()`), aceite gravado com data e exigido para a IA na nuvem.
- **Bloqueio 18+ no servidor** (`complete_signup`, `community_member()`, `start_trial()`), não só na tela.
- **`scripts/mp-segredos.ps1`** lê segredos sem eco, grava por arquivo temporário apagado no `finally` e
  pede confirmação antes de gravar token de conta real.

## Mapa resumido de dados (para o ROPA)

| Atividade | Dados | Onde | Terceiros | Prazo hoje |
|---|---|---|---|---|
| Estudos sem conta | tudo do app | só PC (`grifo.db`) | — | do usuário |
| Conta | e-mail, hash da senha, nome/foto do Google, IP (Auth) | Supabase | Google (login) | sem exclusão (A1) |
| Cadastro | @, nome, celular, nascimento | `profiles`, `account_private` | — | sem exclusão (A1) |
| Comunidade | perfil, fotos, publicações, mensagens, amizades | Supabase + bucket público | — | sem exclusão (A1) |
| Assinatura | plano, status, valores, ids do MP, motivo de cancelamento | `subscriptions`, `payments`, `cancel_reasons` | Mercado Pago (controlador) | indefinido (M3) |
| IA na nuvem | texto do pedido, uso (tokens, custo) | Edge Function → Gemini; `ai_usage` | Google (EUA, nível gratuito) | resposta 1 dia; uso sem rotina (M3) |
| Backup | banco inteiro + nome do PC | bucket `backups` | — | 30 dias após o fim do plano |
| Avisos | id da conta ou do aparelho | `announcement_views` | — | indefinido (M3) |
| Ajuda/denúncias | texto livre | `feedback`, `reports` | — | indefinido (M3) |

---

## Resolução (2026-12-06)

Código e banco mudaram; nada foi publicado (sem `db push`, sem deploy, sem release, sem commit).
Migrações novas no `grifo-cloud`: `20261206000000_lgpd_seguranca.sql` e `20261206000100_terms_v3.sql`.

| Item | Situação | Onde |
|---|---|---|
| A1 exclusão de conta | **Feito.** Edge Function `conta` (`excluir`): cancela a mensal no MP (se falhar, não apaga nada), apaga backups e fotos, `account_delete_prepare` solta os pagamentos (`payments.user_id` agora `on delete set null`) e registra o hash, apaga o usuário. Com 2FA exige aal2. Botão em Config → Conta → Meus dados (digitar EXCLUIR). | `conta/handler.ts`, `AccountSecurity.tsx` |
| A2 Gemini gratuito | **Feito (consentimento).** Ledger `consent_events`, `my_consents`/`set_consent`, `ai_consent_ok` checado na função `ai` (`consentimento_pendente`), janela de permissão e retirada em Config → IA. Chave `ia_exige_consentimento` em `ai_config` (desligar quando for para o nível pago). | `AiConsentHost.tsx`, `CloudAi.tsx` |
| A3 mural sem amizade/bloqueio | **Feito.** `feed_visible`/`blocked_between` nas políticas de `feed_items`, `feed_comments`, `feathers`; recados e depoimentos só entre as duas partes. | migração |
| A4 segredos | **Seu passo** (girar senha do comprador de teste e `MP_WEBHOOK_SECRET`). Registrado em `grifo-cloud/docs/lgpd/incidentes.md`. | — |
| A5 CSP | **Feito (mitigação).** CSP no `tauri.conf.json` (scripts só do app e do Mercado Pago, `object-src 'none'`, conexões só Supabase/MP/GitHub). O Brick continua na janela principal (isolar exigiria página hospedada). **Testar o checkout no build de release.** | `tauri.conf.json` |
| M1 perfil | **Feito.** Gatilho `profile_privacy` (prova e estatísticas só se ligadas); `last_seen_at` saiu do perfil para `account_activity` (sem acesso do cliente). | migração |
| M2 `notify` | **Feito.** EXECUTE revogado de `notify` e das funções de gatilho; teste com lista permitida das `security definer`. | migração, `lgpd.test.mjs` |
| M3 retenção | **Feito.** `retention_sweep()` diário (cron `grifo-retencao`), prazos na política. | migração |
| M4 direitos do titular | **Feito.** Baixar meus dados (`conta` → `exportar`, salva em Downloads), corrigir cadastro, excluir. | `AccountSecurity.tsx` |
| M5 confirmação de e-mail | **Feito no app** (passo do código + reenviar); **seu passo**: ligar "Confirm email" + SMTP do Brevo no Supabase. | `Account.tsx`, `account.rs` |
| M6 admin sem 2FA | **Feito.** TOTP (Google Authenticator etc.) para qualquer conta; `is_admin()` exige aal2; `MfaGate` pede o código ao entrar. | `account.rs`, `MfaGate.tsx` |
| M7 tentativas de cartão | **Feito.** `checkout_rate_hit` (5/h, 10/dia) → 429 `muitas_tentativas`. | `checkout/handler.ts` |
| M8 transferência/fornecedores | **Documentado** no ROPA; **seu passo**: aceitar os DPAs e confirmar a região. | `docs/lgpd/ropa.md` |
| M9 idade | **Decisão jurídica** (ECA Digital): hoje autodeclarada com 18+. | — |
| M10 documentação | **Feito (rascunhos).** ROPA, runbook de incidentes, LIAs. Faltam CNPJ/endereço. | `grifo-cloud/docs/lgpd/` |
| B1 aviso sem conta | **Feito.** Só conta com login; contagens `d:` apagadas. | `Announcement.tsx`, migração |
| B2 enumeração de @ | Mantido (os @ já são públicos). | — |
| B3 waitlist | **Feito.** Limite de 20/min + retenção. | migração |
| B4 bucket público | **Documentado** na política; apagado na exclusão. | `privacidade.md` |
| B5 valor do pagamento | **Feito.** `valor_divergente` se pago < esperado (preapproval ou preço do plano). | `mp-webhook/handler.ts` |
| B6 dedup do webhook | **Feito.** Chave `tópico:data.id:x-request-id`. | `mp-webhook/handler.ts` |
| B7 logs | Mantido (sem dado pessoal relevante). | — |
| B8 backup sem criptografia no cliente | Mantido como opcional (Storage já criptografa em repouso). | — |
| B9 CORS | **Feito.** Só as origens do app. | `_shared/cors.ts` |
| B10 política | **Feito.** Versão 2026-12-06 (termos e privacidade); o app pede o aceite de novo. | `docs/legal/` |
| E-mails transacionais | **Feito.** Brevo (`_shared/mail.ts`): fim da assinatura, backup apaga em 7 dias, renovação; `email_log` evita repetidos. | `backup-retention` |

Fora do escopo, ainda aberto: `set_member_role` exige `subscribed()` em vez de `community_member()`.

Testes: `cargo clippy` sem avisos, `cargo test` ok, `pnpm build` e `pnpm test` (102) ok, `grifo-cloud/tests`
111/111.

