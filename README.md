# Nexo 2.0 — Fase 3.1.1

PWA financeiro pessoal, local e offline. O Nexo interpreta mensagens com regras locais e agora possui um motor financeiro estruturado para contas, lançamentos, transferências, cartões, parcelas, ativos e dívidas. Não usa modelo remoto, API bancária ou serviço externo.

## Correção de armazenamento — Fase 3.1.1

A inicialização foi ajustada para detectar a versão do IndexedDB que já existe no aparelho. Um banco de versão superior não é rebaixado: ele só é aberto se as tabelas e chaves necessárias forem compatíveis. Bancos antigos são atualizados até o esquema mínimo necessário. Dados com número de versão futuro também podem ser usados quando os cinco arrays centrais e os campos essenciais mantêm o formato conhecido; a versão e campos extras são preservados. Se a estrutura não for compatível, o Nexo mantém o banco intacto, mostra o erro específico e permite exportar a cópia local bruta para diagnóstico.

Depois de publicar esta versão, feche todas as abas/janelas do Nexo e abra novamente o endereço do GitHub Pages. Não limpe os dados do site nem desinstale o PWA durante a recuperação.

## O que entrou na Fase 3

- **Conversa conectada ao motor financeiro:** mensagens em português agora consultam e preparam operações sobre as tabelas estruturadas da aba Finanças.
- **Consultas:** saldos por conta, lista de contas, cartões e faturas, patrimônio líquido, parcelas em aberto, receitas e despesas do mês e gastos por categoria.
- **Lançamentos por conversa:** receitas e despesas com valor, categoria inferida e conta; se houver mais de uma conta e nenhuma for indicada, o Nexo pergunta qual usar.
- **Transferências:** identifica conta de origem e destino, sem classificá-las como receita ou despesa.
- **Cartões:** compras parceladas e pagamentos de fatura; quando falta uma conta para pagar, pergunta qual deve ser usada.
- **Cadastro por conversa:** criação de conta com saldo inicial e cartão com limite, fechamento e vencimento.
- **Confirmação obrigatória:** nenhuma operação financeira nova é executada até o usuário responder “confirmar”; “cancelar” descarta a proposta. A mensagem mostra o resumo da operação antes de pedir confirmação.
- **Privacidade e execução local:** interpretação por regras determinísticas no próprio aparelho; nenhum texto é enviado a modelo remoto ou serviço externo.
- **Compatibilidade:** comandos que não pertencem ao novo conjunto financeiro continuam sendo encaminhados ao interpretador anterior.

## Correções e estabilização — Fase 3.1

- Valores em formato brasileiro: `R$ 1.234` é interpretado como mil duzentos e trinta e quatro reais; `R$ 1.234,56` preserva os centavos.
- Magnitudes: frases como `gastei 2 mil no mercado` são entendidas como R$ 2.000,00.
- Parcelas: o Nexo entende algarismos e números por extenso, por exemplo `3 parcelas`, `três parcelas` ou `vinte e quatro parcelas`.
- Segurança de confirmações: apagar a mensagem de origem ou uma mensagem de esclarecimento cancela a proposta; limpar a conversa também cancela qualquer proposta interna.
- O interpretador continua exigindo confirmação explícita antes de registrar uma operação.

## O que entrou na Fase 2

- **Contas:** conta corrente, poupança, dinheiro e conta de investimentos, com saldo inicial e saldo atualizado.
- **Receitas e despesas:** categoria, conta, data e observação; cada lançamento produz registros no livro-caixa.
- **Transferências:** movimentam duas contas em uma operação atômica e não são contabilizadas como receita nem despesa.
- **Cartões:** limite, fechamento, vencimento e saldo de fatura.
- **Compras parceladas:** divisão exata dos centavos, de 1 a 60 parcelas, com estimativa de vencimento baseada nos dias de fechamento e vencimento.
- **Pagamento de fatura:** reduz o saldo da conta e a dívida do cartão, sem contar uma segunda despesa; aloca pagamentos nas parcelas em aberto.
- **Ativos e dívidas:** valores atuais entram no cálculo de patrimônio líquido.
- **Patrimônio:** soma saldos das contas e ativos e subtrai dívidas e faturas de cartão.
- **Reversão protegida:** exclusão de lançamentos tenta reverter os saldos e bloqueia operações que causariam inconsistência.
- **Auditoria:** operações financeiras registram alterações no histórico local.
- **Backup versão 2:** exporta e restaura tanto os dados antigos do Nexo quanto as novas tabelas financeiras. Backups da versão 1 continuam aceitos; ao restaurar um backup antigo, os dados financeiros estruturados ficam vazios.
- **Centavos inteiros:** valores financeiros estruturados são armazenados como inteiros em centavos para evitar erros de ponto flutuante.

## Como usar

Você pode usar a aba **Finanças** ou conversar com o Nexo. Exemplos de comandos reconhecidos:

- `crie uma conta chamada Principal com saldo inicial de R$ 500`
- `gastei R$ 35 no mercado`
- `recebi R$ 200 na conta Principal`
- `transfira R$ 100 da Principal para Reserva`
- `comprei R$ 240 em 3 parcelas no cartão Nubank`
- `paguei R$ 100 da fatura do cartão Nubank pela conta Principal`
- `quanto tenho na conta Principal?`
- `quanto gastei este mês?`
- `qual é meu patrimônio?`

Quando houver ambiguidade, o Nexo pergunta qual conta ou cartão usar. Para registrar, responda `confirmar`; para desistir, responda `cancelar`.

Abra a aba **Finanças**:

1. Cadastre suas contas e informe o saldo inicial real.
2. Registre receitas e despesas na conta correspondente.
3. Use Transferir para mover dinheiro entre suas próprias contas.
4. Cadastre cartões com limite, dia de fechamento e dia de vencimento.
5. Registre compras no cartão e escolha o número de parcelas.
6. Ao pagar uma fatura, registre o pagamento para reduzir a dívida e o saldo da conta.
7. Cadastre ativos e dívidas que ainda não estejam representados nos saldos das contas.

**Atenção à dupla contagem:** não cadastre em Ativos um investimento que já esteja contabilizado como saldo de uma conta. Ativos serve para bens e valores fora das contas cadastradas, como um veículo ou imóvel. Cartões já são contabilizados como passivos automaticamente.

## Regras contábeis adotadas

- Receita aumenta o saldo da conta e entra no total de receitas.
- Despesa reduz o saldo da conta e entra no total de despesas.
- Transferência reduz uma conta e aumenta outra; não altera o total de receitas ou despesas.
- Compra no cartão aumenta a despesa e o saldo devedor do cartão, sem reduzir imediatamente o saldo bancário.
- Pagamento da fatura reduz o saldo bancário e a dívida do cartão, sem duplicar a despesa da compra.
- O patrimônio líquido é: saldos das contas + ativos − dívidas − faturas em aberto.

## Parcelas e faturas

As datas de vencimento são **estimativas** com base no dia de fechamento e vencimento informados. O cálculo não representa necessariamente todas as regras específicas de um emissor de cartão, feriados ou compras processadas com atraso. Confira a fatura real do banco. O sistema não acessa bancos nem confirma pagamentos automaticamente.

## Armazenamento e privacidade

- Os dados ficam no IndexedDB deste navegador e aparelho.
- O Nexo não sincroniza automaticamente entre dispositivos. Exporte o backup em um aparelho e importe no outro.
- O backup JSON contém registros financeiros e não é criptografado. Guarde-o em local privado.
- Não armazene senhas bancárias, códigos de acesso ou números completos de cartões.
- Limpar os dados do site/navegador pode apagar os dados locais. Faça backups periódicos.
- Se o navegador não oferecer IndexedDB, o módulo financeiro estruturado fica indisponível; o modo de compatibilidade preserva apenas os dados antigos do Nexo.

## Publicar no GitHub Pages

1. Extraia o ZIP.
2. Envie **todo o conteúdo da pasta `Nexo_2.0_Fase_3`** para a raiz do repositório.
3. Em GitHub → Settings → Pages, selecione a branch `main` e a pasta `/(root)`.
4. Abra a página publicada por HTTPS.
5. A primeira abertura com internet instala o cache do PWA. Depois disso, o núcleo funciona offline.

Não publique apenas o `index.html`: os arquivos de `css/`, `js/` e `icons/` são necessários.

## Roteiro manual

Para conferir as telas sem precisar mexer no código, siga [TESTE_RAPIDO.md](TESTE_RAPIDO.md). Ele usa valores fictícios e informa os resultados esperados para contas, transferências, despesas, cartões, parcelas, backup e modo offline.

## Testes automatizados

Com Node.js instalado, na raiz do projeto execute:

```bash
node --check js/storage/database.js
node --check js/finance/engine.js
node --check js/finance/interpreter.js
node --check js/app.js
node --test tests/*.test.cjs tests/smoke.test.js
```

A suíte desta entrega contém 98 testes automatizados, cobrindo regras do motor financeiro, interpretação de valores brasileiros, parcelas por extenso, cancelamento de propostas, centavos, transferências, cartões, pagamentos, reversões, backups, migrações, calculadora, consultas, gráficos, catálogo e referências locais.

## Limites desta fase

- A interpretação é baseada em regras e padrões conhecidos, não é um modelo de linguagem generativo. Frases fora dos padrões podem não ser entendidas; nesses casos, use a aba Finanças.
- A interpretação cobre os comandos descritos acima. Datas personalizadas em mensagens, edição por conversa, exclusão por conversa e relatórios com períodos arbitrários ainda não fazem parte desta fase.
- Uma proposta de confirmação fica apenas em memória enquanto a página está aberta. Se atualizar ou fechar a página antes de confirmar, ela não será executada e será necessário enviar o comando novamente.
- O interpretador novo não migra nem mistura automaticamente lançamentos antigos da conversa com o livro-caixa estruturado; os dados antigos continuam disponíveis no modo anterior.
- Ainda não há importação automática de extratos, integração bancária, sincronização entre dispositivos, orçamento por categoria, recorrências automáticas ou conciliação bancária.
- As datas das parcelas são projeções, não confirmações do emissor do cartão.
- A auditoria automatizada foi executada em Node.js. A tentativa de abrir o site em Chromium headless neste ambiente foi bloqueada pela política local do navegador, então não foi possível concluir um teste real de interface/IndexedDB aqui.
