# Auditoria técnica — Nexo 2.0, Fase 3.1.1

## Escopo revisado

- `index.html`, manifesto, CSS e service worker.
- Persistência IndexedDB e atualização do banco para versão 2.
- Motor financeiro em `js/finance/engine.js` e interpretador em `js/finance/interpreter.js`.
- Interface da aba Finanças e integração da conversa em `js/app.js`.
- Compatibilidade de backup versão 1 e backup completo versão 2.
- Testes automatizados herdados da Fase 1 e novos testes financeiros.

## Verificações realizadas

- `node --check` em todos os arquivos JavaScript de `js/` e `tests/`, além de `service-worker.js`.
- `node --test tests/*.test.cjs tests/smoke.test.js`.
- Resultado da versão corrigida: **98 testes aprovados, 0 falhas**.
- Verificação dos arquivos locais referenciados pelo HTML e service worker.
- Verificação de ausência de `eval()` e `new Function()`.
- Testes de regras de conta, receita, despesa, transferências, limite de cartão, parcelas, pagamentos parciais, reversões e patrimônio líquido.
- Testes do interpretador: leitura de valores em notação brasileira (milhar e centavos), expressões como “2 mil”, parcelas com números por extenso, seleção de conta, consulta do livro-caixa estruturado, transferências, compras parceladas, pagamento de fatura, confirmação e cancelamento.
- Testes de segurança de pendências: apagar a mensagem de origem cancela a proposta correspondente; limpar a conversa cancela qualquer proposta do novo interpretador; respostas “confirmar” posteriores não executam operações canceladas.
- Testes de validação do backup financeiro, vínculos entre registros e compatibilidade com backup antigo.

## Regras protegidas pelos testes

1. Todos os valores financeiros estruturados usam centavos inteiros.
2. Uma despesa não pode deixar uma conta negativa.
3. Transferências exigem duas contas diferentes e saldo suficiente; não entram em receita/despesa.
4. Compras no cartão aumentam a despesa e o passivo do cartão.
5. O pagamento da fatura reduz conta e passivo, sem duplicar a despesa.
6. Parcelas somam exatamente o valor da compra, inclusive quando há centavos residuais.
7. O pagamento pode quitar parcialmente uma parcela; a exclusão do pagamento reverte a alocação.
8. Exclusões são bloqueadas quando a reversão deixaria os dados inconsistentes.
9. O backup versão 2 inclui tabelas financeiras e valida referências entre contas, cartões, lançamentos, livro-caixa e parcelas.
10. Operações financeiras são gravadas em transação IndexedDB e registradas no histórico de auditoria.

## Correções da Fase 3.1

1. O parser de moeda agora trata `1.234` como R$ 1.234,00 e `1.234,56` como R$ 1.234,56, com validação de agrupamento e precisão de centavos.
2. Expressões como `2 mil` e `1,5 mil` são reconhecidas nos valores das operações conversacionais.
3. Quantidades de parcelas podem ser escritas em algarismos ou por extenso, incluindo dezenas compostas, por exemplo `três` e `vinte e quatro`. A faixa permitida continua sendo de 1 a 60.
4. Cada proposta financeira fica vinculada às mensagens que a originaram e às respostas de esclarecimento. Apagar qualquer uma dessas mensagens cancela a pendência.
5. O botão “Limpar conversa” também cancela o estado interno do novo interpretador, não apenas a proposta do interpretador legado.
6. O cache do service worker foi atualizado para `nexo-shell-v7`, invalidando o cache anterior após a ativação da nova versão.

## Correção de armazenamento — Fase 3.1.1

1. A abertura do IndexedDB não solicita mais cegamente a versão 2. Primeiro consulta a versão já existente sem passar versão, evitando `VersionError` quando o aparelho contém um banco criado por uma versão posterior.
2. Bancos abaixo da versão mínima exigida são atualizados para a versão 2, criando apenas object stores ausentes.
3. Bancos de versão superior são aceitos sem downgrade quando as tabelas e key paths necessários são compatíveis. Se a estrutura não for compatível, a abertura é recusada sem apagar ou reescrever tabelas.
4. A validação confere a existência dos object stores e seus `keyPath`/`autoIncrement` esperados antes de usar o banco.
5. A tela de bloqueio agora mostra os dois erros envolvidos (IndexedDB e cópia de compatibilidade) em vez de atribuir genericamente a falha à cópia local.
6. Quando o armazenamento permanece bloqueado, a interface oferece exportação bruta da chave `nexo_offline` sem alterá-la e uma opção para tentar abrir novamente.
7. Migrações de dados com versão numérica posterior à versão do aplicativo são aceitas apenas quando os cinco arrays centrais e os campos essenciais mantêm o formato conhecido; o número da versão e campos adicionais são preservados. Formatos futuros incompatíveis continuam bloqueados, sem descarte de registros.
8. As suítes `tests/storage-recovery.test.cjs` e `tests/migration-forward.test.cjs` simulam banco mais novo, banco antigo que precisa de upgrade, banco incompatível e dados de versão futura compatíveis/incompatíveis. Todos os seis testes específicos passaram.

## Limites conhecidos

- O interpretador é determinístico, baseado em padrões; não possui compreensão aberta de linguagem natural como um LLM. Comandos não reconhecidos devem ser feitos pela aba Finanças ou reformulados usando os exemplos do README.
- As propostas ficam em memória durante a sessão; recarregar a página descarta a proposta sem executá-la.
- A integração conversacional cobre as operações e consultas listadas no README. Edição/exclusão por conversa, datas personalizadas e relatórios de períodos arbitrários ainda não estão implementados.
- Não foi possível completar teste real de interface em navegador: a tentativa de navegação com Chromium headless retornou `ERR_BLOCKED_BY_ADMINISTRATOR` neste ambiente. Portanto, não afirmamos que o fluxo visual/IndexedDB foi validado em navegador real.
- Datas de parcelas são estimadas a partir dos dias de fechamento e vencimento e podem diferir das regras reais do emissor.
- Ativos e passivos são informados manualmente; não há avaliação automática nem integração com instituições financeiras.
- Para evitar dupla contagem, bens cadastrados em Ativos não devem repetir valores já somados nos saldos das contas.

## Resultado da regressão

A suíte automatizada inclui testes dos problemas de interpretação, cancelamento e compatibilidade do armazenamento. Resultado final desta versão: **98 testes aprovados, 0 falhas**, com o comando `node --test tests/*.test.cjs tests/smoke.test.js`.

## Próximos passos recomendados

- Fase 4: análises, orçamentos e projeções com dados do novo livro-caixa.
- Testes de navegador em Android/Chrome e desktop antes de usar a aplicação como registro financeiro principal.
