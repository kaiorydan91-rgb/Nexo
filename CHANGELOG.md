# Changelog — Nexo 2.0

## Fase 3.1 — Correções e estabilização

- Corrigida a interpretação de valores monetários brasileiros: `1.234` é lido como milhar, `1.234,56` preserva os centavos e valores com agrupamento inválido são rejeitados.
- Adicionada leitura de magnitudes como `mil` e `milhão`, incluindo expressões como `2 mil`.
- Adicionada interpretação de números por extenso para quantidade de parcelas, incluindo dezenas compostas como `vinte e quatro`, respeitando o limite de 1 a 60.
- Propostas financeiras agora guardam referência às mensagens que as originaram e às mensagens usadas para esclarecer uma conta.
- Excluir uma mensagem que participa de uma proposta cancela a proposta e informa a pessoa.
- “Limpar conversa” cancela também o estado pendente do interpretador financeiro.
- Atualizado cache do service worker para `nexo-shell-v6`.
- Incluídos testes de regressão para valores, parcelas por extenso e cancelamento seguro de propostas.

## Fase 3 — Conversa conectada ao motor financeiro

- Criado `js/finance/interpreter.js`, interpretador local por regras, sem API ou modelo remoto.
- Conectadas consultas de saldos, contas, cartões, faturas, patrimônio, parcelas e totais do mês às tabelas financeiras estruturadas.
- Adicionados comandos de conversa para receitas, despesas, transferências, compras parceladas e pagamentos de fatura.
- Adicionado cadastro conversacional de contas e cartões.
- Adicionada resolução de ambiguidades de conta e confirmação explícita antes de gravar.
- Operações canceladas ou não confirmadas não alteram o livro-caixa.
- Mantido o interpretador anterior para intenções fora do escopo novo.
- Service worker atualizado para `nexo-shell-v6` e inclusão do interpretador no cache offline.
- Adicionados testes de interpretação, confirmação, cancelamento, consultas e seleção de conta.

## Fase 2 — Motor financeiro estruturado

- Adicionada aba Finanças com resumo de saldos, patrimônio, receitas, despesas e dívidas.
- Adicionado cadastro de contas com saldo inicial.
- Adicionados lançamentos de receitas e despesas vinculados a contas.
- Adicionadas transferências entre contas com dupla entrada no livro-caixa.
- Adicionados cartões com limite, fechamento e vencimento.
- Adicionadas compras parceladas, com divisão exata de centavos e datas estimadas.
- Adicionado pagamento total ou parcial de fatura, com alocação das parcelas.
- Adicionado cadastro manual de ativos e dívidas.
- Adicionada reversão protegida de lançamentos.
- Valores armazenados como inteiros em centavos.
- IndexedDB atualizado para versão 2.
- Backup atualizado para formato versão 2, incluindo tabelas financeiras; versão 1 continua compatível.
- Operações financeiras adicionadas ao histórico de auditoria.

## Fase 1 — Infraestrutura

- Modularização da aplicação, IndexedDB, migrações, backup/restauração, auditoria e calculadora segura.
