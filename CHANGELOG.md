# Histórico de versões — Nexo 2.0

## Fase 6.0 — consolidação e controle avançado

- Conectado o armazenamento de recorrências ao snapshot, às operações atômicas, à exportação e à restauração do backup.
- Backup JSON ampliado com recorrências; backups v2 anteriores que ainda não possuem essa lista continuam compatíveis.
- Validação adicional de orçamento, meta, recorrência e vínculos com contas ao restaurar backup. Corrigido também o validador para aceitar corretamente transferências e compras no cartão sem `accountId` direto, mantendo a validação de origem/destino, cartão e livro-caixa.
- Histórico com busca, filtros de tipo/período, exportação CSV e edição protegida de receitas/despesas simples.
- Reversões existentes preservadas para transferências, cartões e pagamentos; alterações que causariam inconsistência são bloqueadas.
- Atualização de esquema IndexedDB para a versão 3, permitindo completar tabelas ausentes em bancos antigos sem apagar registros.
- Service worker atualizado para `nexo-shell-v8`, com revalidação dos recursos durante a instalação e verificação de atualização ao registrar o worker.

## Fase 5 — planejamento financeiro

- Orçamentos mensais por categoria, com acompanhamento de gasto e saldo do limite.
- Metas com alvo, prazo opcional e progresso atualizado por contribuições.
- Recorrências semanais, mensais e anuais para receitas/despesas.
- Nenhuma recorrência é lançada automaticamente; o registro exige ação manual.
- Metas não alteram saldos nem patrimônio para evitar dupla contagem.

## Fase 4 — análises e relatórios

- Resumo por intervalo de datas com receitas, despesas, resultado e total de lançamentos.
- Ranking de despesas por categoria e movimento mensal.
- Relatórios calculados a partir do livro-caixa estruturado.

## Fase 3.1.1 — recuperação do armazenamento

- Abertura do IndexedDB sem solicitar cegamente a versão 2.
- Upgrade mínimo para bancos antigos e validação de tabelas/key paths.
- Aceitação de bancos mais novos quando a estrutura necessária é compatível; recusa não destrutiva quando é incompatível.
- Exportação bruta da cópia local em caso de bloqueio.
- Testes de recuperação e de migração com dados em versões futuras.

## Fase 3.1 — correções e estabilização

- Parser de valores brasileiros com separador de milhar e centavos.
- Leitura de magnitudes como `mil` e `milhão` e números por extenso em parcelas.
- Cancelamento de propostas ao apagar mensagens envolvidas ou limpar a conversa.

## Fase 3 — conversa conectada ao motor financeiro

- Consultas de saldos, contas, cartões, faturas, parcelas, patrimônio e totais.
- Preparação de receitas, despesas, transferências, compras parceladas, pagamentos de fatura e cadastros por conversa.
- Confirmação obrigatória antes de gravar operações.

## Fase 2 — motor financeiro estruturado

- Contas, receitas, despesas, transferências, cartões, parcelas, ativos, dívidas e patrimônio líquido.
- Centavos inteiros, operações atômicas, auditoria e backup versão 2.

## Fase 1 — infraestrutura

- Aplicação PWA local, armazenamento, migrações, backup/restauração, histórico e calculadora segura.


## Revisão de auditoria — correções pós-Fase 6.0

- Bloqueada a remoção de contas ainda referenciadas por recorrências ou pelo livro-caixa, e de cartões com parcelas vinculadas.
- A seleção de contas/cartões por nome parcial não escolhe mais silenciosamente o primeiro resultado quando há ambiguidade; a confirmação agora exibe o resumo correto após a escolha.
- Compra parcelada rejeita quantidade zero/fracionada; recorrência rejeita intervalo zero; validação patrimonial recusa tipos desconhecidos.
- Totais de orçamento interrompem ao exceder a precisão segura de inteiros.
- Parser de backup exige identificação mínima de contas, cartões, ativos, dívidas e campos de estado de recorrências.
- A recuperação bruta agora tenta exportar, em modo somente leitura, todas as tabelas do IndexedDB junto com a cópia de compatibilidade do localStorage, sem exigir que a validação normal do banco passe.
- Backup JSON agora captura o estado principal, o histórico e todas as tabelas financeiras em uma única transação somente leitura, evitando snapshots de momentos diferentes.
- Compra parcelada rejeita quantidade de parcelas maior que o total em centavos, evitando parcelas zeradas que invalidavam o próprio backup.
- Entrada de valores para contribuições de metas aceita notação brasileira com separador de milhar e centavos (ex.: `1.000,50`).
- Relatórios verificam a precisão segura dos acumuladores por categoria e por mês.
- A restauração de backup legado v1 avisa explicitamente que não contém o módulo financeiro e que substituirá as tabelas atuais.
- Cache do PWA atualizado para `nexo-shell-v10` (substitui o cache da versão v9).
- Ajustes do módulo antigo de caixas agora usam centavos inteiros, recusam nome vazio e bloqueiam estouros; prazos negativos de metas são rejeitados.
- A validação de backup também recusa saldos bancários negativos e alerta antes de substituir dados financeiros ao restaurar um backup v1.
- Suíte revisada: **133/133 testes aprovados**.
