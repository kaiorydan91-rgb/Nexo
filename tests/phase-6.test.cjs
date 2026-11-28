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
const fakeCrypto={randomUUID:(()=>{let i=0;return()=>`phase6-${++i}`})()};
const context={window:{},NexoStorage:storage,crypto:fakeCrypto,globalThis:{crypto:fakeCrypto},Date,Math,Number,String,Error,Array,Object};
vm.runInNewContext(source,context);
const F=context.window.NexoFinance;
const today='2026-11-28';
test.beforeEach(reset);
const account=async(name,balance=100000)=>F.createAccount({name,type:'checking',openingBalanceCents:balance});

test('relatório agrega receitas, despesas e categorias sem contar transferências como despesa',async()=>{
 const a=await account('Principal');
 await F.createTransaction({type:'income',amountCents:5000,accountId:a.id,category:'Salário',date:'2026-11-03'});
 await F.createTransaction({type:'expense',amountCents:1200,accountId:a.id,category:'Alimentação',date:'2026-11-04'});
 await F.createTransaction({type:'expense',amountCents:800,accountId:a.id,category:'Transporte',date:'2026-11-05'});
 const report=F.report(await F.snapshot(),{from:'2026-11-01',to:today});
 assert.equal(report.incomeCents,5000);assert.equal(report.expenseCents,2000);assert.equal(report.resultCents,3000);assert.equal(report.byCategory[0].category,'Alimentação');assert.equal(report.count,3);
});

test('orçamento mensal identifica gasto acima do limite e atualiza categoria existente',async()=>{
 const a=await account('Principal');
 await F.createTransaction({type:'expense',amountCents:1500,accountId:a.id,category:'Mercado',date:'2026-11-10'});
 const b=await F.saveBudget({month:'2026-11',category:'Mercado',limitCents:1000});
 const status=F.budgetStatus(await F.snapshot(),'2026-11');assert.equal(status[0].spentCents,1500);assert.equal(status[0].remainingCents,-500);assert.equal(status[0].percent,150);
 const changed=await F.saveBudget({month:'2026-11',category:'mercado',limitCents:2000});assert.equal(changed.id,b.id);assert.equal(F.budgetStatus(await F.snapshot(),'2026-11')[0].limitCents,2000);
});

test('meta financeira acompanha contribuições sem alterar saldo bancário',async()=>{
 const a=await account('Principal',5000);
 const goal=await F.createGoal({name:'Reserva',targetCents:10000,targetDate:'2027-05-01'});
 await F.updateGoalProgress(goal.id,2500);
 const d=await F.snapshot();assert.equal(d.goals[0].currentCents,2500);assert.equal(d.accounts[0].balanceCents,5000);assert.equal(F.totals(d).netWorth,5000);
 await assert.rejects(F.updateGoalProgress(goal.id,-3000),/negativo/);
});

test('recorrência mensal só altera saldo depois de registrar e mantém sequência de vencimentos',async()=>{
 const a=await account('Principal',5000);
 const rec=await F.createRecurring({type:'expense',amountCents:500,category:'Internet',accountId:a.id,frequency:'monthly',firstDate:'2026-11-30'});
 assert.equal(data.accounts[0].balanceCents,5000);
 await F.recordRecurring(rec.id);
 assert.equal(data.accounts[0].balanceCents,4500);assert.equal(data.transactions[0].date,'2026-11-30');assert.equal(data.recurring[0].nextDate,'2026-12-30');
 await F.setRecurringActive(rec.id,false);await assert.rejects(F.recordRecurring(rec.id),/pausada/);
});

test('recorrência mensal preserva o dia original depois de fevereiro',async()=>{
 const a=await account('Principal',10000);
 const rec=await F.createRecurring({type:'income',amountCents:100,category:'Renda',accountId:a.id,frequency:'monthly',firstDate:'2027-01-31'});
 await F.recordRecurring(rec.id);assert.equal(data.recurring[0].nextDate,'2027-02-28');
 await F.recordRecurring(rec.id);assert.equal(data.recurring[0].nextDate,'2027-03-31');
});

test('editar receita ou despesa ajusta saldo e livro-caixa atomicamente',async()=>{
 const a=await account('Principal',10000);
 const tx=await F.createTransaction({type:'expense',amountCents:2000,accountId:a.id,category:'Mercado',date:today,note:'compra'});
 await F.updateTransaction({id:tx.id,amountCents:3500,category:'Alimentação',date:'2026-11-27',note:'atualizado'});
 const d=await F.snapshot();assert.equal(d.accounts[0].balanceCents,6500);assert.equal(d.transactions[0].amountCents,3500);assert.equal(d.transactions[0].category,'Alimentação');assert.equal(d.ledger_entries[0].deltaCents,-3500);
 await assert.rejects(F.updateTransaction({id:tx.id,amountCents:20000,category:'Teste',date:today}),/saldo/);
 assert.equal(data.transactions[0].amountCents,3500);
});

test('edição direta não permite alterar transferência ou compra no cartão',async()=>{
 const a=await account('Principal',10000),b=await account('Reserva',0);
 const t=await F.transfer({fromAccountId:a.id,toAccountId:b.id,amountCents:1000,date:today});
 await assert.rejects(F.updateTransaction({id:t.id,amountCents:500,category:'Transf.',date:today}),/Por segurança/);
});


test('conta vinculada a recorrência não pode ser removida',async()=>{
 const a=await account('Conta recorrente',0);
 await F.createRecurring({type:'expense',amountCents:500,category:'Internet',accountId:a.id,frequency:'monthly',firstDate:'2026-12-01'});
 await assert.rejects(F.removeAccount(a.id),/vinculada a um lançamento recorrente/);
 assert.equal(data.accounts.length,1);
 assert.equal(data.recurring.length,1);
});

test('orçamento interrompe totais que excedem a precisão segura',()=>{
 const d={budgets:[{id:'b',month:'2026-11',category:'Mercado',limitCents:1000}],transactions:[
  {type:'expense',category:'Mercado',date:'2026-11-01',amountCents:Number.MAX_SAFE_INTEGER},
  {type:'expense',category:'Mercado',date:'2026-11-02',amountCents:1}
 ]};
 assert.throws(()=>F.budgetStatus(d,'2026-11'),/precisão segura/);
});
