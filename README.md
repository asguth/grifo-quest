<p align="center">
  <img src="docs/marca/grifinho.png" alt="Grifinho, o mascote do Grifo Quest" width="180">
</p>

<h1 align="center">Grifo Quest: seus estudos para concurso com cara de jogo</h1>

<p align="center">
  <b>App para Windows que organiza a preparação para concursos públicos: questões no estilo da
  sua banca geradas por IA, caderno de erros, flashcards, edital verticalizado, pomodoro, sala de
  aula em que você ensina e alunos virtuais perguntam, notícias e rastreador de concursos. Tudo no
  seu PC, com IA local (Ollama) e o Claude quando precisa de capricho.</b>
</p>

<p align="center">
  <a href="https://github.com/asguth/grifo-quest/releases/latest"><img alt="Versão" src="https://img.shields.io/github/v/release/asguth/grifo-quest?label=vers%C3%A3o&color=243B53"></a>
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-2F6B8A">
  <img alt="Tauri 2" src="https://img.shields.io/badge/Tauri-2-596579">
  <img alt="IA local" src="https://img.shields.io/badge/IA-local%20(Ollama)-237A57">
  <a href="LICENSE"><img alt="Licença: AGPL-3.0" src="https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0-2F6B8A"></a>
  <a href="https://buymeacoffee.com/asguth"><img alt="Buy Me a Coffee" src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-apoie-FFDD00?logo=buymeacoffee&logoColor=000"></a>
</p>

<p align="center">
  <a href="#instalação">Instalação</a> ·
  <a href="#o-que-ele-faz">O que ele faz</a> ·
  <a href="#ia-local-e-claude">IA</a> ·
  <a href="#o-claude-lê-seu-progresso-mcp">MCP</a> ·
  <a href="#privacidade">Privacidade</a> ·
  <a href="#limitações-e-responsabilidade">Limitações</a> ·
  <a href="#perguntas-frequentes">FAQ</a> ·
  <a href="#apoie-o-projeto">Apoie</a>
</p>

---

## O que é

Estudar para concurso é repetição: questões, revisão, erro, revisão de novo. O **Grifo Quest**
cuida da parte chata (o que estudar hoje, o que revisar, quanto falta do edital) e transforma o
resto num jogo aconchegante em pixel art, com XP, níveis, missões diárias e o **Grifinho** te
acompanhando.

- **Questões inéditas no estilo da sua banca** (Certo/Errado ou A–E), escritas pelo Grifo e
  guardadas num banco que cresce com você.
- **Sessão do dia montada pelos seus pontos fracos**: taxa de erro recente × peso da matéria ×
  esquecimento × erros vencidos.
- **Tudo no seu computador**: banco SQLite local, IA local grátis. A conta é opcional; sem ela,
  nada sai do seu PC e não há telemetria.
- **Atualiza sozinho**: o app procura versões novas ao abrir e a cada 6 horas, baixa em segundo
  plano e mostra o botão **Atualizar** no menu lateral. Um clique instala e reabre o app.

## Por dentro

<p align="center">
  <img src="docs/gifs/inicio.gif" alt="Início: Grifinho, nível, missões do dia e widgets" width="49%">
  <img src="docs/gifs/foco.gif" alt="Foco: pomodoro com anel em blocos de pixel e o mini-timer no menu" width="49%">
</p>
<p align="center">
  <img src="docs/gifs/mundo.gif" alt="Mundo: notícias de concursos em mosaico" width="49%">
  <img src="docs/gifs/temas.gif" alt="Trocando entre os 7 temas em Config, Aparência" width="49%">
</p>

<!-- Regravar: python scripts/gif.py gravar <pasta> <segundos> enquanto navega no app, depois
     python scripts/gif.py montar <pasta> docs/gifs/<nome>.gif [largura] [fps]. -->

## Instalação

1. Baixe **`Grifo Quest_x.y.z_x64-setup.exe`** em
   [Releases](https://github.com/asguth/grifo-quest/releases/latest) e rode. Não precisa de
   administrador: ele instala só para o seu usuário.
2. Na primeira abertura, um assistente pergunta seu nome, área, provas, rotina e matérias (dá
   para importar o edital em PDF).
3. Em **Config → Integrações**, cada peça opcional se instala em um clique: Ollama + modelo,
   Claude Code, voz (whisper.cpp) e a conexão MCP.

> Se o Windows SmartScreen mostrar "o Windows protegeu o computador", confira o editor em
> **Mais informações**: nas versões assinadas aparece *SignPath Foundation*. Programas novos levam
> um tempo para ganhar reputação no SmartScreen, então o aviso pode aparecer mesmo assim; baixando
> pela página oficial de Releases, clique em **Executar assim mesmo**. Como os instaladores são
> assinados: [CODE_SIGNING.md](CODE_SIGNING.md).

O app vive na bandeja (perto do relógio). **Ctrl+Alt+Q** abre o lançamento rápido de questões
de qualquer lugar: `30 22 lgpd fgv` = 30 questões, 22 certas, matéria LGPD, banca FGV.

## O que ele faz

| Área | Recursos |
|---|---|
| 🎯 **Estudo** | Sessão do dia, Reforço (pontos fracos), simulado cronometrado, questões por tópico ou matéria inteira, gabarito comentado e "Explicar melhor", tela dividida com o material, pomodoro junto |
| 📕 **Caderno de erros** | A questão errada volta em 1, 3 e 7 dias até você acertar 3 seguidas |
| 🃏 **Flashcards** | Repetição espaçada (SM-2 simplificado), vindos do Grifo, das questões erradas ou escritos por você |
| 📋 **Edital verticalizado** | Teoria, questões e 3 revisões por tópico, com % por matéria e do edital. Matérias importadas do PDF do edital ou pesquisadas pelo cargo |
| 🦅 **Materiais do Grifo** | Resumo, questões, flashcards, pegadinhas e mnemônicos em segundos pelo Ollama, ou apostila A4 completa pelo Claude (com a [Grifo-Skill](https://github.com/asguth/grifo-skill)) |
| 🧑‍🏫 **Sala de aula** | Você explica o tópico para 6 alunos virtuais; um avaliador oculto compara com o material e os alunos perguntam justamente onde você ficou raso. Boletim e reaula em 1/7/30 dias. Dá para falar (segure Espaço) |
| ⏱️ **Foco** | Pomodoro e cronômetro de estudo/trabalho com pausa; o tempo aparece no menu e na bandeja |
| 🏠 **Início** | Painel em grade com arrastar e soltar: sessão do dia, missões, metas da semana, contagem para a prova, acerto por matéria, mapa de calor, recordes |
| 🌎 **Mundo** | Notícias de concursos com capa, resumo e relevância pela IA local; rastreador de concursos (RSS + Claude) com linha do tempo; suas provas com contagem regressiva |
| 🎮 **Jogo** | XP, níveis com festa, missões diárias, sequência com escudo, 7 temas + editor de cores (contraste AA), cena pixel que muda com a hora, sons 8-bit. Respeita "movimento reduzido" |

## IA local e Claude

| Quem | Para quê | Custo |
|---|---|---|
| **Ollama** (no seu PC) | Questões, materiais rápidos, alunos e avaliador da sala, classificação de notícias | Grátis. O modelo é escolhido pela sua placa de vídeo (Qwen 3.5 ou Gemma 4, de 4 a 32 GB) |
| **Claude Code** (sua assinatura) | O que precisa de web ou de capricho: matérias pelo cargo, rastreador de concursos, apostila completa | Usa a sua assinatura do Claude, sem chave de API |
| **Nuvem do Grifo** (conta Grifo Quest Cloud) | Para quem não tem placa de vídeo nem outra IA: questões, explicações, tira-dúvidas, Sala de aula | Moedas da assinatura (renovam todo mês); conta nova ganha 7 dias grátis com 1.500 moedas |

Em **Config → IA** cada tarefa pode ir para *Automático* (Ollama; senão o Claude ou o ChatGPT da
sua assinatura; senão a nuvem do Grifo, só com plano ativo), *Ollama*, *Claude*, *ChatGPT*, *Nuvem
do Grifo* ou uma IA com chave sua. A nuvem do Grifo tem dois níveis, Econômico e Caprichado, com o
custo de cada tarefa em moedas na própria tela. Tarefas de fundo, como aquecer o banco de questões e
classificar notícias, **só usam o Ollama**: o app não gasta sua assinatura nem suas moedas sem você
pedir.

## O Claude lê seu progresso (MCP)

O instalador traz o servidor `grifo-quest-mcp`, que dá ao Claude acesso **somente leitura** ao
seu banco. Conecte em **Config → Integrações** (Claude Code ou Claude Desktop, um clique cada) e
pergunte *"como foi minha semana de estudos?"* ou *"quais tópicos eu devo revisar?"*.

| Ferramenta | O que devolve |
|---|---|
| `get_stats` | Acerto por matéria, horas de estudo e de trabalho, tendência contra o período anterior |
| `get_weak_topics` | Tópicos mais fracos, com erros vencidos e peso no edital |
| `get_review_queue` | Aulas a refazer |
| `get_class_reports` | Boletins da sala de aula |
| `get_exams` · `get_contests` | Provas marcadas e concursos rastreados |

## Privacidade

- Seus dados ficam em `%APPDATA%\dev.grifoquest.app\grifo.db`, no seu PC.
- **A conta é opcional.** Sem conta, nada sai do seu PC: o app só acessa a internet para os
  feeds de notícias que você escolheu, as atualizações do app (GitHub), os downloads que você
  pede em Integrações e as IAs que você mesmo conectou (Claude, ChatGPT, chaves de API).
- **Com conta** (Grifo Quest Cloud), vão para a nuvem só:
  - e-mail e perfil da comunidade, publicações e mensagens: guardados no **Supabase** (banco e
    arquivos);
  - o backup do banco de estudos, se você assina e deixa o backup ligado: também no Supabase;
  - o texto das tarefas que você manda para a **IA na nuvem do Grifo** (questões, explicações,
    tira-dúvidas, sala de aula): processado pelo **Google Gemini**, como suboperador, só quando
    você usa essa opção.
- A voz é transcrita no seu PC (whisper.cpp na CPU); o áudio não sai da máquina.
- Política completa: [privacidade](docs/legal/privacidade.md) e [termos de uso](docs/legal/termos.md) (também dentro do app). Durante o beta, a IA na nuvem usa o nível gratuito do Google Gemini, em que o Google pode usar o texto enviado para melhorar os produtos dele: não escreva dados pessoais nas dúvidas.

## Limitações e responsabilidade

> [!WARNING]
> O Grifo Quest usa IA para gerar questões, gabaritos comentados, resumos, flashcards e para
> classificar notícias. Ele **ajuda** a estudar e **não substitui** o edital, a legislação
> oficial, livros, cursos nem professores.

- **A IA erra.** Questões, alternativas, gabaritos e comentários podem conter erros, inclusive
  de conteúdo, e podem não refletir a lei ou a jurisprudência atual. Confira na fonte oficial
  antes de decorar.
- **Questões são inéditas, não oficiais.** Seguem o estilo da banca, mas não foram aplicadas
  por ela e não indicam o que vai cair.
- **Datas e editais: sempre confira na fonte.** Notícias, resumos e o rastreador de concursos
  vêm de feeds e de pesquisa automática e podem estar atrasados, incompletos ou errados. Prazo
  de inscrição, data de prova e requisitos valem pelo **edital publicado pela banca/órgão**.
- **Estatísticas são uma estimativa.** Acerto, pontos fracos e projeções dependem do que você
  registra e não garantem aprovação.
- **Claude e Ollama são de terceiros.** O uso do Claude conta na sua assinatura e segue os termos
  da Anthropic; os modelos do Ollama seguem as licenças de cada modelo.
- O software é fornecido **"no estado em que se encontra"**, sem garantias. O uso, e as decisões
  tomadas a partir dele, são de responsabilidade de quem usa.

## Perguntas frequentes

**É de graça?** Sim. O app inteiro é grátis e roda no seu PC, com a IA local (Ollama) ou com as
IAs que você já assina. A assinatura do Grifo Quest Cloud é opcional e cobre o que custa
servidor: IA na nuvem (para quem não tem placa de vídeo), backup na nuvem e os extras da
comunidade.

**Preciso de placa de vídeo?** Não. Com placa de vídeo dedicada, o assistente inicial detecta a
memória dela (4 a 32 GB) e sugere um modelo local que cabe. Sem placa dedicada, a IA local fica
desligada e as tarefas de IA vão para o Claude.

**Funciona sem o Claude?** Sim. Só a pesquisa na web (matérias pelo cargo, rastreador) e a
apostila completa precisam dele.

**Serve para qualquer banca?** Sim. Cebraspe ganha questões Certo/Errado; as outras, A–E. Sem
banca definida, metade de cada.

**Mac ou Linux?** Por enquanto só Windows.

## Para desenvolvedores

O código é livre sob a [AGPL-3.0](#licença). Stack: Tauri 2, Rust (sqlx, specta), React 19,
Tailwind 4, shadcn, Motion, Recharts, Vitest.

Forks não têm o `src-tauri/cloud.env` (endereço e chave publicável do servidor), então a nuvem
fica desligada neles: conta, comunidade, backup e IA na nuvem somem da interface e o resto do
app funciona igual. Antes de distribuir um fork, troque nome, ícone e mascote
([TRADEMARKS.md](TRADEMARKS.md)).

**Contribuições:** issues são bem-vindas. Pull requests de código ainda não são aceitos, até a
revisão do acordo de contribuição ([CONTRIBUTING.md](CONTRIBUTING.md)).

```sh
pnpm install
pnpm tauri dev                   # compila o MCP (scripts/sidecar.mjs) e abre o app
cargo test --workspace           # rode `node scripts/sidecar.mjs` uma vez antes
cargo clippy --workspace --all-targets
pnpm test                        # Vitest
```

Publicar uma versão: `node scripts/release.mjs 0.7.0 "notas"` confere a versão e envia a tag; o
GitHub Actions compila, assina ([CODE_SIGNING.md](CODE_SIGNING.md)) e cria a Release com o
`latest.json` do updater. Versão com sufixo (`0.7.0-beta.1`) sai como prerelease, fora do canal
estável.

## Marca

<img src="docs/marca/icone.png" alt="Ícone do Grifo Quest" width="96" align="left">

O **Grifinho**, o nome **Grifo Quest**, o ícone e a arte são marcas do projeto e **não** entram
na AGPL. Não use para sugerir que um material, app ou curso é oficial do Grifo Quest. Regras para
forks e uso nominativo em [TRADEMARKS.md](TRADEMARKS.md).
<br clear="left">

## Apoie o projeto

Se o Grifo Quest te ajudou a estudar, dá para apoiar com um café:

<p align="center">
  <a href="https://buymeacoffee.com/asguth"><img alt="Pague um café no Buy Me a Coffee" src="https://img.shields.io/badge/Buy%20Me%20a%20Coffee-pague%20um%20caf%C3%A9-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=000"></a>
</p>

Ou deixe uma ⭐ e [abra uma issue](https://github.com/asguth/grifo-quest/issues/new) quando achar
um erro.

## Créditos

- [Grifo-Skill](https://github.com/asguth/grifo-skill) (MIT + CC BY 4.0), embutida em
  `src-tauri/resources/grifo`.
- [whisper.cpp](https://github.com/ggml-org/whisper.cpp) (MIT), baixado sob demanda.
- Dependências de código aberto listadas em `Cargo.lock` e `pnpm-lock.yaml`, cada uma na sua
  licença.

## Licença

© 2026 Alberto Guth (GT Design). Código sob a **GNU AGPL-3.0** (`AGPL-3.0-only`), texto completo
em [LICENSE](LICENSE).

Em poucas palavras: você pode estudar, modificar e redistribuir o código; quem oferecer uma
versão modificada como serviço (pela rede) precisa publicar o código dessa versão. Nome, mascote,
ícone e arte ficam fora da licença ([TRADEMARKS.md](TRADEMARKS.md)). Os componentes de terceiros
listados em [Créditos](#créditos) seguem as próprias licenças.
