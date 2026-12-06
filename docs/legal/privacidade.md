# Política de Privacidade do Grifo Quest

Versão **2026-12-06** · em vigor a partir de 6 de dezembro de 2026

> Rascunho em linguagem simples, segundo a LGPD (Lei 13.709/2018). Trechos marcados com
> **[REVISAR]** dependem de decisão do titular ou de revisão por advogado.

## 1. Controlador e contato

**Alberto Guth**, pessoa física (marca GT Design), que também responde como encarregado de dados.
Canal para qualquer pedido sobre os seus dados: **contato@grifoquest.com.br**.
**[REVISAR: trocar pelos dados da empresa quando houver CNPJ]**

## 2. O resumo

- **Sem conta, nada sai do seu PC.** Seus estudos ficam no arquivo `grifo.db` no seu computador.
- A conta é opcional. Com ela, só vai para a nuvem o que está descrito abaixo.
- Não vendemos dados. Não usamos anúncios. O app não tem telemetria ligada por padrão.

## 3. O que tratamos, por quê e com que base legal

| Dado | Para quê | Base legal (LGPD, art. 7º) |
|---|---|---|
| E-mail, senha (guardada só como hash, nunca em texto) e identificador da conta; com o Google, também nome e foto da conta Google; segredo do app autenticador, se você ligar a verificação em duas etapas | Entrar, proteger a conta, avisos da conta e da assinatura | Execução de contrato |
| Perfil da comunidade (nome, @, foto, capa, bio, cargo), publicações, comentários, mensagens privadas, amizades, comunidades | Funcionar a comunidade | Execução de contrato |
| Prova e cargo que você estuda, nível, XP e sequência no perfil | Mostrar no perfil **só se você ligar** "mostrar minha prova" e "mostrar estatísticas" | Execução de contrato (você escolhe) |
| Celular e data de nascimento (pedidos no cadastro; **ninguém da comunidade vê**) | Confirmar que você tem 18 anos ou mais; contato sobre a conta e a assinatura; prevenir contas falsas e abuso | Execução de contrato; legítimo interesse |
| Assinatura, pagamentos (status, plano, datas; **nunca** dados do cartão) | Liberar o plano, cobrar, emitir comprovantes, cumprir obrigações fiscais | Execução de contrato; obrigação legal |
| Moedas e uso da IA (tarefa, modelo, tokens, custo, data) | Cobrar o uso, limitar abuso, calcular preços | Execução de contrato; legítimo interesse |
| Texto enviado à IA na nuvem (pedido do app com o tópico, a questão, a sua dúvida, a sua fala na sala de aula) | Gerar a resposta | Execução de contrato; **consentimento** para o envio ao nível gratuito do Google Gemini (seção 4) |
| Registro das suas permissões (dada ou retirada, versão, data) | Provar o consentimento | Obrigação legal (art. 8º, §2º) |
| Backup do banco de estudos (arquivo comprimido) + nome do PC, versão do app, tamanho | Guardar e restaurar seus estudos | Execução de contrato |
| Data do último acesso (dia, sem hora, guardada à parte do perfil e invisível para os outros) e aceite destes termos | Medir retenção de forma agregada; provar o aceite | Legítimo interesse; obrigação legal |
| Endereço IP e dados técnicos da conexão (registros do servidor) | Segurança, investigar abuso e falhas | Legítimo interesse; obrigação legal (Marco Civil, art. 15) |
| Quantas vezes um aviso do app foi visto (só com conta) | Saber se o aviso chegou | Legítimo interesse |
| Denúncias e pedidos de ajuda | Moderar a comunidade; responder você | Legítimo interesse; execução de contrato |

A **voz** da sala de aula é transcrita no seu PC e não sai dele. O áudio nunca é enviado.

## 4. Com quem compartilhamos (suboperadores)

| Quem | O que recebe | Onde |
|---|---|---|
| **Supabase** (banco, login, arquivos, funções) | Tudo da seção 3 que fica na nuvem | **[REVISAR: região do projeto]** |
| **Google (login)** | Só quando você escolhe "Continuar com Google": o Google confirma quem você é e nos passa e-mail, nome e foto | EUA e outros |
| **Google (Gemini API)** | Só o texto de cada pedido de IA, **quando você usa a IA na nuvem do Grifo**. Veja o aviso abaixo. | EUA e outros |
| **Mercado Pago** | Os dados do cartão que você digita no formulário dele (o Grifo Quest não vê nem guarda o número), e-mail e valor. O Mercado Pago é **controlador independente** desses dados: vale também a política dele. | Brasil |
| **Brevo** | Seu e-mail e o texto dos e-mails que enviamos (código de confirmação, avisos de assinatura e de backup) | União Europeia |

> **Aviso sobre a IA na nuvem (beta).** Durante o beta usamos o **nível gratuito** da API do Google
> Gemini. Nesse nível, o Google **pode usar o texto enviado e as respostas para melhorar os produtos
> dele**, e pessoas podem revisar esse conteúdo. Por isso: **não escreva dados pessoais** (nome
> completo, CPF, endereço, saúde, dados de terceiros) nas dúvidas, nas falas da sala de aula ou em
> qualquer texto que vá para a IA na nuvem. O que o app manda por conta própria é conteúdo de estudo
> (tópico, questão, material). Quem não quiser esse tratamento pode usar o app sem a IA na nuvem
> (Ollama no PC ou as IAs da própria pessoa). **O app só manda texto à IA na nuvem depois que você
> permite** (uma janela explica e pede); dá para retirar a permissão em Configurações → IA, tão fácil
> quanto deu. Quando passarmos ao nível pago, este aviso muda e você é avisado no app. **[REVISAR]**

Transferência internacional (Supabase, Google, Brevo): feita para executar o contrato com você, com
garantias contratuais dos fornecedores (LGPD, art. 33, II e V) e, para o nível gratuito do Gemini, com
o seu consentimento específico (art. 33, VIII). **[REVISAR]**

**Fotos e capas** da comunidade ficam num endereço público (quem tiver o link abre a imagem), como em
qualquer rede social. Não envie foto que você não queira pública.

As IAs que **você** conecta (Ollama no seu PC, Claude, ChatGPT ou uma chave de API sua) falam direto
do seu PC com elas, sem passar pelo Grifo Quest: valem os termos de cada uma.

## 5. Backup na nuvem

- **O que vai:** o banco de estudos inteiro, comprimido. **Não vão:** apostilas geradas, modelos de
  voz, programas baixados e backups locais.
- **Quanto fica:** as 5 cópias mais recentes. Depois que a assinatura termina, os backups ficam **30
  dias** (você pode restaurar nesse prazo) e então são **apagados**. Avisamos por e-mail no fim da
  assinatura e 7 dias antes de apagar.
- **Como apagar antes:** Configurações → Conta → apagar cada backup; ao excluir a conta, todos vão
  embora na hora.

## 6. Por quanto tempo guardamos

- Conta, perfil e conteúdo da comunidade: enquanto a conta existir. Ao excluir a conta pelo app, o
  perfil, o conteúdo, as fotos e os backups são apagados **na hora**; cópias de segurança do servidor
  somem em até 30 dias.
- Registros de pagamento: pelo prazo exigido pela legislação fiscal (em geral 5 anos), **sem ligação
  com a conta** depois que ela é excluída.
- Uso da IA (tarefa, modelo, custo): **2 anos**. Texto dos pedidos à IA: não guardamos o pedido; a
  resposta fica no servidor por até **1 dia** (para devolver a mesma resposta se o app repetir o
  pedido) e depois é apagada.
- Notificações da comunidade e contagem de avisos vistos: **6 meses**.
- Pedidos de ajuda e denúncias resolvidos, motivo escrito do cancelamento, eventos de pagamento
  recebidos do Mercado Pago e registro de e-mails enviados: **1 ano**.
- Lista de espera: até a pessoa criar conta ou **1 ano**.
- Registro de que uma conta foi excluída (sem e-mail, só um código irreversível) e histórico de
  permissões substituídas: **5 anos**, para provar que atendemos o pedido.
- A limpeza é automática, todo dia.

## 7. Seus direitos

Você pode pedir, a qualquer momento: confirmação e acesso aos seus dados, correção, anonimização ou
exclusão, portabilidade, informação sobre compartilhamento, e revogar consentimentos (LGPD, art. 18).
**Direto no app**, em Configurações → Conta → Meus dados: **baixar meus dados** (arquivo JSON com tudo
o que a nuvem guarda de você), **corrigir cadastro** e **excluir conta**; a permissão da IA na nuvem se
retira em Configurações → IA. Para o resto, ou se preferir, escreva para
**contato@grifoquest.com.br**. Respondemos em até **2 dias úteis** e atendemos no prazo legal.
Você também pode reclamar à ANPD (www.gov.br/anpd).

## 8. Segurança

Conexões criptografadas (HTTPS). A sessão da conta fica no Cofre de Credenciais do Windows, não em
arquivo. Verificação em duas etapas opcional (app autenticador), obrigatória para administradores. No
servidor, cada pessoa só acessa os próprios dados (regras de acesso no banco); a comunidade respeita
bloqueios e amizades. Chaves de serviço nunca vão dentro do app. Se houver um incidente que possa
causar risco a você, avisamos você e a ANPD no prazo da Resolução CD/ANPD nº 15/2024.

## 9. Crianças e adolescentes

O Grifo Quest é só para maiores de 18 anos. O cadastro pede a data de nascimento e recusa quem
tem menos de 18 (também ao entrar com o Google). Se soubermos de uma conta de menor de idade,
excluímos a conta e os dados dela.

## 10. Mudanças

Quando esta política mudar, o app mostra a versão nova e pede o seu aceite antes de continuar usando
a nuvem.
