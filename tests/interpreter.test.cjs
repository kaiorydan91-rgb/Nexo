const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../js/finance/interpreter.js'),'utf8');
let data, calls;
const mkid=()=>Math.random().toString(36).slice(2);
function reset(){data={accounts:[],transactions:[],ledger_entries:[],cards:[],installments:[],assets:[],liabilities:[],budgets:[],goals:[],debts:[]};calls=[];}
function makeFinance(){return {
 snapshot:async()=>structuredClone(data),
 totals:d=>({accountBalances:d.accounts.reduce((s,x)=>s+x.balanceCents,0),assets:0,liabilities:d.cards.reduce((s,x)=>s+x.balanceCents,0),netWorth:d.accounts.reduce((s,x)=>s+x.balanceCents,0)-d.cards.reduce((s,x)=>s+x.balanceCents,0),incomeMonth:0,expensesMonth:0,resultMonth:0}),
 createAccount:async x=>{calls.push(['account',x]);const a={id:mkid(),name:x.name,balanceCents:x.openingBalanceCents||0};data.accounts.push(a);return a},
 createTransaction:async x=>{calls.push(['transaction',x]);data.transactions.push(x);return x},
 transfer:async x=>{calls.push(['transfer',x]);return x},
 cardPurchase:async x=>{calls.push(['cardPurchase',x]);return x},
 payCard:async x=>{calls.push(['payCard',x]);return x},
 createCard:async x=>{calls.push(['card',x]);return x},
 createValuation:async(x,k)=>{calls.push([k,x]);return x}
}}
let I,F;
function setup(){reset();F=makeFinance();const context={window:{},NexoFinance:F,Date,Number,String,Math,Array,Object,Error};vm.runInNewContext(source,context);I=context.window.NexoInterpreter;}
test.beforeEach(setup);
test('despesa só é registrada depois da confirmação explícita',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:10000});
 let r=await I.handle('gastei R$ 35 no mercado');assert.match(r.text,/responda \*\*confirmar\*\*/);assert.equal(calls.length,0);
 r=await I.handle('confirmar');assert.match(r.text,/Registrado com sucesso/);assert.equal(calls[0][0],'transaction');assert.equal(calls[0][1].amountCents,3500);assert.equal(calls[0][1].accountId,'a1');
});
test('pede a conta quando existem várias e só depois apresenta confirmação',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:10000},{id:'a2',name:'Reserva',balanceCents:5000});
 let r=await I.handle('gastei 20 no mercado');assert.match(r.text,/Em qual conta/);assert.equal(calls.length,0);
 r=await I.handle('Reserva');assert.match(r.text,/responda \*\*confirmar\*\*/);assert.equal(calls.length,0);
 r=await I.handle('sim');assert.equal(calls[0][1].accountId,'a2');
});
test('consulta saldos estruturados sem usar o legado',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:12345});
 const r=await I.handle('quanto tenho na conta Principal?');assert.match(r.text,/R\$\s?123,45/);
});
test('transferência entre contas apresenta origem e destino antes de confirmar',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:10000},{id:'a2',name:'Reserva',balanceCents:0});
 const r=await I.handle('transfira R$ 100 da Principal para Reserva');assert.match(r.text,/transferir/);assert.equal(calls.length,0);await I.handle('confirmar');assert.equal(calls[0][0],'transfer');assert.equal(calls[0][1].amountCents,10000);
});
test('compra parcelada no cartão é preparada com quantidade correta',async()=>{
 data.cards.push({id:'c1',name:'Nubank',balanceCents:0,limitCents:50000});
 const r=await I.handle('comprei R$ 240 em 3 parcelas no cartão Nubank');assert.match(r.text,/3 parcela/);await I.handle('confirmar');assert.equal(calls[0][0],'cardPurchase');assert.equal(calls[0][1].installments,3);assert.equal(calls[0][1].amountCents,24000);
});
test('cancelar proposta não chama o motor financeiro',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:10000});await I.handle('recebi R$ 50');const r=await I.handle('cancelar');assert.match(r.text,/cancelada/);assert.equal(calls.length,0);
});
test('mensagens sem intenção financeira são devolvidas ao interpretador antigo',async()=>{const r=await I.handle('me conte uma curiosidade');assert.equal(r.handled,false)});
test('pagamento de fatura identifica cartão e conta e exige confirmação',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:50000});data.cards.push({id:'c1',name:'Nubank',balanceCents:20000,limitCents:50000});
 const r=await I.handle('paguei R$ 100 da fatura do cartão Nubank pela conta Principal');assert.match(r.text,/pagar/);assert.equal(calls.length,0);await I.handle('confirmar');assert.equal(calls[0][0],'payCard');assert.equal(calls[0][1].accountId,'a1');assert.equal(calls[0][1].cardId,'c1');
});
test('consulta de despesas usa os lançamentos estruturados do mês',async()=>{
 const month=new Date().toLocaleDateString('sv-SE').slice(0,7);data.transactions.push({type:'expense',amountCents:3500,category:'Alimentação',date:month+'-02'},{type:'income',amountCents:50000,category:'Salário',date:month+'-03'});
 const r=await I.handle('quanto gastei este mês?');assert.match(r.text,/R\$\s?35,00/);
});
test('criação de conta pelo chat também pede confirmação',async()=>{
 const r=await I.handle('crie uma conta chamada Reserva com saldo inicial de R$ 250');assert.match(r.text,/criar a conta/);assert.equal(calls.length,0);await I.handle('confirmar');assert.equal(calls[0][0],'account');assert.equal(calls[0][1].name,'Reserva');assert.equal(calls[0][1].openingBalanceCents,25000);
});

test('valor brasileiro com ponto de milhar é interpretado como milhar',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:500000});
 const r=await I.handle('gastei R$ 1.234 no mercado');assert.match(r.text,/R\$\s?1\.234,00/);await I.handle('confirmar');assert.equal(calls[0][1].amountCents,123400);
});
test('valor brasileiro com milhar e centavos preserva os dois separadores',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:500000});
 const r=await I.handle('gastei R$ 1.234,56 no mercado');assert.match(r.text,/R\$\s?1\.234,56/);await I.handle('confirmar');assert.equal(calls[0][1].amountCents,123456);
});
test('expressão dois mil é convertida para dois mil reais',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:500000});
 const r=await I.handle('gastei 2 mil no mercado');assert.match(r.text,/R\$\s?2\.000,00/);await I.handle('confirmar');assert.equal(calls[0][1].amountCents,200000);
});
test('compra no cartão reconhece parcelas escritas por extenso',async()=>{
 data.cards.push({id:'c1',name:'Nubank',balanceCents:0,limitCents:500000});
 const r=await I.handle('comprei R$ 240 em três parcelas no cartão Nubank');assert.match(r.text,/3 parcela/);await I.handle('confirmar');assert.equal(calls[0][1].installments,3);
});
test('compra no cartão reconhece dezenas compostas nas parcelas',async()=>{
 data.cards.push({id:'c1',name:'Nubank',balanceCents:0,limitCents:500000});
 const r=await I.handle('comprei R$ 240 em vinte e quatro parcelas no cartão Nubank');assert.match(r.text,/24 parcela/);await I.handle('confirmar');assert.equal(calls[0][1].installments,24);
});
test('apagar a mensagem que originou a proposta cancela a confirmação',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:10000});const sourceMessage={role:'user',content:'gastei R$ 50'};
 await I.handle(sourceMessage.content,sourceMessage);assert.equal(I.hasPending(),true);assert.equal(I.cancelForSource(sourceMessage),true);assert.equal(I.hasPending(),false);
 await I.handle('confirmar');assert.equal(calls.length,0);
});
test('apagar mensagem de comando inicial cancela proposta após esclarecimento',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:10000},{id:'a2',name:'Reserva',balanceCents:5000});
 const original={role:'user',content:'gastei R$ 20 no mercado'},clarification={role:'user',content:'Reserva'};
 await I.handle(original.content,original);await I.handle(clarification.content,clarification);assert.equal(I.hasPending(),true);
 assert.equal(I.cancelForSource(original),true);assert.equal(I.hasPending(),false);await I.handle('confirmar');assert.equal(calls.length,0);
});
test('limpar conversa cancela qualquer proposta financeira pendente',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:10000});await I.handle('recebi R$ 50');assert.equal(I.hasPending(),true);assert.equal(I.cancel(),true);assert.equal(I.hasPending(),false);await I.handle('confirmar');assert.equal(calls.length,0);
});

test('valor monetário continua válido quando a mensagem termina com ponto',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:10000});
 const r=await I.handle('gastei R$ 35.');assert.match(r.text,/R\$\s?35,00/);await I.handle('confirmar');assert.equal(calls[0][1].amountCents,3500);
});

test('valor com pontuação excessiva não é truncado para um valor menor',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:10000});
 const r=await I.handle('gastei R$ 1.2345 no mercado');assert.match(r.text,/Qual foi o valor/);assert.equal(I.hasPending(),false);assert.equal(calls.length,0);
});
test('transferência interpreta ponto de milhar como separador de milhar',async()=>{
 data.accounts.push({id:'a1',name:'Principal',balanceCents:500000},{id:'a2',name:'Reserva',balanceCents:0});
 const r=await I.handle('transfira R$ 1.234 da Principal para Reserva');assert.match(r.text,/R\$\s?1\.234,00/);await I.handle('confirmar');assert.equal(calls[0][1].amountCents,123400);
});
test('saldo inicial de conta interpreta ponto de milhar corretamente',async()=>{
 const r=await I.handle('crie uma conta chamada Reserva com saldo inicial de R$ 1.234');assert.match(r.text,/R\$\s?1\.234,00/);await I.handle('confirmar');assert.equal(calls[0][1].openingBalanceCents,123400);
});
test('compra no cartão preserva valores com ponto de milhar',async()=>{
 data.cards.push({id:'c1',name:'Nubank',balanceCents:0,limitCents:500000});
 const r=await I.handle('comprei R$ 1.234 em duas parcelas no cartão Nubank');assert.match(r.text,/R\$\s?1\.234,00/);assert.match(r.text,/2 parcela/);await I.handle('confirmar');assert.equal(calls[0][1].amountCents,123400);assert.equal(calls[0][1].installments,2);
});

test('nome parcial ambíguo não seleciona silenciosamente a primeira conta',async()=>{
 data.accounts.push({id:'a1',name:'Conta Principal',balanceCents:12000},{id:'a2',name:'Principal Investimentos',balanceCents:45000});
 const r=await I.handle('quanto tenho na conta Principal?');
 assert.match(r.text,/Saldos das contas/);assert.match(r.text,/Conta Principal/);assert.match(r.text,/Principal Investimentos/);
});

test('esclarecimento de conta exige o nome exato quando há nomes semelhantes',async()=>{
 data.accounts.push({id:'a1',name:'Reserva Emergência',balanceCents:12000},{id:'a2',name:'Reserva Viagem',balanceCents:8000});
 let r=await I.handle('gastei R$ 20 no mercado');assert.match(r.text,/Em qual conta/);
 r=await I.handle('Reserva');assert.match(r.text,/Não identifiquei essa opção/);assert.equal(calls.length,0);
 r=await I.handle('Reserva Viagem');assert.match(r.text,/responda \*\*confirmar\*\*/);await I.handle('confirmar');assert.equal(calls[0][1].accountId,'a2');
});

test('compra no cartão com vários cartões pede escolha antes de preparar a confirmação',async()=>{
 data.cards.push({id:'c1',name:'Nubank',balanceCents:0,limitCents:50000},{id:'c2',name:'Inter',balanceCents:0,limitCents:50000});
 let r=await I.handle('comprei R$ 240 em duas parcelas no cartão');assert.match(r.text,/Em qual cartão/);assert.equal(calls.length,0);
 r=await I.handle('Inter');assert.match(r.text,/registrar uma compra/);assert.match(r.text,/cartão Inter/);await I.handle('confirmar');assert.equal(calls[0][0],'cardPurchase');assert.equal(calls[0][1].cardId,'c2');assert.equal(calls[0][1].installments,2);
});
