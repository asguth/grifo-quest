# Como contribuir

Obrigado pelo interesse! **Por enquanto, contribuições externas de código (pull requests) não
são aceitas**: o acordo de contribuição abaixo ainda está em revisão jurídica. Issues são muito
bem-vindas: erros, ideias, questões com problema e editais que o app não leu.

Quando os PRs abrirem, cada contribuição de código vai precisar das **duas** coisas abaixo. Elas
servem a fins diferentes e uma não substitui a outra.

---

## 1. DCO: de onde veio o código

O [Developer Certificate of Origin](https://developercertificate.org/) só atesta que você tem o
direito de enviar aquele código (você escreveu, ou ele vem de uma licença compatível). Ele não
transfere nem amplia direitos.

Assine cada commit com `-s`:

```sh
git commit -s -m "Corrige a leitura de edital com tabela"
```

Isso acrescenta a linha `Signed-off-by: Seu Nome <seu@email>`, que precisa ser o seu nome real e
um e-mail seu.

## 2. CLA: permissão para relicenciar

O DCO **não** autoriza o titular do projeto a relicenciar a sua contribuição (por exemplo, para
oferecer o código sob outra licença além da AGPL). Para isso existe o acordo abaixo.

> **[REVISAR COM ADVOGADO]** Rascunho. Não vale até ser revisado e publicado numa versão final.

### Acordo de Licença de Contribuição do Grifo Quest (rascunho)

Entre você ("Contribuidor") e Alberto Guth (GT Design) ("Titular"), sobre contribuições ao
repositório `asguth/grifo-quest`.

1. **Contribuição.** Qualquer código, documentação ou outro material que você enviar ao projeto
   por pull request, patch ou outro meio, a partir da sua aceitação deste acordo.
2. **Direitos autorais continuam seus.** Você mantém a titularidade da sua Contribuição.
3. **Licença ao Titular.** Você concede ao Titular uma licença mundial, não exclusiva, gratuita,
   perpétua e irrevogável para usar, reproduzir, modificar, distribuir, sublicenciar e
   **relicenciar** a Contribuição, inclusive sob licenças diferentes da AGPL-3.0 e em produtos
   comerciais.
4. **Licença de patente.** Você concede ao Titular e a quem receber o software uma licença de
   patente nos mesmos termos, limitada às suas patentes que a Contribuição infringiria.
5. **Compromisso com o código aberto.** Enquanto o Titular distribuir o Grifo Quest, a versão
   que inclui a Contribuição continuará disponível sob a AGPL-3.0 (ou licença OSI equivalente).
6. **Garantias.** Você declara que a Contribuição é original sua ou que tem o direito de
   enviá-la, e que o seu empregador (se houver) autorizou o envio ou não tem direitos sobre ela.
7. **Sem garantia.** A Contribuição é fornecida "no estado em que se encontra".
8. **Aceite.** Por um comentário no pull request ou por ferramenta de assinatura indicada pelo
   Titular.

---

## Convenções do código

Veja o [`CLAUDE.md`](CLAUDE.md) (arquitetura e regras) e o [`ROADMAP.md`](ROADMAP.md). Em resumo:
sem `unwrap()` fora de testes, sem `any` no TypeScript, textos da interface em pt-BR, e
`cargo clippy --workspace --all-targets`, `cargo test --workspace`, `pnpm test` e `pnpm build`
sem erro nem aviso.

Arquivos novos levam o cabeçalho `// SPDX-License-Identifier: AGPL-3.0-only`.
