const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../js/finance/engine.js'),'utf8');
const stores=['accounts','transactions','ledger_entries','cards','installments','assets','liabilities','budgets','goals','debts','recurring'];
let data;
function reset(){data=Object.fromEntries(stores.map(k=>[k,[]]));}
const storage={financeSnapshot:async()=>structuredClone(data),financeAtomic:async fn=>{const draft=structuredClone(data);const result=fn(draft);data=draft;return result}};
const fakeCrypto={randomUUID:(()=>{let i=0;return()=>`id-${++i}`})()};
const context={window:{},NexoStorage:storage,crypto:fakeCrypto,globalThis:{crypto:fakeCrypto},Date,Math,Number,String,Error,Array,Object};
vm.runInNewContext(source,context);
const F=context.window.NexoFinance;
const date='2026-11-28';
const account=async(name,balance)=>F.createAccount({name,type:'checking',openingBalanceCents:balance});
test.beforeEach(reset);
test('conta mantém valores em centavos inteiros e não aceita saldo inicial negativo',async()=>{
 const a=await account('Principal',123456);assert.equal(a.balanceCents,123456);
 await assert.rejects(account('Negativa',-1),/não pode ser negativo/);
});
test('receita e despesa atualizam saldo da conta corretamente',async()=>{
 const a=await account('Principal',10000);
 await F.createTransaction({type:'income',amountCents:2500,accountId:a.id,category:'Salário',date});
 await F.createTransaction({type:'expense',amountCents:1250,accountId:a.id,category:'Alimentação',date});
 const d=await F.snapshot();assert.equal(d.accounts[0].balanceCents,11250);
 assert.equal(F.totals(d).incomeMonth,2500);assert.equal(F.totals(d).expensesMonth,1250);
});
test('despesa não pode deixar a conta negativa',async()=>{const a=await account('Principal',1000);await assert.rejects(F.createTransaction({type:'expense',amountCents:1001,accountId:a.id,category:'Teste',date}),/Saldo insuficiente/);assert.equal(data.accounts[0].balanceCents,1000)});
test('transferência move saldo e não é contada como receita ou despesa',async()=>{
 const a=await account('Principal',10000),b=await account('Reserva',0);
 await F.transfer({fromAccountId:a.id,toAccountId:b.id,amountCents:4000,date});
 const d=await F.snapshot();assert.deepEqual(d.accounts.map(x=>x.balanceCents),[6000,4000]);assert.equal(F.totals(d).incomeMonth,0);assert.equal(F.totals(d).expensesMonth,0);assert.equal(d.ledger_entries.length,2);
});
test('transferência rejeita contas iguais e saldo insuficiente sem alterar dados',async()=>{
 const a=await account('Principal',1000);await assert.rejects(F.transfer({fromAccountId:a.id,toAccountId:a.id,amountCents:100,date}),/diferentes/);await assert.rejects(F.transfer({fromAccountId:a.id,toAccountId:'inexistente',amountCents:100,date}),/não encontrado/);assert.equal(data.accounts[0].balanceCents,1000)
});
test('cartão cria parcelas cuja soma é exatamente o total, incluindo centavos residuais',async()=>{
 const c=await F.createCard({name:'Cartão',limitCents:10000,closingDay:25,dueDay:5});
 const t=await F.cardPurchase({cardId:c.id,amountCents:1000,category:'Compras',installments:3,date:'2026-11-20'});
 const d=await F.snapshot();assert.equal(d.installments.reduce((s,x)=>s+x.amountCents,0),1000);assert.deepEqual(d.installments.map(x=>x.amountCents),[334,333,333]);assert.equal(d.cards[0].balanceCents,1000);assert.equal(d.transactions[0].id,t.id);assert.equal(d.installments[0].dueDate,'2026-12-05');
});
test('compra após fechamento é projetada para a fatura seguinte',async()=>{
 const c=await F.createCard({name:'Cartão',limitCents:10000,closingDay:20,dueDay:10});await F.cardPurchase({cardId:c.id,amountCents:1000,category:'Compras',installments:1,date:'2026-11-21'});const d=await F.snapshot();assert.equal(d.installments[0].dueDate,'2027-01-10');
});
test('pagamento da fatura reduz conta e cartão sem duplicar despesa e aloca parcelas',async()=>{
 const a=await account('Principal',5000),c=await F.createCard({name:'Cartão',limitCents:10000,closingDay:25,dueDay:5});await F.cardPurchase({cardId:c.id,amountCents:1200,category:'Compras',installments:2,date});await F.payCard({cardId:c.id,accountId:a.id,amountCents:600,date});const d=await F.snapshot();assert.equal(d.accounts[0].balanceCents,4400);assert.equal(d.cards[0].balanceCents,600);assert.equal(d.installments.filter(x=>x.status==='paid').length,1);assert.equal(F.totals(d).expensesMonth,1200);
});
test('pagamento da fatura rejeita valor superior à fatura ou saldo da conta',async()=>{
 const a=await account('Principal',100),c=await F.createCard({name:'Cartão',limitCents:1000,closingDay:25,dueDay:5});await F.cardPurchase({cardId:c.id,amountCents:500,category:'Compras',installments:1,date});await assert.rejects(F.payCard({cardId:c.id,accountId:a.id,amountCents:200,date}),/Saldo insuficiente/);await assert.rejects(F.payCard({cardId:c.id,accountId:a.id,amountCents:600,date}),/superar o saldo/);assert.equal(data.cards[0].balanceCents,500);
});
test('excluir pagamento reverte saldo e status das parcelas',async()=>{
 const a=await account('Principal',2000),c=await F.createCard({name:'Cartão',limitCents:5000,closingDay:25,dueDay:5});await F.cardPurchase({cardId:c.id,amountCents:1000,category:'Compras',installments:1,date});const p=await F.payCard({cardId:c.id,accountId:a.id,amountCents:500,date});await F.deleteTransaction(p.id);const d=await F.snapshot();assert.equal(d.accounts[0].balanceCents,2000);assert.equal(d.cards[0].balanceCents,1000);assert.equal(d.installments[0].paidCents,0);assert.equal(d.installments[0].status,'open');
});
test('excluir compra reverte cartão e remove parcelas quando ainda não foi paga',async()=>{
 const c=await F.createCard({name:'Cartão',limitCents:5000,closingDay:25,dueDay:5});const t=await F.cardPurchase({cardId:c.id,amountCents:1000,category:'Compras',installments:2,date});await F.deleteTransaction(t.id);const d=await F.snapshot();assert.equal(d.cards[0].balanceCents,0);assert.equal(d.installments.length,0);assert.equal(d.transactions.length,0);
});
test('excluir compra parcialmente paga é bloqueado sem alterar dados',async()=>{
 const a=await account('Principal',2000),c=await F.createCard({name:'Cartão',limitCents:5000,closingDay:25,dueDay:5});const t=await F.cardPurchase({cardId:c.id,amountCents:1000,category:'Compras',installments:1,date});await F.payCard({cardId:c.id,accountId:a.id,amountCents:500,date});await assert.rejects(F.deleteTransaction(t.id),/parcelas já receberam pagamento/);assert.equal(data.cards[0].balanceCents,500);assert.ok(data.transactions.some(x=>x.id===t.id));
});
test('ativos e dívidas compõem patrimônio líquido sem misturar valores',async()=>{
 await account('Principal',10000);const c=await F.createCard({name:'Cartão',limitCents:5000,closingDay:25,dueDay:5});await F.cardPurchase({cardId:c.id,amountCents:1000,category:'Compras',installments:1,date});await F.createValuation({name:'Reserva',amountCents:3000,date},'asset');await F.createValuation({name:'Empréstimo',amountCents:2000,date},'liability');const d=await F.snapshot();assert.equal(F.totals(d).netWorth,10000+3000-2000-1000);
});
test('remoção de conta com histórico ou saldo é bloqueada',async()=>{const a=await account('Principal',1000);await assert.rejects(F.removeAccount(a.id),/Zere o saldo/);});
test('divisão de parcelas rejeita contagens inválidas',()=>{assert.throws(()=>F.splitCents(100,0),/entre 1 e 60/);assert.throws(()=>F.splitCents(100,61),/entre 1 e 60/)});
test('reverter pagamento é bloqueado se o limite já foi reutilizado',async()=>{
 const a=await account('Principal',5000),c=await F.createCard({name:'Cartão',limitCents:1000,closingDay:25,dueDay:5});const first=await F.cardPurchase({cardId:c.id,amountCents:1000,category:'Compras',installments:1,date});const pay=await F.payCard({cardId:c.id,accountId:a.id,amountCents:1000,date});await F.cardPurchase({cardId:c.id,amountCents:1000,category:'Outra compra',installments:1,date});await assert.rejects(F.deleteTransaction(pay.id),/limite liberado/);assert.equal(data.cards[0].balanceCents,1000);assert.ok(data.transactions.some(x=>x.id===first.id));
});
test('transferência excluída reverte origem e destino corretamente',async()=>{
 const a=await account('Origem',5000),b=await account('Destino',0);const t=await F.transfer({fromAccountId:a.id,toAccountId:b.id,amountCents:2000,date});await F.deleteTransaction(t.id);const d=await F.snapshot();assert.deepEqual(d.accounts.map(x=>x.balanceCents),[5000,0]);assert.equal(d.ledger_entries.length,0);
});
test('totais financeiros rejeitam soma que excede precisão segura',()=>{
 const d={accounts:[{balanceCents:Number.MAX_SAFE_INTEGER},{balanceCents:1}],assets:[],liabilities:[],cards:[],transactions:[]};assert.throws(()=>F.totals(d),/precisão segura/);
});
test('não permite excluir compra com parcela paga quando outras compras mantêm o saldo da fatura',async()=>{
 const a=await account('Principal',5000),c=await F.createCard({name:'Cartão',limitCents:5000,closingDay:25,dueDay:5});const first=await F.cardPurchase({cardId:c.id,amountCents:1000,category:'Primeira',installments:1,date});await F.cardPurchase({cardId:c.id,amountCents:1000,category:'Segunda',installments:1,date});await F.payCard({cardId:c.id,accountId:a.id,amountCents:1000,date});await assert.rejects(F.deleteTransaction(first.id),/parcelas já receberam pagamento/);assert.equal(data.cards[0].balanceCents,1000);assert.equal(data.installments.length,2);
});
test('parcelas pagas parcialmente continuam com saldo restante e status parcial',async()=>{
 const a=await account('Principal',5000),c=await F.createCard({name:'Cartão',limitCents:5000,closingDay:25,dueDay:5});await F.cardPurchase({cardId:c.id,amountCents:1000,category:'Compras',installments:1,date});await F.payCard({cardId:c.id,accountId:a.id,amountCents:400,date});const d=await F.snapshot();assert.equal(d.installments[0].status,'partial');assert.equal(d.installments[0].amountCents-d.installments[0].paidCents,600);
});

test('compra no cartão rejeita zero ou quantidade fracionada de parcelas',async()=>{
 const c=await F.createCard({name:'Cartão',limitCents:10000,closingDay:25,dueDay:5});
 await assert.rejects(F.cardPurchase({cardId:c.id,amountCents:1000,installments:0,date}),/número de parcelas/);
 await assert.rejects(F.cardPurchase({cardId:c.id,amountCents:1000,installments:1.5,date}),/número de parcelas/);
 assert.equal(data.transactions.length,0);assert.equal(data.cards[0].balanceCents,0);
});

test('remoção de cartão é bloqueada quando ainda existem parcelas vinculadas',async()=>{
 const c=await F.createCard({name:'Cartão',limitCents:10000,closingDay:25,dueDay:5});
 data.installments.push({id:'orphan',cardId:c.id,amountCents:100,paidCents:0,status:'open'});
 await assert.rejects(F.removeCard(c.id),/histórico/);assert.equal(data.cards.length,1);
});

test('recorrência rejeita intervalo zero em vez de convertê-lo silenciosamente em mensal',async()=>{
 const a=await account('Principal',1000);
 await assert.rejects(F.createRecurring({type:'expense',amountCents:100,category:'Internet',accountId:a.id,frequency:'monthly',interval:0,firstDate:date}),/intervalo deve ficar/);
 assert.equal(data.recurring.length,0);
});

test('tipos inválidos de avaliação patrimonial são recusados',async()=>{
 await assert.rejects(F.createValuation({name:'Item',amountCents:100,date},'other'),/Tipo de patrimônio inválido/);
 await assert.rejects(F.updateValuation({id:'missing',amountCents:100},'other'),/Tipo de patrimônio inválido/);
});

test('saldo inicial inválido não é normalizado silenciosamente para zero',async()=>{
 await assert.rejects(F.createAccount({name:'Inválida',type:'checking',openingBalanceCents:NaN}),/Valor monetário inválido/);
 assert.equal(data.accounts.length,0);
});

test('compra no cartão rejeita parcelas zeradas em valores de poucos centavos',async()=>{const c=await F.createCard({name:'Cartão',limitCents:1000,closingDay:25,dueDay:5});await assert.rejects(F.cardPurchase({cardId:c.id,amountCents:2,category:'Compras',installments:3,date}),/não pode superar o valor total em centavos/);assert.equal(data.transactions.length,0);assert.equal(data.installments.length,0)});
test('divisão em parcelas mantém cada parcela positiva',()=>{assert.deepEqual(F.splitCents(5,3),[2,2,1]);assert.throws(()=>F.splitCents(2,3),/não pode superar o valor total em centavos/) });
test('relatório protege a precisão das somas por grupo e por mês',()=>{const d={transactions:[{type:'expense',amountCents:Number.MAX_SAFE_INTEGER,date:'2026-11-01',category:'Teste'},{type:'expense',amountCents:1,date:'2026-11-02',category:'Teste'}]};assert.throws(()=>F.report(d,{from:'2026-11-01',to:'2026-11-30'}),/precisão segura/)});
