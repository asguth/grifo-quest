# Auditoria de UX/UI e visualização de dados — Grifo Quest

Data: 06/12/2026 · Branch `feat/monetizacao` · Versão do app 0.7.0-beta.1
Escopo: todo o front (`src/`), todas as telas do menu e todas as abas horizontais, rodando no app real (Tauri, monitor ultrawide 2560 px) com o tema da pessoa ("Flamengo": fundo `#0D0D0D`, superfície `#000000`, destaque `#E33131`, erro `#E6715B`, sucesso `#90BE76`).
Fora do escopo por decisão: pagamento, conta, login, servidor `grifo-cloud` (outra sessão cuida).

## 1. Método e referências aproveitadas

Os 9 repositórios foram lidos (README e, quando havia, o SKILL.md). **Nenhum foi instalado**: quase todos se sobrepõem e vários são de Python/R. Aproveitei só as regras que se aplicam a um app React/Tailwind/Recharts em tema escuro:

| Referência | O que foi usado | Descartado |
|---|---|---|
| Impeccable | Anti-padrões: card dentro de card, gradiente sem função, texto cinza sobre cor; prioridade P0–P3 (aqui Crítico/Alto/Médio/Baixo) | Hook e detector CLI (mexem em configuração do Claude Code) |
| Unslop | "Se a tela já está boa, diga e refine pouco"; passes por espaçamento, cor, ícone, texto | Redesign e geração de imagens |
| UX/UI Skills | Não inventar tokens (tudo usa os do `theme.ts`); desenhar estados (vazio, carregando, erro), não só a tela feliz | Templates de processo |
| Web Interface Guidelines (Vercel) | Não usar só cor para status; `tabular-nums`; diálogo nativo do navegador = fora do produto; ícone sem texto precisa de nome | Itens específicos da marca Vercel |
| Dashboard Design | Delta com base pequena vira "antes N" (nada de −100% sobre 1); cor só onde há problema; uma tooltip por gráfico | Layouts nomeados, Playwright |
| Atlassian Data Viz | Máximo de cores por gráfico; cor clara só em área/barra | Código Plotly |
| Holtzy (roast-my-chart) | Revisar gráfico pronto contra armadilhas | Skills d3/ggplot |
| Kayaman | Barra sempre do zero; rótulo direto em vez de legenda; cinza por padrão + uma cor de destaque; título diz o que o gráfico mostra | Receitas Python |
| Karthik | Uma afirmação por gráfico; precisão uniforme; olhar o gráfico renderizado antes de dar por pronto | MCP de cores em Python |
| `dataviz` (já instalada) | Paleta categórica validada do Admin, uma série = `--primary`, marcas finas, grade discreta | — |

## 2. O que já está bom (preservar)

- **Design system real e enxuto**: 9 cores editáveis em CSS vars (`theme.ts`), superfícies derivadas (`surface`, `glass`), raio único `--radius`, Geist no corpo, Press Start só em títulos/números (`.retro`), teste de contraste AA dos temas prontos (`theme.test.ts`).
- **Identidade própria**: cena pixel por horário, Grifinho, sons 8-bit, títulos pixel. Não tem cara de template SaaS. Gradientes quase não existem (10 usos, a maioria com função: céu da cena, capa sem foto).
- **Primitivas reaproveitadas**: `SectionTabs` (todas as abas horizontais), `Segmented`, `StatTile`, `ProgressBar/Ring`, `Button` shadcn (259 usos), `toast`, `DatePicker`, hosts de popup (`CropHost`, `ExternalLinkHost`, `SignInHost`).
- **Estados**: telas em `lazy` com limite de erro por tela, skeletons, estados vazios com texto útil (Sala de aula, Mensagens, Flashcards, Admin "Sem dados ainda").
- **Acessibilidade de base**: `:focus-visible` global, `role="tab"`/`aria-selected`, `role="progressbar"` com valores, 140 `aria-label`, cursor de clique corrigido, movimento desligável.
- **Gráficos do Admin**: já seguem a skill de dataviz (uma série = primária, categóricas validadas, tooltip em tudo).

## 3. Mapa

Telas (menu): Início · Estudo (Hoje, Questões, Flashcards, Erros, Desempenho, Tira-dúvidas, Foco) · Sala de aula · Matérias · Mundo (Notícias, Concursos, Minhas provas) · Comunidade (Mural, Comunidades, Amigos, Mensagens, Perfil + sino) · Admin (Visão geral, Usuários, IA e moedas, Retenção, Downloads, Avisos e Ajuda) · Configurações (Integrações, Aparência, Pomodoro, Concursos, IA, Sistema, Conta). Mais: assistente de primeira abertura, janela de boas-vindas, popups globais.

Gráficos: Início (`diary/charts.tsx`: % de acerto, Estudo × trabalho, Questões por dia; `widgets.tsx`: mapa de calor, metas, recordes), Estudo → Desempenho (KPIs, "Onde você mais perde pontos", Questões por dia, tabela por matéria, Simulados — barras feitas à mão), Admin (`admin/charts.tsx`: 7 gráficos + KPIs + mapa de retenção), Config → Pomodoro (faixa do ciclo).

Números do código: 19 mil linhas de TSX; 511 `rounded-*` (2xl 140, full 125, xl 104); 93 sombras (`shadow-soft` 58, `shadow-lift` 32); 107 tamanhos de fonte fixos em px (`text-[11px]` 51, `text-[10px]` 40, `text-[9px]` 5, `text-[8px]` 1); 132 `<button>` crus ao lado de 259 `<Button>`; 7 `window.confirm`; cores cruas do Tailwind (`red-500`, `sky-500`…) em 9 arquivos.

## 4. Relatório

### Crítico

| Categoria | Problema identificado | Impacto | Solução proposta |
|---|---|---|---|
| Cor semântica | O nível "médio" de acerto (60–79%) usa `primary` (`lib/format.ts` `accTone`/`accBg`). O destaque da marca vira um estado de dado. Em temas com destaque vermelho (o da pessoa) "médio" e "ruim" ficam **iguais**; no Cozy, "médio" é idêntico a botão e título. A legenda do Desempenho diz "âmbar ≥ 60%" mesmo quando não é âmbar. | Leitura errada do próprio desempenho em Desempenho, Hoje, Sala de aula e boletim. | "Médio" sem cor de alerta (texto normal / barra neutra). Cor só nos extremos: sucesso ≥ 80%, erro < 60%. Legenda escrita pelo nome do estado, não da cor. |
| Integridade de dado | "Onde você mais perde pontos" põe matéria **sem nenhuma questão** no ranking supondo 50% de acerto (`risk()` em `PerformanceTab.tsx`). Com 1 matéria treinada, 4 das 5 posições são "sem dados" com barra de risco inventada. | O gráfico afirma um risco que não foi medido; empurra a pessoa a treinar ao acaso. | Ranquear só matérias com respostas; as sem dados viram uma linha "N matérias ainda sem questões" com botão para treinar. |

### Alto

| Categoria | Problema identificado | Impacto | Solução proposta |
|---|---|---|---|
| Navegação | Config → abas só com ícone (7 ícones sem texto) até em tela de 2560 px: `SectionTabs` estima 128 px por aba e a Config tem `max-w-4xl`. | Ninguém sabe o que é o "foguete" ou o "robô" sem passar o mouse. | Estimar a largura pelo tamanho real dos rótulos (cabem os 7 nomes curtos em 880 px). |
| Gráfico | Desempenho → "Questões por dia" não tem escala nenhuma (sem eixo, sem máximo): a altura não se lê. A mesma medida no Início tem eixo. | Barra alta de 3 questões parece igual a uma de 300. | Mostrar o máximo e o zero ao lado das barras (eixo mínimo), como no Início. |
| Gráfico | Início → "% de acerto": cada barra na cor da matéria (cor de identificação usada como dado); com 1 matéria a barra ocupa 50 px de altura; valor só aparece no hover. | Cor sem significado, número escondido. | Cor pelo nível de acerto (a mesma régua do Desempenho), barra fina, rótulo direto "33% · 3 q.", pior primeiro. |
| Gráfico | Admin → "Custo de IA por dia": eixo Y com rótulos cortados e repetidos (`.0001`, `.0000`, `.0000`) e ponto decimal em inglês. | Eixo ilegível e enganoso. | Formatador pt-BR com dígitos significativos e eixo mais largo. |
| Consistência | 7 exclusões usam `window.confirm` (diálogo do WebView com outro visual, título técnico, sem tema). | Quebra a identidade justo no momento de risco; parece erro do sistema. | Um `confirmAction()` no padrão dos hosts existentes (`ExternalLinkHost`), com botão destrutivo e Esc. |
| Feedback | Foco parado mostra **00:00** no pomodoro (o relógio só sabe o tempo depois de começar). | Parece que o tempo está zerado ou quebrado; não mostra quanto vai durar. | Ocioso no modo pomodoro: mostrar o tempo de foco configurado (25:00). |

### Médio

| Categoria | Problema identificado | Impacto | Solução proposta |
|---|---|---|---|
| Gráfico | Início → "Estudo × trabalho": legenda repete a frase de cima (que já pinta "estudo" e "trabalho" nas cores); trabalho usa `primary` (cor de ação) para uma categoria de contexto; decimais com ponto. | Redundância e cor de destaque gasta no dado menos importante. | Tirar a legenda; trabalho em cinza (contexto), estudo na cor de sucesso; tooltip em pt-BR. |
| Gráfico | Admin → KPIs com delta "−100%" sobre base de 1 (ex.: "Contas 1 · −100%"). | Alarme falso em amostra minúscula. | Base < 5: mostrar "antes N" em vez de percentual. |
| Gráfico | Admin → Downloads: subtítulo "Barras verdes = beta" sem nenhuma barra verde. | Legenda de algo que não está na tela. | Mostrar a nota só se houver prerelease. |
| Desempenho | Tabela "Por matéria": barra de acerto na cor da matéria e número na cor do nível (duas codificações para o mesmo dado). | Ruído; a barra amarela parece "atenção". | Barra no tom do nível, igual ao número. |
| Hierarquia | Títulos de página inconsistentes: Mundo, Matérias, Sala, Config em pixel; Admin em Geist 2xl; Início, Estudo e Comunidade sem título. Painéis do Início têm título pixel na cor de destaque; os do Desempenho, Geist branco. | Cada tela parece de um app diferente. | Regra: título de página em pixel (`.retro`) quando a tela não começa por abas; título de painel em Geist semibold. Aplicar no Admin agora; o resto entra no plano. |
| Cor | `primary` está em tudo ao mesmo tempo: item ativo do menu, aba ativa, CTA, todos os títulos de painel do Início, números de XP, chips de filtro, badges. | O CTA ("Estudar agora", "Começar") deixa de se destacar. | Títulos de painel em texto normal (o pixel já dá a identidade); destaque reservado a ação, seleção e progresso. |
| Cor | Badge do menu do Mundo ("99+" notícias não lidas) em vermelho de erro. Notícia não lida não é urgência. | Alarme constante; o badge do Estudo (revisões vencidas) perde força. | Badge do Mundo neutro; vermelho só para o que vence (Estudo). |
| Cor | Cores cruas fora do tema: gradientes vermelho→laranja e azul→índigo nos selos de dono/moderador (`CommunityView.tsx`), `sky-500` da pausa longa (Pomodoro/Foco), `amber-500` no aviso de link externo. | Não seguem o tema escolhido; gradiente decorativo. | Selos com tokens do tema (dono = primária, moderador = secundária + borda); manter `sky` da pausa longa (é a 3ª categoria da faixa e tem legenda). |
| Tipografia | 97 textos de 8–11 px (`text-[10px]`, `[9px]`, `[8px]`). Rótulos de eixo e legendas de 10 px no Desempenho. | Leitura difícil em monitor comum; abaixo de 11 px some. | Piso de 11 px para texto e 10 px só para contadores dentro de badge. Corrigir os gráficos agora; o resto entra no plano. |
| Emoji | "Meta batida hoje! 🎉" (Início e Estudo), "🏆" na saudação, "📄" no nome do PDF. | Pouco, mas é exatamente o padrão "vibecoded" que as referências apontam; o pixel art já faz esse papel. | Trocar 📄 pelo ícone `FileText`; tirar 🎉/🏆 (manter ✓/✗, que são tipográficos). |

### Baixo

| Categoria | Problema identificado | Impacto | Solução proposta |
|---|---|---|---|
| Layout | Em 2560 px o conteúdo fica numa coluna de 1152 px e sobra 1/3 da tela vazia à esquerda da coluna. | Estético; a coluna estreita é boa para leitura. | Manter; reavaliar se houver pedido. |
| Layout | Início: painel "Sessão de hoje" com vão vazio entre título e conteúdo; "% de acerto" estica até a altura do vizinho e fica com área preta. | Respiração desigual. | Ver junto com a revisão da grade do Início (tamanho s/m/l). |
| Card dentro de card | Perfil (bloco nível/XP/dias), Integrações (MCP), Flashcards (4 contadores). | Leve peso visual. | Trocar o fundo interno por divisórias quando mexer nessas telas. |
| Consistência | Raios variados (2xl, xl, lg, 3xl em popups) e 132 `<button>` crus com estilos parecidos. | Pequenas diferenças de borda e hover. | Não mexer em massa (risco alto, ganho pequeno); padronizar ao tocar em cada tela. |
| Flashcards | Contador "Novo" em vermelho (destaque) entre "Revisar hoje" e "Dominado". | Novo não é problema. | Usar texto normal para "Novo". |

Não encontrei: 3D, pizza, eixo duplo, paleta arco-íris nos gráficos, legenda inventada nem dado simulado.

### Arquitetura da informação (juntar telas, mover e criar abas)

Mudam lugar de coisas que a pessoa já decorou (atalhos 1–7, tour, `NavigateTo` do backend, links "gerenciar"), por isso ficam como **proposta para aprovar**, não foram implementadas.

| Prioridade | Problema identificado | Impacto | Proposta |
|---|---|---|---|
| Alto | Config → **Integrações** e Config → **IA** falam da mesma coisa: o Ollama aparece nas duas (status/testar numa, modelo na outra), Claude/ChatGPT se conectam numa e se escolhem na outra ("Quem faz cada tarefa"). | A pessoa procura "qual IA" em dois lugares; a aba IA manda voltar para Integrações. | Juntar numa aba **IA** com 3 seções na ordem do uso: Conectar (Claude, ChatGPT, Ollama, voz, MCP) → Quem faz cada tarefa → Nuvem do Grifo. Config cai de 7 para 6 abas. |
| Alto | **Backup em dois lugares**: Sistema → "Seus dados" (backup local) e Conta → "Seus estudos na nuvem" (backup na nuvem). | Quem quer "garantir meus dados" acha só metade. | Uma seção **Seus dados** em Sistema com as duas cópias lado a lado (no PC / na nuvem); a parte da nuvem mostra "Entrar para ativar" sem conta. Mexe em `Account.tsx` (outra sessão está editando): fazer depois que ela fechar. |
| Médio | Config → **Concursos** (área, palavras-chave, feeds RSS) só serve à tela Mundo, mas fica longe dela. | Para ajustar o que aparece no Mundo é preciso sair dele. | Mover para um botão **Ajustar fontes** dentro do Mundo (painel lateral, como o "Ajustar" do Foco). Config cai para 5 abas. |
| Médio | **Minhas provas** está no Mundo (notícias de fora), mas é dado do plano da pessoa, usado no Início ("Dias até a prova") e no Perfil. | "Mundo" mistura o que acontece lá fora com o meu calendário. | Mover para **Matérias** como aba (Edital · Provas): Matérias vira "o meu concurso". O "gerenciar" do Início passa a abrir lá. |
| Médio | **Desempenho** repete o Início: "Questões por dia" existe nos dois (com visuais diferentes) e "% de acerto" do Início é uma versão menor da tabela "Por matéria". | Dois números para a mesma pergunta; manutenção dobrada. | Início fica com o resumo do dia/semana (metas, sessão, sequência, mapa de calor) e um atalho "Ver desempenho"; os gráficos analíticos ficam só em Estudo → Desempenho. Os widgets continuam disponíveis na gaveta do modo Editar para quem quiser. |
| Baixo | Estudo tem 7 abas; **Foco** também vive no mini-timer do menu. | Barra de abas cheia (vira só ícone em janela estreita). | Manter Foco (é o pomodoro em tela cheia), mas considerar tirar **Tira-dúvidas** das abas e abri-lo como painel lateral de qualquer tela de estudo. Avaliar depois de medir uso. |
| Baixo | Lista de matérias aparece em três telas com visuais diferentes (Matérias, Estudo → Questões, Sala de aula). | Cada lista tem um jeito de abrir/filtrar. | Não juntar (cada uma tem ação própria), mas usar o mesmo componente de linha (cor, nome, contagem, progresso). |

Nenhuma aba nova é necessária além de "Provas" em Matérias (se a proposta acima for aceita).

## 5. Ordem de implementação

1. **Régua de acerto** (`lib/format.ts`) e legenda do Desempenho — corrige o problema crítico de cor em todas as telas de uma vez.
2. **Ranking honesto** em "Onde você mais perde pontos".
3. **Gráficos**: eixo no "Questões por dia" do Desempenho; "% de acerto" e "Estudo × trabalho" do Início; eixo de custo, delta e nota de downloads no Admin.
4. **Abas da Config** com rótulo (`SectionTabs`).
5. **Diálogo de confirmação** próprio no lugar de `window.confirm`.
6. **Relógio do Foco** ocioso com o tempo configurado.
7. Ajustes médios de cor e tipografia (badge do Mundo, títulos de painel, emojis, selos da comunidade, "Novo" dos flashcards, título do Admin).

Reaproveitado: `SectionTabs`, `ExternalLinkHost` (molde do diálogo), `accTone/accBg`, `Panel`, `ChartCard`, tokens do tema. Nenhuma dependência nova; Recharts continua.

## 6. Padrões visuais estabelecidos

- **Destaque (`primary`) = ação, seleção e progresso.** Nunca estado de dado nem categoria de gráfico de contexto.
- **Estado de dado**: sucesso (`accent`) e erro (`destructive`) só nos extremos; o meio é neutro. Sempre com número ou texto junto (nunca só cor).
- **Gráfico**: uma série = cor com significado ou `primary`; contexto em cinza (`muted-foreground`); rótulo direto quando há poucas barras; legenda só com 2+ séries sem rótulo; eixo que começa no zero; números em pt-BR.
- **Delta**: percentual só com base ≥ 5; abaixo disso, "antes N".
- **Confirmação destrutiva**: `confirmAction()` (nunca `window.confirm`).
- **Texto**: piso de 11 px (10 px só em badge).
- **Pixel (`.retro`)**: título de página, nível/XP, números de destaque. Corpo e títulos de painel de dado em Geist.

## 7. Implementado nesta rodada (06/12/2026)

A pessoa autorizou seguir sem esperar a aprovação do plano. Foram implementados só os itens críticos, altos e médios de baixo risco. Nada de pagamento, conta, login ou servidor foi alterado, e nenhuma estrutura de navegação mudou.

| # | Problema | O que mudou | Arquivos |
|---|---|---|---|
| 1 | Régua de acerto usava o destaque como "médio" | Médio agora é neutro, só os extremos têm cor. `accFill` para os gráficos e `ACC_LEGEND` (amostra de cor + faixa, sem nome de cor) | `lib/format.ts` |
| 2 | Ranking de risco com dado inventado | Só entram matérias com respostas; as sem dados viram "N matérias ainda sem questões" com atalho para treinar a primeira | `study/PerformanceTab.tsx` |
| 3 | "Questões por dia" (Desempenho) sem escala | Eixo mínimo (máximo e zero), linha de base, legenda com amostras, textos ≥ 11 px | `study/PerformanceTab.tsx` |
| 4 | Barra da tabela "Por matéria" na cor da matéria | Barra no tom do nível de acerto, como o número | `study/PerformanceTab.tsx` |
| 5 | "% de acerto" do Início | Cor pela régua, barra fina (máx. 18 px), rótulo direto "33%", pior primeiro, ticks 0/50/100 | `diary/charts.tsx` |
| 6 | "Estudo × trabalho" | Sem legenda redundante; trabalho em cinza (contexto); tooltip "1,5 h" em pt-BR | `diary/charts.tsx` |
| 7 | Títulos dos painéis do Início no destaque | Títulos pixel em cor de texto: o destaque fica para ação e progresso | `diary/widgets.tsx` |
| 8 | Eixo do custo de IA cortado | Números em pt-BR com 2 dígitos significativos, eixo sem prefixo (US$ no subtítulo e na tooltip), margem corrigida | `admin/charts.tsx`, `admin/AdminScreen.tsx` |
| 9 | Delta "−100%" sobre base 1 | Base < 5 vira "antes N" (com teste) | `lib/adminMetrics.ts`, `.test.ts`, `AdminScreen.tsx` |
| 10 | Nota "barras verdes" sem barra verde | Nota só aparece se houver prerelease | `AdminScreen.tsx` |
| 11 | Título do Admin fora do padrão | Título de página em pixel como Mundo/Config | `AdminScreen.tsx` |
| 12 | Config com abas só de ícone | `SectionTabs` mede pelos rótulos reais: as 7 abas mostram o nome | `components/SectionTabs.tsx` |
| 13 | `window.confirm` em 7 exclusões | `confirmAction()` + `ConfirmHost` (padrão do `ExternalLinkHost`): foco começa em Cancelar, Esc fecha, botão destrutivo | `components/ConfirmDialog.tsx` (novo), `App.tsx`, Comunidade (3), Materiais, Flashcards, Matérias (2) |
| 14 | Foco parado mostrava 00:00 | Mostra o foco configurado (25:00); cronômetro segue 00:00 | `focus/FocusScreen.tsx` |
| 15 | Badge do Mundo em vermelho de erro | Contador neutro; vermelho só no Estudo (o que vence) | `app/Sidebar.tsx` |
| 16 | Gradientes nos anéis de dono/moderador | Cores do tema (destaque/sucesso), sem gradiente | `community/CommunityView.tsx` |
| 17 | Emojis em texto de interface | Tirados 🎉, 🏆, 📄 (o ícone de arquivo já estava ao lado) | `DiaryScreen.tsx`, `widgets.tsx`, `StudyScreen.tsx`, `SubjectPlanner.tsx` |
| 18 | Flashcards "Novo" em destaque | Neutro (novo não é alerta) | `study/DeckTab.tsx` |

### Verificação

- `pnpm build` (tsc + vite): sem warnings nem erros.
- `pnpm test`: 28 arquivos, 104 testes passando (inclui 2 novos de `deltaLabel`).
- No app real (Tauri dev, tema Flamengo, 2560 px): Início, Estudo → Desempenho/Flashcards/Foco, Config (abas), Admin → Visão geral/IA e moedas conferidos depois da mudança. O diálogo de confirmação foi aberto em Flashcards e fechado com Esc (nada apagado; continuam 5 cartões).
- Screenshots antes/depois na pasta de notas da sessão (`side-session-notes/.../ux-screens/`), fora do repositório porque mostram e-mail e dados da conta.

### Não verificado

- Outros temas (só o tema da pessoa foi visto ao vivo; as mudanças usam só tokens do tema, e `theme.test.ts` segue passando).
- Janela estreita (< 900 px) e os estados de erro de rede: o app desktop não tem modo tablet/celular. As abas continuam caindo para só ícone quando não cabem.
- Exclusão confirmada de verdade (não apaguei dados reais para testar o "Apagar"; o caminho é o mesmo de antes, só mudou a pergunta).

## 8. O que ainda precisa de atenção

1. **Arquitetura da informação** (seção 4, tabela própria): juntar Integrações + IA, juntar os dois backups, mover Concursos (config) para dentro do Mundo, Minhas provas para Matérias, tirar a duplicação Início × Desempenho. Precisa da sua decisão; dois itens dependem da sessão do Mercado Pago terminar `Account.tsx`.
2. **Tipografia pequena**: ainda há ~90 textos de 8–10 px fora dos gráficos (badges, metadados de notícias e comunidade). Corrigir tela a tela.
3. **Raios e `<button>` crus**: padronizar ao tocar em cada tela, sem mudança em massa.
4. **Card dentro de card**: Perfil, Integrações (MCP), contadores de Flashcards.
5. **Grade do Início**: vãos vazios quando um painel estica até a altura do vizinho.
6. **Cores cruas restantes**: `amber` em "Aprendendo" (Flashcards) e no aviso de link externo, `sky` da pausa longa. Têm legenda/função, mas não seguem o tema.

## 9. Arquitetura da informação: aplicada (06/12/2026, aprovada pela pessoa)

| Proposta | Feito | Arquivos |
|---|---|---|
| Juntar Integrações + IA | Config tem 5 abas: **IA** (conectar Claude/ChatGPT/Ollama/voz/MCP em cima, "Como o app usa cada IA" embaixo: modelo local, quem faz cada tarefa, nuvem), Aparência, Pomodoro, Sistema, Conta. Pedido antigo de abrir "integracoes" cai na IA. Textos "em Integrações" viraram "acima". | `settings/SettingsScreen.tsx`, `settings/tabRequest.ts`, `settings/Integrations.tsx`, `classroom/ClassroomScreen.tsx` |
| Concursos (config) → Mundo | Aba Concursos saiu da Config. Feeds RSS no botão **Fontes** das Notícias (painel lateral); área e palavras-chave já estavam em Mundo → Concursos. | `world/Feeds.tsx` (novo), `world/NewsBoard.tsx`, `world/TrackerSettings.tsx` |
| Minhas provas → Matérias | Matérias tem título e abas **Edital verticalizado · Provas**; Mundo ficou com Notícias · Concursos. "gerenciar" e "Marcar a data da prova" do Início abrem Matérias → Provas. Apagar prova agora pergunta. A lista mostra "faltam N dias". | `subjects/SubjectsScreen.tsx`, `subjects/tabRequest.ts` (novo), `world/exams.tsx` (`ExamList`), `world/WorldScreen.tsx`, `world/tabRequest.ts`, `diary/widgets.tsx`, `lib/bus.ts`, `community/EditProfile.tsx` |
| Início × Desempenho | No layout padrão (quem ainda não personalizou o Início), "% de acerto" e "Questões por dia" nascem escondidos e "Estudo × trabalho" fica largo (linhas fecham sem buraco, teste passa). Quem já tem layout salvo não perde nada: continua como estava e pode esconder em "Editar início". | `diary/layout.ts` |
| Tour | Textos de Matérias, Mundo e Config atualizados. | `app/Tour.tsx` |

**Não feito:** juntar os dois backups (Sistema e Conta). Mexe em `settings/Account.tsx`, que é área de conta/pagamento da outra sessão. Fica para depois que ela terminar.

Verificação: `pnpm build` sem erros nem warnings, `pnpm test` 104/104, e conferido no app: Config (5 abas, seção IA completa), Matérias → Provas, Mundo (2 abas + painel Fontes aberto e fechado com Esc), "gerenciar" do Início → Matérias → Provas. O seu Início continua mostrando os dois gráficos porque o layout já estava salvo; para esconder, é só usar "Editar início".
