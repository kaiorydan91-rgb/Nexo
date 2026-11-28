/* Nexo finance engine — all monetary values are safe integer cents. */
(function(){
 'use strict';
 const STORES=['accounts','transactions','ledger_entries','cards','installments','assets','liabilities','budgets','goals','debts'];
 const id=()=>globalThis.crypto&&crypto.randomUUID?crypto.randomUUID():'nexo-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
 const nowDate=()=>new Date().toLocaleDateString('sv-SE');
 const cents=v=>{const n=Number(v);if(!Number.isFinite(n)||!Number.isSafeInteger(n))throw new Error('Valor monetário inválido.');return n};
 const positive=v=>{const n=cents(v);if(n<=0)throw new Error('O valor precisa ser maior que zero.');return n};
 const text=(v,label,max=80)=>{const s=String(v??'').trim();if(!s||s.length>max)throw new Error(label+' inválido.');return s};
 const date=v=>{const s=String(v||nowDate());if(!/^\d{4}-\d{2}-\d{2}$/.test(s))throw new Error('Data inválida.');const [y,m,d]=s.split('-').map(Number),x=new Date(Date.UTC(y,m-1,d));if(x.getUTCFullYear()!==y||x.getUTCMonth()!==m-1||x.getUTCDate()!==d)throw new Error('Data inválida.');return s};
 const find=(rows,key,label)=>{const item=rows.find(x=>x.id===key);if(!item)throw new Error(label+' não encontrado.');return item};
 const sortDate=(a,b)=>(b.date||'').localeCompare(a.date||'');
 async function snapshot(){return NexoStorage.financeSnapshot()}
 async function atomic(fn,reason){return NexoStorage.financeAtomic(fn,reason)}
 function totals(data){
  const sumSafe=(rows,key)=>rows.reduce((s,row)=>{const n=s+(Number(row[key])||0);if(!Number.isSafeInteger(n))throw new Error('O total financeiro excede o limite de precisão segura.');return n},0);
  const accounts=sumSafe(data.accounts,'balanceCents');
  const assets=sumSafe(data.assets,'valueCents');
  const liabilities=sumSafe(data.liabilities,'balanceCents')+sumSafe(data.cards,'balanceCents');if(!Number.isSafeInteger(liabilities))throw new Error('O total de dívidas excede o limite de precisão segura.');
  const month=nowDate().slice(0,7),tx=data.transactions.filter(t=>t.date?.slice(0,7)===month);
  const sumTx=rows=>rows.reduce((s,t)=>{const n=s+t.amountCents;if(!Number.isSafeInteger(n))throw new Error('O total mensal excede o limite de precisão segura.');return n},0);
  const income=sumTx(tx.filter(t=>t.type==='income'));
  const expenses=sumTx(tx.filter(t=>t.type==='expense'||t.type==='card_purchase'));
  const grossAssets=accounts+assets;if(!Number.isSafeInteger(grossAssets))throw new Error('O total de ativos excede o limite de precisão segura.');const netWorth=grossAssets-liabilities;if(!Number.isSafeInteger(netWorth))throw new Error('O patrimônio líquido excede o limite de precisão segura.');
  return {accountBalances:accounts,assets,liabilities,netWorth,incomeMonth:income,expensesMonth:expenses,resultMonth:income-expenses};
 }
 async function createAccount(input){
  const name=text(input.name,'Nome da conta'),type=text(input.type||'checking','Tipo de conta',30),opening=cents(input.openingBalanceCents||0);if(opening<0)throw new Error('O saldo inicial não pode ser negativo.');
  return atomic(d=>{if(d.accounts.some(a=>a.name.toLocaleLowerCase('pt-BR')===name.toLocaleLowerCase('pt-BR')))throw new Error('Já existe uma conta com esse nome.');const a={id:id(),name,type,openingBalanceCents:opening,balanceCents:opening,currency:'BRL',createdAt:new Date().toISOString()};d.accounts.push(a);return a},'Conta criada')
 }
 async function createTransaction(input){
  const type=input.type;if(!['income','expense'].includes(type))throw new Error('Tipo de lançamento inválido.');
  const amount=positive(input.amountCents),category=text(input.category||'Outros','Categoria',60),when=date(input.date),note=String(input.note||'').trim().slice(0,240),accountId=text(input.accountId,'Conta');
  return atomic(d=>{const account=find(d.accounts,accountId,'Conta');const delta=type==='income'?amount:-amount,newBalance=account.balanceCents+delta;if(!Number.isSafeInteger(newBalance))throw new Error('O saldo resultante excede o limite de precisão segura.');if(newBalance<0)throw new Error('Saldo insuficiente na conta.');account.balanceCents=newBalance;
   const t={id:id(),type,amountCents:amount,category,date:when,note,accountId,status:'confirmed',createdAt:new Date().toISOString()};d.transactions.push(t);d.ledger_entries.push({id:id(),transactionId:t.id,accountId,deltaCents:delta,date:when,kind:type});return t},'Lançamento financeiro criado')
 }
 async function transfer(input){
  const amount=positive(input.amountCents),from=text(input.fromAccountId,'Conta de origem'),to=text(input.toAccountId,'Conta de destino'),when=date(input.date),note=String(input.note||'').trim().slice(0,240);
  if(from===to)throw new Error('A origem e o destino precisam ser contas diferentes.');
  return atomic(d=>{const a=find(d.accounts,from,'Conta de origem'),b=find(d.accounts,to,'Conta de destino');if(a.balanceCents<amount)throw new Error('Saldo insuficiente na conta de origem.');if(!Number.isSafeInteger(b.balanceCents+amount))throw new Error('O saldo de destino excede o limite de precisão segura.');a.balanceCents-=amount;b.balanceCents+=amount;const t={id:id(),type:'transfer',amountCents:amount,fromAccountId:from,toAccountId:to,date:when,note,status:'confirmed',createdAt:new Date().toISOString()};d.transactions.push(t);d.ledger_entries.push({id:id(),transactionId:t.id,accountId:from,deltaCents:-amount,date:when,kind:'transfer_out'},{id:id(),transactionId:t.id,accountId:to,deltaCents:amount,date:when,kind:'transfer_in'});return t},'Transferência entre contas')
 }
 async function createCard(input){
  const name=text(input.name,'Nome do cartão'),limit=positive(input.limitCents),closing=Number(input.closingDay),due=Number(input.dueDay);
  if(!Number.isInteger(closing)||closing<1||closing>31||!Number.isInteger(due)||due<1||due>31)throw new Error('Os dias de fechamento e vencimento devem estar entre 1 e 31.');
  return atomic(d=>{if(d.cards.some(c=>c.name.toLowerCase()===name.toLowerCase()))throw new Error('Já existe um cartão com esse nome.');const c={id:id(),name,limitCents:limit,balanceCents:0,closingDay:closing,dueDay:due,createdAt:new Date().toISOString()};d.cards.push(c);return c},'Cartão cadastrado')
 }
 function splitCents(total,count){if(!Number.isInteger(count)||count<1||count>60)throw new Error('O número de parcelas deve ficar entre 1 e 60.');const base=Math.floor(total/count),rem=total%count;return Array.from({length:count},(_,i)=>base+(i<rem?1:0))}
 function dueDateForPurchase(dateString,months,closingDay,dueDay){const [y,m,d]=dateString.split('-').map(Number),offset=(d<=closingDay?1:2)+months-1,target=new Date(y,m-1+offset,1),last=new Date(target.getFullYear(),target.getMonth()+1,0).getDate();target.setDate(Math.min(dueDay,last));return target.toLocaleDateString('sv-SE')}
 async function cardPurchase(input){
  const amount=positive(input.amountCents),cardId=text(input.cardId,'Cartão'),category=text(input.category||'Compras','Categoria',60),when=date(input.date),count=Number(input.installments||1),note=String(input.note||'').trim().slice(0,240);
  const parts=splitCents(amount,count);
  return atomic(d=>{const card=find(d.cards,cardId,'Cartão');if(!Number.isSafeInteger(card.balanceCents+amount))throw new Error('A fatura excede o limite de precisão segura.');if(card.balanceCents+amount>card.limitCents)throw new Error('A compra ultrapassa o limite disponível do cartão.');const group=id(),t={id:id(),type:'card_purchase',amountCents:amount,category,date:when,note,cardId,installmentGroupId:group,installments:count,status:'confirmed',createdAt:new Date().toISOString()};card.balanceCents+=amount;d.transactions.push(t);parts.forEach((part,i)=>d.installments.push({id:id(),groupId:group,transactionId:t.id,cardId,number:i+1,total:count,amountCents:part,dueDate:dueDateForPurchase(when,i+1,card.closingDay,card.dueDay),status:'open',paidCents:0}));return t},'Compra no cartão registrada')
 }
 async function payCard(input){
  const amount=positive(input.amountCents),cardId=text(input.cardId,'Cartão'),accountId=text(input.accountId,'Conta'),when=date(input.date);
  return atomic(d=>{const card=find(d.cards,cardId,'Cartão'),account=find(d.accounts,accountId,'Conta');if(card.balanceCents<amount)throw new Error('O pagamento não pode superar o saldo atual da fatura.');if(account.balanceCents<amount)throw new Error('Saldo insuficiente na conta para pagar a fatura.');if(!Number.isSafeInteger(account.balanceCents-amount))throw new Error('O saldo resultante excede o limite de precisão segura.');card.balanceCents-=amount;account.balanceCents-=amount;let remaining=amount;const allocations=[];d.installments.filter(x=>x.cardId===cardId&&x.status!=='paid').sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.number-b.number).forEach(inst=>{if(remaining<=0)return;const due=inst.amountCents-(inst.paidCents||0),part=Math.min(due,remaining);inst.paidCents=(inst.paidCents||0)+part;inst.status=inst.paidCents>=inst.amountCents?'paid':'partial';remaining-=part;allocations.push({installmentId:inst.id,amountCents:part})});const t={id:id(),type:'card_payment',amountCents:amount,cardId,accountId,date:when,installmentAllocations:allocations,status:'confirmed',createdAt:new Date().toISOString()};d.transactions.push(t);d.ledger_entries.push({id:id(),transactionId:t.id,accountId,deltaCents:-amount,date:when,kind:'card_payment'});return t},'Pagamento de fatura registrado')
 }
 async function createValuation(input,kind){
  const name=text(input.name,kind==='asset'?'Nome do ativo':'Nome da dívida'),amount=positive(input.amountCents),when=date(input.date),note=String(input.note||'').trim().slice(0,240);
  return atomic(d=>{const list=kind==='asset'?d.assets:d.liabilities;const row={id:id(),name,valueCents:kind==='asset'?amount:undefined,balanceCents:kind==='liability'?amount:undefined,date:when,note,updatedAt:new Date().toISOString()};list.push(row);return row},kind==='asset'?'Ativo cadastrado':'Dívida cadastrada')
 }
 async function updateValuation(input,kind){
  const key=text(input.id,'Identificador'),amount=positive(input.amountCents);
  return atomic(d=>{const row=find(kind==='asset'?d.assets:d.liabilities,key,kind==='asset'?'Ativo':'Dívida');if(kind==='asset')row.valueCents=amount;else row.balanceCents=amount;row.updatedAt=new Date().toISOString();return row},kind==='asset'?'Ativo atualizado':'Dívida atualizada')
 }
 async function deleteTransaction(transactionId){
  return atomic(d=>{const t=find(d.transactions,transactionId,'Lançamento');if(t.type==='income'||t.type==='expense'){const a=find(d.accounts,t.accountId,'Conta');const delta=t.type==='income'?-t.amountCents:t.amountCents;if(!Number.isSafeInteger(a.balanceCents+delta)||a.balanceCents+delta<0)throw new Error('Não é possível remover: o saldo atual não comporta a reversão.');a.balanceCents+=delta}
   else if(t.type==='transfer'){const a=find(d.accounts,t.fromAccountId,'Conta de origem'),b=find(d.accounts,t.toAccountId,'Conta de destino');if(b.balanceCents<t.amountCents)throw new Error('Não é possível reverter a transferência sem saldo suficiente na conta de destino.');if(!Number.isSafeInteger(a.balanceCents+t.amountCents))throw new Error('A reversão excederia a precisão segura do saldo.');a.balanceCents+=t.amountCents;b.balanceCents-=t.amountCents}
   else if(t.type==='card_purchase'){const c=find(d.cards,t.cardId,'Cartão');if(d.installments.some(x=>x.transactionId===t.id&&(x.paidCents||0)>0))throw new Error('Não é possível remover a compra: uma ou mais parcelas já receberam pagamento.');if(c.balanceCents<t.amountCents)throw new Error('Não é possível remover a compra: o saldo da fatura está inconsistente.');c.balanceCents-=t.amountCents;d.installments=d.installments.filter(x=>x.transactionId!==t.id)}
   else if(t.type==='card_payment'){const c=find(d.cards,t.cardId,'Cartão'),a=find(d.accounts,t.accountId,'Conta');if(!Number.isSafeInteger(c.balanceCents+t.amountCents)||c.balanceCents+t.amountCents>c.limitCents)throw new Error('Não é possível desfazer o pagamento: o cartão já utilizou novamente parte do limite liberado.');if(!Number.isSafeInteger(a.balanceCents+t.amountCents))throw new Error('A reversão excederia a precisão segura do saldo.');c.balanceCents+=t.amountCents;a.balanceCents+=t.amountCents;(t.installmentAllocations||[]).forEach(allocation=>{const inst=d.installments.find(x=>x.id===allocation.installmentId);if(inst){inst.paidCents=Math.max(0,(inst.paidCents||0)-allocation.amountCents);inst.status=inst.paidCents===0?'open':'partial'}})}
   d.ledger_entries=d.ledger_entries.filter(x=>x.transactionId!==t.id);d.transactions=d.transactions.filter(x=>x.id!==t.id);return true},'Lançamento removido e saldos revertidos')
 }
 async function removeAccount(accountId){return atomic(d=>{const a=find(d.accounts,accountId,'Conta');if(a.balanceCents!==0)throw new Error('Zere o saldo antes de remover a conta.');if(d.transactions.some(t=>t.accountId===accountId||t.fromAccountId===accountId||t.toAccountId===accountId))throw new Error('Esta conta possui histórico financeiro e não pode ser removida.');d.accounts=d.accounts.filter(x=>x.id!==accountId);return true},'Conta removida')}
 async function removeCard(cardId){return atomic(d=>{const c=find(d.cards,cardId,'Cartão');if(c.balanceCents!==0)throw new Error('Quite a fatura antes de remover o cartão.');if(d.transactions.some(t=>t.cardId===cardId))throw new Error('Este cartão possui histórico e não pode ser removido.');d.cards=d.cards.filter(x=>x.id!==cardId);return true},'Cartão removido')}
 window.NexoFinance=Object.freeze({snapshot,totals,createAccount,createTransaction,transfer,createCard,cardPurchase,payCard,createValuation,updateValuation,deleteTransaction,removeAccount,removeCard,splitCents});
})();
