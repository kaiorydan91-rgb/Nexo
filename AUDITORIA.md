# Auditoria técnica — Nexo 2.0, Fase 6.0 revisada

## Escopo verificado

- Arquivos da aplicação: HTML, CSS, manifesto, service worker, interface, interpretador, motor financeiro, banco IndexedDB, migrações e catálogo local.
- Fluxos de contas, receitas, despesas, transferências, cartões, parcelas, pagamentos, ativos, dívidas, orçamentos, metas, recorrências, histórico, edição, CSV e backups.
- Referências locais de arquivos, compatibilidade de esquema, serialização e recuperação.

## Problemas encontrados e corrigidos nesta auditoria

1. **Exclusão de conta com recorrência:** a rotina verificava saldo e lançamentos, mas não verificava regras recorrentes nem vínculos remanescentes no livro-caixa. Agora a exclusão é bloqueada enquanto existir qualquer vínculo.
2. **Exclusão de cartão com parcelas órfãs:** a rotina agora também verifica parcelas vinculadas, não apenas transações e saldo.
3. **Seleção ambígua no interpretador:** nomes parciais podiam selecionar a primeira conta/cartão compatível. Agora um nome parcial só é aceito quando produz um único resultado; esclarecimentos exigem o nome exato. A seleção de conta por mensagem prioriza o nome completo mais específico.
4. **Resumo após esclarecimento:** quando o Nexo pedia a conta ou cartão, a proposta seguinte podia exibir `undefined` no resumo. Agora o resumo é reconstruído com a opção escolhida antes de solicitar confirmação.
5. **Quantidade de parcelas e intervalo:** `0` era convertido silenciosamente para o padrão `1` em compras parceladas e recorrências. Agora zero ou valores fracionados são rejeitados pelas regras correspondentes.
6. **Totais de orçamento:** o acumulador não detectava estouro de precisão segura. Agora a consulta interrompe com erro explícito em vez de apresentar total impreciso.
7. **Tipos patrimoniais inválidos:** criação/edição de ativos e dívidas agora rejeita qualquer tipo diferente de `asset` e `liability`.
8. **Backups incompletos:** o validador agora exige nome/tipo mínimos e saldos não negativos em contas, nome em cartões/ativos/dívidas e os campos `active` e `anchorDay` nas recorrências. Registros incompletos são recusados antes da restauração.
9. **Recuperação do armazenamento:** antes, a exportação da tela de bloqueio consultava apenas `localStorage`, mesmo quando os dados financeiros estavam exclusivamente no IndexedDB. Agora o botão tenta ler em modo somente leitura todas as object stores do banco existente, mesmo que o esquema falhe na validação normal, e inclui também a chave `nexo_offline` quando acessível. O arquivo é um pacote bruto para recuperação técnica; **não** deve ser importado pelo restaurador normal de backups.
10. **Cache do PWA:** o nome do cache foi atualizado para `nexo-shell-v10`, evitando reutilização dos arquivos da revisão anterior.
11. **Backup inconsistente em operações concorrentes:** a exportação lia o módulo financeiro e o estado da conversa em transações separadas. Agora todos os dados são lidos em uma única transação somente leitura.
12. **Parcelas zeradas:** valores de poucos centavos podiam ser parcelados em mais parcelas do que centavos disponíveis, gerando parcelas de valor zero e backups inválidos. Agora essa entrada é rejeitada.
13. **Entrada monetária em metas:** o campo de contribuição não interpretava valores com separador brasileiro de milhar, como `1.000,50`. Agora a normalização aceita os formatos brasileiros usuais e rejeita formatos ambíguos/inválidos.
14. **Precisão em relatórios:** os acumuladores de categoria/mês agora verificam estouro de inteiros seguros em vez de retornar totais imprecisos.
15. **Restauração de backup legado:** ao restaurar backup v1 sem módulo financeiro, a confirmação agora informa explicitamente que os registros estruturados existentes serão substituídos; a contagem inclui contas, metas, orçamentos e recorrências, não apenas lançamentos.
16. **Caixas antigas e precisão:** ajustes sem nome agora são rejeitados; operações que acumulam saldo passam a somar centavos inteiros e bloqueiam resultados fora da precisão segura. Prazos negativos de metas também são recusados.

## Testes executados

- `node --test tests/*.test.cjs tests/smoke.test.js` — **133 aprovados, 0 falhas**.
- `node --check` em todos os arquivos JavaScript da aplicação e do service worker.
- Verificação de JSON do manifesto e testes de referências locais de HTML/manifesto/service worker.
- Novos testes de regressão para exclusão com recorrências, nomes ambíguos, resumo após esclarecimento, escolha de cartão, validação de backup, exportação bruta e backup consistente do IndexedDB, quantidade/intervalo zero ou parcelas zeradas, tipos patrimoniais, saldos negativos em backups, precisão de relatórios e entrada monetária brasileira, ajustes de caixas sem nome e soma de saldos fora da precisão segura.

## Limitações que permanecem

- **Não foi possível concluir um teste visual em Chrome/Android neste ambiente.** A tentativa de iniciar Chromium não terminou de forma confiável. Os testes de IndexedDB são simulados; a exportação bruta precisa ser conferida em um navegador real com dados reais antes de depender dela como única cópia.
- A validação de CSS é estática e baseada nos testes existentes; não houve renderização visual no navegador nesta auditoria.
- Não é possível provar ausência de todos os bugs por meio de testes finitos. Os 133 testes cobrem os cenários incluídos, mas não substituem uso real em Android/desktop.
- O arquivo de recuperação bruta serve para análise técnica e preservação de dados; o backup normal JSON continua sendo o mecanismo suportado para restauração comum.

## Resultado

A revisão encontrou e corrigiu defeitos adicionais além dos 112 testes herdados da Fase 6.0. A suíte passou a **133/133**. A versão foi atualizada para o cache `nexo-shell-v10`. Ainda falta validação manual no navegador onde o Nexo é utilizado; não se deve limpar dados do site nem desinstalar o PWA como tentativa de correção.
