const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../js/storage/database.js'),'utf8');
const context={window:{},JSON,Number,Date,Math,Array,Object,String,Error,Promise,Set};
vm.runInNewContext(source,context);
const storage=context.window.NexoStorage;
const base={format:'nexo-backup',formatVersion:2,data:{txs:[],mem:[],chat:[],pots:[],kb:[]},finance:{accounts:[],transactions:[],ledger_entries:[],cards:[],installments:[],assets:[],liabilities:[],budgets:[],goals:[],debts:[],recurring:[]}};
test('backup fase 2 valida estrutura financeira vazia',()=>{assert.equal(storage.parseBackup(JSON.stringify(base)).formatVersion,2)});
test('backup antigo continua compatível',()=>{const old={...base,formatVersion:1};delete old.finance;assert.equal(storage.parseBackup(JSON.stringify(old)).formatVersion,1)});
test('backup rejeita saldo de conta fracionado em centavos',()=>{const b=structuredClone(base);b.finance.accounts=[{id:'a',name:'Principal',type:'checking',balanceCents:10.5,openingBalanceCents:0}];assert.throws(()=>storage.parseBackup(JSON.stringify(b)),/Saldo de conta inválido/)});
test('backup rejeita cartão com fatura acima do limite',()=>{const b=structuredClone(base);b.finance.cards=[{id:'c',name:'Cartão',limitCents:100,balanceCents:101,closingDay:20,dueDay:5}];assert.throws(()=>storage.parseBackup(JSON.stringify(b)),/Cartão inválido/)});
test('backup rejeita parcela com data impossível',()=>{const b=structuredClone(base);b.finance.installments=[{id:'i',amountCents:100,paidCents:0,dueDate:'2026-02-30'}];assert.throws(()=>storage.parseBackup(JSON.stringify(b)),/Parcela inválida/)});
test('backup valida lançamento estruturado com data e centavos',()=>{const b=structuredClone(base);b.finance.accounts=[{id:'a',name:'Principal',type:'checking',balanceCents:5000,openingBalanceCents:5000}];b.finance.transactions=[{id:'t',type:'expense',amountCents:1250,date:'2026-11-28',accountId:'a'}];assert.equal(storage.parseBackup(JSON.stringify(b)).finance.transactions[0].amountCents,1250)});

test('backup versão 2 anterior à fase 5 continua aceito sem tabela recurring',()=>{const b=structuredClone(base);delete b.finance.recurring;const parsed=storage.parseBackup(JSON.stringify(b));assert.equal(parsed.finance.recurring.length,0)});
test('backup rejeita recorrência vinculada a conta inexistente',()=>{const b=structuredClone(base);b.finance.recurring=[{id:'r',type:'expense',amountCents:100,category:'Internet',accountId:'missing',frequency:'monthly',interval:1,anchorDay:30,active:true,nextDate:'2026-11-30'}];assert.throws(()=>storage.parseBackup(JSON.stringify(b)),/conta inexistente/)});
test('backup valida metas e orçamentos da fase 5',()=>{const b=structuredClone(base);b.finance.budgets=[{id:'b',category:'Mercado',month:'2026-11',limitCents:1000}];b.finance.goals=[{id:'g',name:'Reserva',targetCents:10000,currentCents:3000,targetDate:'2027-01-01'}];assert.equal(storage.parseBackup(JSON.stringify(b)).finance.goals[0].currentCents,3000)});

test('backup aceita transferência sem accountId direto e valida origem/destino',()=>{const b=structuredClone(base);b.finance.accounts=[{id:'a',name:'Principal',type:'checking',balanceCents:1000,openingBalanceCents:1000},{id:'b',name:'Reserva',type:'savings',balanceCents:0,openingBalanceCents:0}];b.finance.transactions=[{id:'t',type:'transfer',amountCents:200,date:'2026-11-28',fromAccountId:'a',toAccountId:'b'}];assert.equal(storage.parseBackup(JSON.stringify(b)).finance.transactions[0].type,'transfer')});
test('backup aceita compra no cartão sem conta bancária vinculada',()=>{const b=structuredClone(base);b.finance.cards=[{id:'c',name:'Cartão',limitCents:10000,balanceCents:1200,closingDay:20,dueDay:5}];b.finance.transactions=[{id:'t',type:'card_purchase',amountCents:1200,date:'2026-11-28',cardId:'c'}];assert.equal(storage.parseBackup(JSON.stringify(b)).finance.transactions[0].cardId,'c')});
test('backup rejeita lançamento simples ou livro-caixa com conta inexistente',()=>{const b=structuredClone(base);b.finance.accounts=[{id:'a',name:'Principal',type:'checking',balanceCents:1000,openingBalanceCents:1000}];b.finance.transactions=[{id:'t',type:'expense',amountCents:100,date:'2026-11-28',accountId:'missing'}];assert.throws(()=>storage.parseBackup(JSON.stringify(b)),/conta inexistente/);b.finance.transactions[0].accountId='a';b.finance.ledger_entries=[{id:'l',transactionId:'t',accountId:'missing',deltaCents:-100}];assert.throws(()=>storage.parseBackup(JSON.stringify(b)),/Livro-caixa contém vínculo inválido/)});
test('backup aceita conjunto completo de receita, despesa, transferência e operações de cartão',()=>{
 const b=structuredClone(base);
 b.finance.accounts=[{id:'a',name:'Principal',type:'checking',balanceCents:8000,openingBalanceCents:10000},{id:'b',name:'Reserva',type:'savings',balanceCents:1000,openingBalanceCents:0}];
 b.finance.cards=[{id:'c',name:'Cartão',limitCents:10000,balanceCents:6000,closingDay:20,dueDay:5}];
 b.finance.transactions=[
  {id:'income',type:'income',amountCents:1000,date:'2026-11-01',accountId:'a'},
  {id:'expense',type:'expense',amountCents:1000,date:'2026-11-02',accountId:'a'},
  {id:'transfer',type:'transfer',amountCents:1000,date:'2026-11-03',fromAccountId:'a',toAccountId:'b'},
  {id:'purchase',type:'card_purchase',amountCents:7000,date:'2026-11-04',cardId:'c'},
  {id:'payment',type:'card_payment',amountCents:1000,date:'2026-11-05',cardId:'c',accountId:'a'}
 ];
 b.finance.installments=[{id:'i',amountCents:7000,paidCents:1000,dueDate:'2026-12-05',cardId:'c',transactionId:'purchase',groupId:'group'}];
 b.finance.ledger_entries=[
  {id:'l1',transactionId:'income',accountId:'a',deltaCents:1000},
  {id:'l2',transactionId:'expense',accountId:'a',deltaCents:-1000},
  {id:'l3',transactionId:'transfer',accountId:'a',deltaCents:-1000},
  {id:'l4',transactionId:'transfer',accountId:'b',deltaCents:1000},
  {id:'l5',transactionId:'payment',accountId:'a',deltaCents:-1000}
 ];
 assert.equal(storage.parseBackup(JSON.stringify(b)).finance.transactions.length,5);
});


test('backup rejeita conta ou cartão sem nome e tipo identificáveis',()=>{
 const b=structuredClone(base);
 b.finance.accounts=[{id:'a',balanceCents:100,openingBalanceCents:100}];
 assert.throws(()=>storage.parseBackup(JSON.stringify(b)),/Conta inválida no backup/);
 b.finance.accounts=[];b.finance.cards=[{id:'c',limitCents:1000,balanceCents:0,closingDay:20,dueDay:5}];
 assert.throws(()=>storage.parseBackup(JSON.stringify(b)),/Cartão inválido no backup/);
});

test('backup rejeita recorrência sem estado ativo e dia-âncora',()=>{
 const b=structuredClone(base);
 b.finance.accounts=[{id:'a',name:'Principal',type:'checking',balanceCents:1000,openingBalanceCents:1000}];
 b.finance.recurring=[{id:'r',type:'expense',amountCents:100,category:'Internet',accountId:'a',frequency:'monthly',interval:1,nextDate:'2026-11-30'}];
 assert.throws(()=>storage.parseBackup(JSON.stringify(b)),/Lançamento recorrente inválido/);
});

test('backup rejeita saldo bancário negativo em contas estruturadas',()=>{const b=structuredClone(base);b.finance.accounts=[{id:'a',name:'Principal',type:'checking',balanceCents:-1,openingBalanceCents:0}];assert.throws(()=>storage.parseBackup(JSON.stringify(b)),/Saldo de conta inválido/);b.finance.accounts[0].balanceCents=0;b.finance.accounts[0].openingBalanceCents=-1;assert.throws(()=>storage.parseBackup(JSON.stringify(b)),/Saldo de conta inválido/) });
