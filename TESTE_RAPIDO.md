# Teste rápido do Nexo 2.0 — sem mexer no código

Este roteiro serve para conferir as Fases 2 e 3. Use valores fictícios. Não precisa conectar banco, informar senha ou usar dados reais.

## Antes de começar

1. Se já existe uma versão do Nexo com seus registros, abra **Memória → Exportar backup** e guarde o arquivo.
2. Publique a nova versão enviando **todos os arquivos e pastas do ZIP** para a raiz do repositório do GitHub Pages. Não envie somente o `index.html`.
3. Abra a página publicada uma vez com internet e aguarde carregar.
4. Entre na aba **Finanças**.

## Teste 1 — contas

1. Em **Nova conta**, crie `Conta Principal`, tipo Conta corrente, saldo inicial `500`.
2. Crie outra conta chamada `Reserva`, com saldo inicial `0`.

Resultado esperado: o total em contas deve ser **R$ 500,00**.

## Teste 2 — transferência

1. Em **Transferir entre contas**, escolha Conta Principal como origem e Reserva como destino.
2. Informe `100` e confirme.

Resultado esperado:
- Conta Principal: **R$ 400,00**.
- Reserva: **R$ 100,00**.
- Total em contas: continua **R$ 500,00**.
- A transferência aparece no histórico, mas não aumenta receitas nem despesas.

## Teste 3 — despesa

1. Em **Registrar receita ou despesa**, escolha Despesa.
2. Informe `50`, categoria `Alimentação`, conta Conta Principal e a data de hoje.
3. Registre.

Resultado esperado:
- Conta Principal: **R$ 350,00**.
- Despesas do mês aumentam em **R$ 50,00**.

## Teste 4 — cartão e parcelas

1. Cadastre um cartão chamado `Cartão Teste`, limite `1000`, fechamento dia `25` e vencimento dia `5`.
2. Em **Compra no cartão**, registre uma compra de `90`, categoria `Compras`, em `3` parcelas.

Resultado esperado:
- Saldo da fatura: **R$ 90,00**.
- Aparecem três parcelas de **R$ 30,00**, com vencimentos estimados.
- Despesas do mês aumentam em **R$ 90,00**.
- O saldo da Conta Principal não muda por causa da compra no cartão.

## Teste 5 — pagamento de fatura

1. Em **Pagar fatura**, escolha Cartão Teste e Conta Principal.
2. Informe `30` e registre.

Resultado esperado:
- Conta Principal: **R$ 320,00**.
- Saldo da fatura: **R$ 60,00**.
- Uma parcela fica quitada.
- As despesas não aumentam novamente pelo pagamento da fatura.

## Teste 6 — persistência e backup

1. Atualize a página.
2. Volte à aba Finanças.
3. Confira se as contas, a compra, o cartão e as parcelas continuam lá.
4. Vá a **Memória → Exportar backup**.

Resultado esperado: os dados continuam após a atualização e o arquivo JSON exportado contém `formatVersion: 2` e a seção `finance`.

## Teste 7 — funcionamento offline

Depois de abrir a versão publicada com internet e aguardar o carregamento inicial:

1. Ative o modo avião ou desligue temporariamente a conexão.
2. Feche e reabra o Nexo (ou atualize a página, se o navegador permitir).
3. Abra Finanças e confira os dados.

Resultado esperado: o shell do PWA e os dados locais continuam disponíveis. O Nexo não precisa de internet para registrar esses dados.

## Se algum resultado for diferente

Não apague os dados do site e não restaure outro backup por cima. Exporte um backup, anote em qual teste ocorreu a diferença e guarde uma captura de tela da mensagem apresentada. Isso permite corrigir o problema sem perder os registros.


## Teste 8 — conversa conectada (Fase 3)

Faça estes testes depois de criar as contas `Conta Principal` e `Reserva` e o cartão `Cartão Teste` nos passos anteriores. Use valores fictícios.

1. Na conversa, envie `quanto tenho na conta Conta Principal?`. O Nexo deve responder com o saldo estruturado da conta.
2. Envie `gastei R$ 12 no mercado`. O Nexo deve mostrar uma proposta e não alterar nada ainda.
3. Responda `cancelar`. O lançamento não deve aparecer na aba Finanças.
4. Envie novamente `gastei R$ 12 no mercado` e responda `confirmar`. A despesa deve aparecer na aba Finanças e reduzir o saldo da conta escolhida.
5. Envie `transfira R$ 20 da Conta Principal para Reserva`. Confira origem e destino na proposta e responda `confirmar`.
6. Envie `comprei R$ 90 em 3 parcelas no cartão Cartão Teste`. Confirme a proposta e confira as três parcelas na aba Finanças.
7. Envie `qual é meu patrimônio?` e `quais são minhas parcelas em aberto?`. As respostas devem refletir os dados da aba Finanças.

Se houver mais de uma conta e o comando não indicar qual usar, o Nexo deve perguntar o nome da conta antes de apresentar a confirmação. Se a página for atualizada com uma proposta ainda pendente, a proposta deve ser descartada sem registrar operação.


## Teste 9 — valores brasileiros e parcelas por extenso (Fase 3.1)

Use uma conta e um cartão de teste. Antes de confirmar cada proposta, confira o valor e a quantidade de parcelas apresentados pelo Nexo.

1. Envie `gastei R$ 1.234 no mercado`. A proposta deve mostrar **R$ 1.234,00**, não R$ 1,23. Cancele.
2. Envie `gastei R$ 1.234,56 no mercado`. A proposta deve mostrar **R$ 1.234,56**. Cancele.
3. Envie `gastei 2 mil no mercado`. A proposta deve mostrar **R$ 2.000,00**. Cancele.
4. Envie `comprei R$ 240 em três parcelas no cartão Cartão Teste`. A proposta deve indicar **3 parcelas**. Cancele.
5. Envie `comprei R$ 240 em vinte e quatro parcelas no cartão Cartão Teste`. A proposta deve indicar **24 parcelas**. Cancele.

## Teste 10 — cancelamento por exclusão e limpeza da conversa (Fase 3.1)

1. Envie `gastei R$ 50 no mercado` e aguarde a proposta.
2. Mantenha pressionada a mensagem original e escolha **Apagar**. O Nexo deve informar que a proposta foi cancelada.
3. Envie `confirmar`. Nenhuma despesa deve ser criada.
4. Crie outra proposta com `recebi R$ 30`.
5. Vá à área **Memória**, escolha **Limpar conversa** e confirme.
6. Volte à conversa e envie `confirmar`. A operação anterior não deve ser registrada.



## Teste 11 — recuperação segura do armazenamento (Fase 3.1.1)

1. Atualize os arquivos pelo conteúdo completo do ZIP, sobrescrevendo os arquivos do aplicativo sem limpar o armazenamento do navegador.
2. Feche todas as abas e janelas instaladas do Nexo e abra novamente o GitHub Pages.
3. Confirme se o aviso de edição bloqueada desapareceu e se os dados existentes continuam presentes.
4. Faça um lançamento fictício de pequeno valor pela conversa; confira a proposta e só confirme se o resumo estiver correto.
5. Abra **Memória** e exporte um backup normal.
6. Não limpe os dados do navegador como tentativa de correção. Se o bloqueio continuar, use **Exportar cópia local de recuperação** na tela de aviso e guarde o arquivo antes de qualquer restauração.

A suíte automatizada também simula: banco existente em versão posterior, banco antigo que precisa do upgrade mínimo, banco posterior com estrutura incompatível e dados com versão futura compatíveis ou incompatíveis. O comportamento esperado é abrir sem downgrade quando a estrutura for reconhecida e preservar intactos os dados quando não for.
