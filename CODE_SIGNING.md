# Política de assinatura de código

Free code signing provided by SignPath.io, certificate by SignPath Foundation

O Grifo Quest é software livre ([AGPL-3.0](LICENSE)). Os instaladores oficiais para Windows são
assinados pela [SignPath Foundation](https://signpath.org) a partir deste repositório público,
pelo GitHub Actions. Esta página diz o que é assinado, por quem e como.

## Papéis

| Papel | Quem |
|---|---|
| Autor (commits) | Alberto Guth ([@asguth](https://github.com/asguth)) |
| Revisor (revisa todo código que entra no `main`) | Alberto Guth ([@asguth](https://github.com/asguth)) |
| Aprovador (aprova cada pedido de assinatura na SignPath) | Alberto Guth ([@asguth](https://github.com/asguth)) |

Contribuições externas de código ainda não são aceitas ([CONTRIBUTING.md](CONTRIBUTING.md)).
Quando forem, todo PR passa por revisão antes do merge.

## O que é assinado

Só o que o workflow [`release.yml`](.github/workflows/release.yml) compila deste repositório
público, a partir de uma tag `vX.Y.Z`:

- `grifo-quest.exe`, o executável do app;
- `grifo-quest-mcp.exe`, o servidor MCP que vai dentro do instalador (código em `mcp-server/`);
- `Grifo-Quest_X.Y.Z_x64-setup.exe`, o instalador NSIS.

Nenhum binário é assinado fora do GitHub Actions nem a partir de outro repositório. Os builds
locais de emergência (`node scripts/release.mjs … --local`) não passam pela SignPath e saem sem
essa assinatura.

## O que não é assinado

- O servidor do Grifo Quest Cloud (`grifo-cloud`): é proprietário, roda no Supabase e não faz
  parte deste projeto nem do instalador.
- Programas de terceiros que o app baixa sob demanda, da fonte oficial de cada um, quando a
  pessoa pede em Config → Integrações: Ollama, whisper.cpp (e o modelo de voz), Codex CLI e
  Claude Code CLI. Cada um segue a própria assinatura e licença.
- Forks: não recebem a assinatura nem o `cloud.env`.

## Como um pedido de assinatura acontece

1. Uma tag `vX.Y.Z` é enviada ao GitHub (`node scripts/release.mjs`).
2. O workflow compila tudo numa máquina `windows-latest` limpa.
3. Os binários vão para a SignPath como artefato do workflow; o aprovador confere a versão, o
   commit e o workflow de origem e **aprova manualmente** cada pedido.
4. Só depois da assinatura o instalador recebe a assinatura do updater (`.sig`) e o
   `latest.json` é gerado com o hash do arquivo assinado. Só então a Release é criada.

## Segurança das contas

- MFA obrigatório nas contas do GitHub e da SignPath de quem tem papel acima.
- O token da SignPath e a chave do updater ficam em secrets do GitHub Actions, nunca no
  repositório.
- `CLOUD_PUBLISHABLE_KEY` é a chave **publicável** do Supabase. Ela é pública por natureza (vai
  dentro de todo instalador e só permite o que as regras de acesso do servidor, RLS, deixam). Fica
  em secret só para não ficar escrita no código; não é um segredo.

## Privacidade

O que o app envia e para quem está no [README](README.md#privacidade) e na política completa em
[grifoquest.com.br/privacidade](https://grifoquest.com.br/privacidade).
