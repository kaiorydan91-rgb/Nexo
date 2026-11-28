# Nexo 2.0 — Fase 6.0

Assistente financeiro pessoal em PWA, **local e offline**, sem modelo remoto, API bancária, rastreamento externo ou sincronização automática. O núcleo usa IndexedDB e mantém os dados no navegador/aparelho. A conversa continua sendo interpretada por regras locais e operações financeiras exigem confirmação explícita.

## O que está incluído até a Fase 6

### Fases 1–3.1.1 — base, motor financeiro e conversa

- Armazenamento local IndexedDB, migrações não destrutivas, cópia de compatibilidade, histórico de auditoria e backup/restauração.
- Contas, receitas, despesas, transferências, cartões, compras parceladas, pagamentos de fatura, ativos, dívidas e patrimônio líquido.
- Livro-caixa com valores em centavos inteiros, transações atômicas e reversões protegidas.
- Conversa em português com consultas e operações financeiras por regras. O Nexo apresenta a proposta e só grava depois de `confirmar`; `cancelar` descarta.
- Correções para valores brasileiros, magnitudes como `2 mil`, parcelas por extenso e cancelamento de propostas após apagar mensagens ou limpar a conversa.
- Recuperação do IndexedDB sem downgrade: bancos antigos são atualizados; bancos de versão posterior só são usados quando a estrutura necessária é compatível. Bancos incompatíveis permanecem intactos.

### Fase 4 — análises e relatórios

- Resumo de receitas, despesas, resultado e quantidade de lançamentos em um período escolhido.
- Filtro de data inicial e final.
- Despesas agrupadas por categoria e movimento mensal.
- Análises calculadas a partir do livro-caixa financeiro estruturado, sem misturar transferências ou pagamentos de fatura com despesas.

### Fase 5 — planejamento financeiro

- Orçamentos mensais por categoria, com total gasto, saldo restante e alerta visual quando o limite é ultrapassado.
- Metas com valor-alvo, prazo opcional, progresso e contribuições manuais.
- Recorrências semanais, mensais e anuais para receitas ou despesas.
- Recorrências **não são lançadas automaticamente**: quando a data chega, o Nexo oferece o botão para registrar a ocorrência. Isso evita gravar movimentações sem sua autorização.
- Metas registram progresso para acompanhamento; não movimentam contas e não são somadas novamente ao patrimônio líquido.

### Fase 6 — controle de registros, exportação e atualização confiável

- Histórico financeiro com busca por categoria, conta ou observação e filtros por tipo e período.
- Edição protegida de receitas e despesas simples, recalculando o saldo da conta e o livro-caixa na mesma transação.
- Exclusão com reversão de saldo. Operações que não podem ser revertidas com segurança são bloqueadas.
- Exportação dos lançamentos em CSV, incluindo conta/origem, destino, cartão e observação.
- Backup JSON ampliado para incluir orçamentos, metas e recorrências, mantendo compatibilidade com backups antigos versão 1 e versão 2.
- Migração do banco local para a versão 3, criação de estruturas ausentes e validação dos dados de planejamento durante a restauração.
- Cache do PWA `nexo-shell-v10`; durante a instalação, os arquivos locais são solicitados com revalidação para evitar reutilizar uma cópia antiga do cache HTTP.

## Como usar

1. Abra **Finanças** e cadastre uma conta com o saldo inicial real.
2. Registre receitas, despesas e transferências. Cadastre cartões para compras parceladas e pagamentos de fatura.
3. Use **Análises e relatórios** para consultar um intervalo de datas.
4. Em **Planejamento**, crie limites por categoria, metas e lançamentos recorrentes.
5. Quando uma recorrência estiver na data, toque em **Registrar ocorrência** para confirmar o lançamento.
6. Use **Histórico de lançamentos** para pesquisar, editar receitas/despesas simples, excluir registros reversíveis ou exportar CSV.
7. Em **Memória → Dados e segurança**, exporte backups JSON periodicamente.

Exemplos de comandos na conversa:

- `crie uma conta chamada Principal com saldo inicial de R$ 500`
- `gastei R$ 35 no mercado`
- `recebi R$ 200 na conta Principal`
- `transfira R$ 100 da Principal para Reserva`
- `comprei R$ 240 em 3 parcelas no cartão Nubank`
- `paguei R$ 100 da fatura do cartão Nubank pela conta Principal`
- `quanto tenho na conta Principal?`
- `quanto gastei este mês?`
- `qual é meu patrimônio?`

Quando houver ambiguidade, o Nexo pergunta qual conta ou cartão usar. Operações novas exigem confirmação.

## Regras e limites importantes

- Os dados ficam no navegador e aparelho atuais. Não há sincronização automática entre dispositivos; use backup para transferir dados.
- O backup JSON contém informações financeiras e **não é criptografado**. Guarde-o em local privado. Se a tela indicar armazenamento bloqueado, use “Exportar cópia bruta de recuperação”; esse arquivo preserva tabelas locais para análise técnica, mas não é importável pelo restaurador comum.
- Não armazene senhas bancárias, códigos de acesso nem números completos de cartões.
- Não há integração com bancos, importação automática de extratos ou conciliação bancária.
- O interpretador é determinístico, baseado em padrões; ele não é um modelo generativo e pode não compreender frases fora dos comandos conhecidos.
- Propostas da conversa ficam na memória da sessão e são descartadas ao recarregar a página, sem executar a operação.
- A edição direta do histórico fica restrita a receitas e despesas simples. Transferências, compras no cartão e pagamentos de fatura devem ser revertidos pelo mecanismo protegido e, quando necessário, registrados novamente.
- As datas de parcelas são estimativas, não previsões garantidas do emissor do cartão.
- Recorrências são lembretes com lançamento manual; o Nexo não movimenta dinheiro sem uma ação do usuário.
- Metas são indicadores de progresso, não contas ou ativos. Evite duplicar valores ao cadastrar ativos que já estejam incluídos nos saldos de contas.

## Publicar no GitHub Pages

1. Antes de substituir uma versão já usada, exporte um backup em **Memória → Dados e segurança**.
2. Extraia o ZIP e envie **todo o conteúdo da pasta `Nexo_2.0_Fase_6.0`** para a raiz do repositório do GitHub Pages, sobrescrevendo os arquivos correspondentes.
3. Em GitHub → Settings → Pages, mantenha a branch e a pasta que já publicam seu site (normalmente `main` e `/(root)`).
4. Abra a página publicada por HTTPS com internet. O service worker `v9` deve instalar o novo shell e revalidar os arquivos locais.
5. Feche outras abas/instalações do Nexo e abra novamente o endereço publicado. Não limpe o armazenamento nem desinstale o PWA como tentativa de atualização.

Não publique apenas o `index.html`: `css/`, `js/`, `icons/`, `manifest.webmanifest` e `service-worker.js` são necessários.

## Testes automatizados

Com Node.js instalado, execute na raiz do projeto:

```bash
node --check js/storage/database.js
node --check js/storage/migrations.js
node --check js/finance/engine.js
node --check js/finance/interpreter.js
node --check js/app.js
node --check service-worker.js
node --test tests/*.test.cjs tests/smoke.test.js
```

A suíte desta entrega contém **133 testes aprovados**, cobrindo motor financeiro, transferências, cartões, parcelas, pagamentos, reversões, conversa, migrações, recuperação de IndexedDB, relatórios, orçamentos, metas, recorrências, edição de lançamentos, backups e cache do PWA.

Para conferir as funções dentro da interface, siga [TESTE_RAPIDO.md](TESTE_RAPIDO.md). O teste real em Chrome/Android ainda precisa ser feito no seu aparelho: neste ambiente não foi possível executar o Chromium de forma confiável. Portanto, 133 testes automatizados aprovados não equivalem a uma validação visual no dispositivo.
