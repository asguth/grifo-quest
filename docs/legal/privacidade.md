# Política de Privacidade do Grifo Quest

Versão **2026-11-30** · em vigor a partir de 30 de novembro de 2026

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
| E-mail, senha (guardada só como hash, nunca em texto) e identificador da conta; com o Google, também nome e foto da conta Google | Entrar, avisos da conta e da assinatura | Execução de contrato |
| Perfil da comunidade (nome, @, foto, capa, bio, cargo), publicações, comentários, mensagens privadas, amizades, comunidades | Funcionar a comunidade | Execução de contrato |
| Celular e data de nascimento (pedidos no cadastro; **ninguém da comunidade vê**) | Confirmar que você tem 18 anos ou mais; contato sobre a conta e a assinatura; prevenir contas falsas e abuso | Execução de contrato; legítimo interesse |
| Assinatura, pagamentos (status, plano, datas; **nunca** dados do cartão) | Liberar o plano, cobrar, emitir comprovantes, cumprir obrigações fiscais | Execução de contrato; obrigação legal |
| Moedas e uso da IA (tarefa, modelo, tokens, custo, data) | Cobrar o uso, limitar abuso, calcular preços | Execução de contrato; legítimo interesse |
| Texto enviado à IA na nuvem (pedido do app com o tópico, a questão, a sua dúvida, a sua fala na sala de aula) | Gerar a resposta | Execução de contrato |
| Backup do banco de estudos (arquivo comprimido) + nome do PC, versão do app, tamanho | Guardar e restaurar seus estudos | Execução de contrato |
| Data do último acesso (dia, sem hora) e aceite destes termos | Medir retenção de forma agregada; provar o aceite | Legítimo interesse; obrigação legal |
| Denúncias e pedidos de ajuda | Moderar a comunidade; responder você | Legítimo interesse; execução de contrato |

A **voz** da sala de aula é transcrita no seu PC e não sai dele. O áudio nunca é enviado.

## 4. Com quem compartilhamos (suboperadores)

| Quem | O que recebe | Onde |
|---|---|---|
| **Supabase** (banco, login, arquivos, funções) | Tudo da seção 3 que fica na nuvem | **[REVISAR: região do projeto]** |
| **Google (login)** | Só quando você escolhe "Continuar com Google": o Google confirma quem você é e nos passa e-mail, nome e foto | EUA e outros |
| **Google (Gemini API)** | Só o texto de cada pedido de IA, **quando você usa a IA na nuvem do Grifo**. Veja o aviso abaixo. | EUA e outros |
| **Mercado Pago** | Dados do pagamento que você informa a ele | Brasil |
| **Brevo** | Seu e-mail e o texto dos e-mails que enviamos | União Europeia |

> **Aviso sobre a IA na nuvem (beta).** Durante o beta usamos o **nível gratuito** da API do Google
> Gemini. Nesse nível, o Google **pode usar o texto enviado e as respostas para melhorar os produtos
> dele**, e pessoas podem revisar esse conteúdo. Por isso: **não escreva dados pessoais** (nome
> completo, CPF, endereço, saúde, dados de terceiros) nas dúvidas, nas falas da sala de aula ou em
> qualquer texto que vá para a IA na nuvem. O que o app manda por conta própria é conteúdo de estudo
> (tópico, questão, material). Quem não quiser esse tratamento pode usar o app sem a IA na nuvem
> (Ollama no PC ou as IAs da própria pessoa). Quando passarmos ao nível pago, este aviso muda e você
> é avisado no app. **[REVISAR]**

Transferência internacional (Supabase, Google): feita para executar o contrato com você e com
garantias contratuais dos fornecedores (LGPD, art. 33). **[REVISAR]**

As IAs que **você** conecta (Ollama no seu PC, Claude, ChatGPT ou uma chave de API sua) falam direto
do seu PC com elas, sem passar pelo Grifo Quest: valem os termos de cada uma.

## 5. Backup na nuvem

- **O que vai:** o banco de estudos inteiro, comprimido. **Não vão:** apostilas geradas, modelos de
  voz, programas baixados e backups locais.
- **Quanto fica:** as 5 cópias mais recentes. Depois que a assinatura termina, os backups ficam **30
  dias** (você pode restaurar nesse prazo) e então são **apagados**. Avisamos por e-mail no fim da
  assinatura e 7 dias antes de apagar.
- **Como apagar antes:** Configurações → Conta → apagar cada backup, ou peça em contato@.

## 6. Por quanto tempo guardamos

- Conta, perfil e conteúdo da comunidade: enquanto a conta existir. Ao excluir a conta, apagamos em
  até 30 dias, salvo o que a lei obrigar a guardar.
- Registros de pagamento: pelo prazo exigido pela legislação fiscal (em geral 5 anos).
- Uso da IA: 2 anos, para cobrança e prevenção de abuso. **[REVISAR]**
- Texto dos pedidos à IA: não guardamos o pedido; a resposta fica no servidor por até **1 dia**
  (para devolver a mesma resposta se o app repetir o pedido) e depois é apagada.

## 7. Seus direitos

Você pode pedir, a qualquer momento: confirmação e acesso aos seus dados, correção, anonimização ou
exclusão, portabilidade, informação sobre compartilhamento, e revogar consentimentos (LGPD, art. 18).
Peça em **contato@grifoquest.com.br**. Respondemos em até **2 dias úteis** e atendemos no prazo legal.
Você também pode reclamar à ANPD (www.gov.br/anpd).

## 8. Segurança

Conexões criptografadas (HTTPS). Senha e sessão da conta ficam no Cofre de Credenciais do Windows, não
em arquivo. No servidor, cada pessoa só acessa os próprios dados (regras de acesso no banco). Chaves
de serviço nunca vão dentro do app.

## 9. Crianças e adolescentes

O Grifo Quest é só para maiores de 18 anos. O cadastro pede a data de nascimento e recusa quem
tem menos de 18 (também ao entrar com o Google). Se soubermos de uma conta de menor de idade,
excluímos a conta e os dados dela.

## 10. Mudanças

Quando esta política mudar, o app mostra a versão nova e pede o seu aceite antes de continuar usando
a nuvem.
