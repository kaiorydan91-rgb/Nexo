/* Offline natural-language bridge for Nexo Finance. No remote model or network calls. */
(function(){
 'use strict';
 const money=v=>{
  let raw=String(v??'').trim().toLocaleLowerCase('pt-BR').replace(/^r\$\s*/i,'').replace(/\s+/g,' ');
  const magnitudeMatch=raw.match(/\s*(mil|milh[aã]o|milh[õo]es|milhoes)$/i);
  const multiplier=magnitudeMatch?( /^milh/i.test(magnitudeMatch[1])?1000000:1000 ):1;
  if(magnitudeMatch)raw=raw.slice(0,magnitudeMatch.index).trim();
  if(!raw||!/^[0-9.,]+$/.test(raw))return null;
  let whole='',fraction='';
  if(raw.includes(',')){
   if((raw.match(/,/g)||[]).length!==1)return null;
   const parts=raw.split(',');if(!/^\d+$/.test(parts[1])||parts[1].length>2)return null;
   const groups=parts[0].split('.');
   if(groups.length>1&&(!/^\d{1,3}$/.test(groups[0])||groups.slice(1).some(x=>!/^\d{3}$/.test(x))))return null;
   if(groups.some(x=>!/^\d+$/.test(x)))return null;
   whole=groups.join('');fraction=parts[1].padEnd(2,'0');
  }else if(raw.includes('.')){
   const groups=raw.split('.');
   if(groups.length>2){
    if(!/^\d{1,3}$/.test(groups[0])||groups.slice(1).some(x=>!/^\d{3}$/.test(x)))return null;
    whole=groups.join('');
   }else if(groups[1].length===3&&/^\d{1,3}$/.test(groups[0])){
    // In Brazilian notation, a single three-digit group after a dot is a thousands separator.
    whole=groups.join('');
   }else if(/^\d+$/.test(groups[0])&&/^\d{1,2}$/.test(groups[1])){
    whole=groups[0];fraction=groups[1].padEnd(2,'0');
   }else return null;
  }else{
   if(!/^\d+$/.test(raw))return null;whole=raw;
  }
  const cents=Number(whole)*100+Number(fraction||0);
  const total=cents*multiplier;
  return Number.isSafeInteger(total)&&total>0?total:null;
 }
 const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim();
 const brl=c=>Number(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 const date=()=>new Date().toLocaleDateString('sv-SE');
 const valueFrom=s=>{const raw=String(s).trim().replace(/[.!?]+$/,'');const m=raw.match(/(?:^|[^\d.,])(?:r\$\s*)?((?:\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[,.]\d{1,2})?)(?:\s*(?:mil|milh[aã]o|milh[õo]es|milhoes))?)(?![\d.,])/i);return m?money(m[1]):null};
 const ptUnits={um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10,onze:11,doze:12,treze:13,catorze:14,quatorze:14,quinze:15,dezesseis:16,dezessete:17,dezoito:18,dezenove:19};
 const ptTens={vinte:20,trinta:30,quarenta:40,cinquenta:50,sessenta:60};
 const parsePtInteger=value=>{const raw=norm(value);if(/^\d{1,2}$/.test(raw))return Number(raw);if(Object.prototype.hasOwnProperty.call(ptUnits,raw))return ptUnits[raw];if(Object.prototype.hasOwnProperty.call(ptTens,raw))return ptTens[raw];const parts=raw.split(/\s+e\s+/);if(parts.length===2&&ptTens[parts[0]]&&ptUnits[parts[1]])return ptTens[parts[0]]+ptUnits[parts[1]];return null};
 const matchNamed=(rows,phrase)=>{const p=norm(phrase);if(!p)return null;const exact=rows.filter(x=>norm(x.name)===p);if(exact.length===1)return exact[0];if(exact.length>1)return null;const partial=rows.filter(x=>{const name=norm(x.name);return name&&(p.includes(name)||name.includes(p))});return partial.length===1?partial[0]:null};
 let pending=null;
 const result=(text,extra={})=>({text,...extra});
 function proposal(op,input,summary,sourceTokens=[]){const tokens=Array.isArray(sourceTokens)?sourceTokens.slice():(sourceTokens?[sourceTokens]:[]);pending={kind:'confirm',op,input,summary,sourceTokens:tokens};return result('Entendi assim: '+summary+'\n\nPara registrar, responda **confirmar**. Para desistir, responda **cancelar**. Ainda não alterei seus dados.',{pending:true})}
 function clarify(op,input,missing,rows,label,summaryFor,sourceToken){pending={kind:'clarify',op,input,missing,choices:rows.map(x=>({id:x.id,name:x.name})),label,summaryFor,sourceTokens:sourceToken?[sourceToken]:[]};return result('Em qual '+label+' devo registrar? '+rows.map(x=>'“'+x.name+'”').join(', ')+'. Responda com o nome exato. Nada foi registrado ainda.',{pending:true})}
 async function execute(op,x){switch(op){
  case 'transaction':return NexoFinance.createTransaction(x);
  case 'transfer':return NexoFinance.transfer(x);
  case 'cardPurchase':return NexoFinance.cardPurchase(x);
  case 'payCard':return NexoFinance.payCard(x);
  case 'account':return NexoFinance.createAccount(x);
  case 'card':return NexoFinance.createCard(x);
  case 'asset':return NexoFinance.createValuation(x,'asset');
  case 'liability':return NexoFinance.createValuation(x,'liability');
  default:throw new Error('Operação não reconhecida.');
 }}
 function accountFor(d,n){return matchNamed(d.accounts,n)}
 function cardFor(d,n){return matchNamed(d.cards,n)}
 function query(text,d){const n=norm(text),t=NexoFinance.totals(d),fmt=(x)=>brl(x);
  if(/\b(patrimonio|patrimonio liquido|quanto vale tudo)\b/.test(n))return 'Seu patrimônio líquido registrado é '+fmt(t.netWorth)+'. Contas: '+fmt(t.accountBalances)+', ativos: '+fmt(t.assets)+', dívidas e faturas: '+fmt(t.liabilities)+'.';
  if(/\b(resumo|balanco|resultado do mes|este mes)\b/.test(n)&&/(resumo|balanco|resultado)/.test(n))return 'Neste mês: receitas '+fmt(t.incomeMonth)+', despesas '+fmt(t.expensesMonth)+', resultado '+fmt(t.resultMonth)+'.';
  if(/quanto (eu )?(gastei|gasto|recebi|ganhei)|total (de )?(gastos|despesas|receitas|entradas)|maior gasto|gastos por categoria/.test(n)){
   const month=date().slice(0,7),rows=d.transactions.filter(x=>(x.date||'').slice(0,7)===month),income=/recebi|ganhei|receitas|entradas/.test(n),kind=income?'income':null;
   const catMatch=['Alimentação','Mercado','Transporte','Educação','Saúde','Moradia','Lazer','Compras','Outros'].find(c=>n.includes(norm(c)));
   const relevant=rows.filter(x=>income?x.type==='income':(x.type==='expense'||x.type==='card_purchase')).filter(x=>!catMatch||norm(x.category)===norm(catMatch));
   const total=relevant.reduce((sum,x)=>sum+x.amountCents,0);
   if(/gastos por categoria/.test(n)){const groups={};relevant.forEach(x=>groups[x.category]=(groups[x.category]||0)+x.amountCents);const top=Object.entries(groups).sort((a,b)=>b[1]-a[1]);return top.length?'Gastos deste mês por categoria:\n'+top.map(([k,v])=>'• '+k+': '+fmt(v)).join('\n'):'Não há despesas registradas neste mês.';}
   return (income?'Receitas':'Despesas')+(catMatch?' em '+catMatch:'')+' neste mês: '+fmt(total)+' em '+relevant.length+' lançamento(s).';
  }
  if(/\b(contas|minhas contas|quais contas)\b/.test(n))return d.accounts.length?'Contas cadastradas:\n'+d.accounts.map(a=>'• '+a.name+': '+fmt(a.balanceCents)).join('\n'):'Você ainda não cadastrou contas na aba Finanças.';
  const cardQuery=/(?:paguei|pagar|pague|quitei|comprei|compra)/.test(n)?null:n.match(/(?:fatura|saldo|limite|quanto devo).*cartao\s+(.+)/);if(cardQuery){const c=matchNamed(d.cards,cardQuery[1]);if(c)return 'Cartão '+c.name+': fatura atual '+fmt(c.balanceCents)+', limite total '+fmt(c.limitCents)+' e limite disponível '+fmt(c.limitCents-c.balanceCents)+'.';}
  if(/\b(cartoes|meus cartoes|faturas)\b/.test(n))return d.cards.length?'Cartões cadastrados:\n'+d.cards.map(c=>'• '+c.name+': fatura '+fmt(c.balanceCents)+'; limite disponível '+fmt(c.limitCents-c.balanceCents)).join('\n'):'Você ainda não cadastrou cartões.';
  if(/\b(minhas parcelas|parcelas em aberto|proximas parcelas|quais parcelas)\b/.test(n)){const open=d.installments.filter(i=>i.status!=='paid'&&i.amountCents>(i.paidCents||0)).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));return open.length?'Parcelas em aberto:\n'+open.slice(0,12).map(i=>{const c=d.cards.find(x=>x.id===i.cardId);return '• '+(c?c.name:'Cartão')+' · '+i.number+'/'+i.total+' · '+fmt(i.amountCents-(i.paidCents||0))+' · vencimento estimado '+i.dueDate}).join('\n'):'Não há parcelas em aberto cadastradas.';}
  const m=n.match(/(?:saldo|quanto tenho|quanto tem).*(?:conta\s+)?(.+)/);if(m){const a=accountFor(d,m[1]);if(a)return 'O saldo de '+a.name+' é '+fmt(a.balanceCents)+'.';}
  if(/\b(saldo|quanto tenho|quanto tem)\b/.test(n)&&!/saldo inicial/.test(n)){if(d.accounts.length===1)return 'O saldo de '+d.accounts[0].name+' é '+fmt(d.accounts[0].balanceCents)+'.';if(d.accounts.length>1)return 'Saldos das contas:\n'+d.accounts.map(a=>'• '+a.name+': '+fmt(a.balanceCents)).join('\n');return 'Você ainda não cadastrou contas. Acesse Finanças para criar a primeira.';}
  return null;
 }
 async function handle(message,sourceToken=null){const text=String(message||'').trim(),n=norm(text);if(!text)return result('Envie uma mensagem.');
  if(pending?.kind==='confirm'){
   if(/^(cancelar|cancela|nao|não|desistir|deixa pra la)$/.test(n)){pending=null;return result('Operação cancelada. Nada foi alterado.');}
   if(/^(confirmar|confirmo|sim|pode|pode confirmar|registrar|registre)$/.test(n)){const p=pending;pending=null;try{await execute(p.op,p.input);return result('Registrado com sucesso. '+p.summary+'\nVocê pode conferir o lançamento na aba Finanças.');}catch(e){return result('Não consegui registrar: '+e.message+' Nenhuma alteração foi aplicada.');}}
   return result('Há uma operação aguardando confirmação. Responda “confirmar” para registrar ou “cancelar” para desistir.');
  }
  if(pending?.kind==='clarify'){
   if(/^(cancelar|cancela|nao|não|desistir)$/.test(n)){pending=null;return result('Operação cancelada. Nada foi alterado.');}
   const p=pending,chosen=p.choices.find(x=>norm(x.name)===n);
   if(!chosen)return result('Não identifiquei essa opção. Escolha um destes nomes: '+p.choices.map(x=>'“'+x.name+'”').join(', ')+'.');
   p.input[p.missing]=chosen.id;const tokens=(p.sourceTokens||[]).slice();if(sourceToken&&!tokens.includes(sourceToken))tokens.push(sourceToken);const summary=typeof p.summaryFor==='function'?p.summaryFor(chosen.name,p.input):String(p.summary||'');pending=null;return proposal(p.op,p.input,summary,tokens);
  }
  const d=await NexoFinance.snapshot();
  const answer=query(text,d);if(answer)return result(answer);
  let m,amount;
  // Create an account with an optional opening balance.
  if((m=text.match(/(?:crie|criar|cadastre|cadastrar|adicione|adicionar)\s+(?:uma\s+)?conta(?:\s+(?:chamada|com nome)\s+|\s+)([a-zà-ÿ0-9 _-]+?)(?:\s+(?:com|e)\s+(?:saldo inicial\s+(?:de\s+)?|saldo\s+(?:de\s+)?)(?:r\$\s*)?([\d.,]+(?:\s*(?:mil|milh[aã]o|milh[õo]es|milhoes))?))?$/i))){
   const name=m[1].trim().replace(/[.!?]+$/,'');const opening=m[2]?money(m[2]):0;if(!name)return result('Informe o nome da conta.');return proposal('account',{name,type:'checking',openingBalanceCents:opening||0},'criar a conta '+name+' com saldo inicial de '+brl(opening||0)+'.',sourceToken);
  }
  // Create a card when its limit and billing days are explicit.
  if((m=text.match(/(?:cadastre|cadastrar|crie|criar|adicione)\s+(?:um\s+)?cart[aã]o\s+(?:chamado\s+)?(.+?)\s+com\s+limite\s+(?:de\s+)?(?:r\$\s*)?([\d.,]+(?:\s*(?:mil|milh[aã]o|milh[õo]es|milhoes))?).*?(?:fecha|fechamento)\s+(?:dia\s+)?(\d{1,2}).*?(?:vence|vencimento)\s+(?:dia\s+)?(\d{1,2})/i))){
   const limit=money(m[2]);if(!limit)return result('Informe um limite válido para o cartão.');return proposal('card',{name:m[1].trim(),limitCents:limit,closingDay:Number(m[3]),dueDay:Number(m[4])},'cadastrar o cartão '+m[1].trim()+' com limite '+brl(limit)+', fechamento dia '+m[3]+' e vencimento dia '+m[4]+'.',sourceToken);
  }
  // Transfer between two of the user's own accounts.
  if((m=text.match(/(?:transf(?:ira|eri|erir|erir)|mover|mov(?:a|er))\s+(?:r\$\s*)?([\d.,]+(?:\s*(?:mil|milh[aã]o|milh[õo]es|milhoes))?)\s+(?:da|de)\s+(?:conta\s+)?(.+?)\s+para\s+(?:a\s+)?(?:conta\s+)?(.+)/i))){amount=money(m[1]);const from=accountFor(d,m[2]),to=accountFor(d,m[3]);if(!amount)return result('Não consegui identificar o valor. Exemplo: “transfira R$ 100 da Principal para Reserva”.');if(!from||!to)return result('Não identifiquei as duas contas. Contas cadastradas: '+d.accounts.map(a=>a.name).join(', ')+'.');return proposal('transfer',{amountCents:amount,fromAccountId:from.id,toAccountId:to.id,date:date()},'transferir '+brl(amount)+' de '+from.name+' para '+to.name+'.',sourceToken);}
  // Card purchase / installments.
  if((m=text.match(/(?:comprei|compra|lance|lancar|registrar compra|passei)\s+(?:r\$\s*)?([\d.,]+(?:\s*(?:mil|milh[aã]o|milh[õo]es|milhoes))?)(?:\s+em\s+(\d{1,2}|[\p{L}]+(?:\s+e\s+[\p{L}]+)?)\s*(?:x|vezes|parcelas?)?)?.*?(?:cart[aã]o\s+(?:de\s+)?(.+))?$/iu))&&/cartao/.test(n)){amount=money(m[1]);if(!amount)return result('Não consegui identificar o valor da compra.');if(!d.cards.length)return result('Cadastre primeiro seu cartão na aba Finanças.');let card=m[3]?cardFor(d,m[3]):(d.cards.length===1?d.cards[0]:null);const count=m[2]?parsePtInteger(m[2]):1;if(!count||count<1||count>60)return result('Informe a quantidade de parcelas entre 1 e 60.');const cat=/mercado|supermercado/.test(n)?'Mercado':/combustivel|gasolina/.test(n)?'Transporte':/farmacia/.test(n)?'Saúde':'Compras';const input={amountCents:amount,cardId:card?.id||null,category:cat,installments:count,date:date(),note:''};if(!card)return clarify('cardPurchase',input,'cardId',d.cards,'cartão',name=>'registrar uma compra de '+brl(amount)+' em '+count+' parcela(s) no cartão '+name+'.',sourceToken);return proposal('cardPurchase',input,'registrar uma compra de '+brl(amount)+' em '+count+' parcela(s) no cartão '+card.name+'.',sourceToken);}
  // Card bill payment.
  if((m=text.match(/(?:paguei|pagar|pague|quitei)\s+(?:r\$\s*)?([\d.,]+(?:\s*(?:mil|milh[aã]o|milh[õo]es|milhoes))?).*?(?:fatura|cartao)\s+(?:do\s+)?(.+?)(?:\s+(?:pela|da|com a)\s+(?:conta\s+)?(.+))?$/i))&&/(fatura|cartao)/.test(n)){amount=money(m[1]);const card=cardFor(d,m[2]);if(!amount)return result('Não consegui identificar o valor do pagamento.');if(!card)return result('Não identifiquei o cartão. Cartões cadastrados: '+d.cards.map(c=>c.name).join(', ')+'.');let account=m[3]?accountFor(d,m[3]):(d.accounts.length===1?d.accounts[0]:null);if(!account){if(!d.accounts.length)return result('Cadastre uma conta para registrar o pagamento.');return clarify('payCard',{amountCents:amount,cardId:card.id,date:date()},'accountId',d.accounts,'conta',name=>'pagar '+brl(amount)+' da fatura de '+card.name+' usando '+name+'.',sourceToken);}return proposal('payCard',{amountCents:amount,cardId:card.id,accountId:account.id,date:date()},'pagar '+brl(amount)+' da fatura de '+card.name+' usando '+account.name+'.',sourceToken);}
  // Ordinary income / expense.
  const isIncome=/\b(recebi|ganhei|entrou|receita|depositaram)\b/.test(n),isExpense=/\b(gastei|paguei|comprei|despesa|saiu)\b/.test(n);
  if(isIncome||isExpense){amount=valueFrom(text);if(!amount)return result('Qual foi o valor? Exemplo: “gastei R$ 35 no mercado”.');if(!d.accounts.length)return result('Antes de registrar, cadastre uma conta na aba Finanças.');const accountMatches=d.accounts.filter(a=>{const name=norm(a.name);return name&&n.includes(name)}).sort((a,b)=>norm(b.name).length-norm(a.name).length);let account=accountMatches[0]||null;if(!account&&d.accounts.length===1)account=d.accounts[0];const category=/mercado|supermercado|alimentacao|comida/.test(n)?'Alimentação':/transporte|onibus|uber|combustivel|gasolina/.test(n)?'Transporte':/livro|papelaria|escola/.test(n)?'Educação':/saude|farmacia/.test(n)?'Saúde':isIncome?'Outras receitas':'Outros';const input={type:isIncome?'income':'expense',amountCents:amount,category,accountId:account?.id||null,date:date(),note:''};if(!account)return clarify('transaction',input,'accountId',d.accounts,'conta',name=>(isIncome?'registrar uma receita de ':'registrar uma despesa de ')+brl(amount)+' em '+category+' na conta '+name+'.',sourceToken);return proposal('transaction',input,(isIncome?'registrar uma receita de ':'registrar uma despesa de ')+brl(amount)+' em '+category+' na conta '+account.name+'.',sourceToken);}
  return result('',{handled:false});
 }
 function cancel(){const had=!!pending;pending=null;return had;}
 function cancelForSource(sourceToken){if(!pending||!sourceToken)return false;const tokens=pending.sourceTokens||[];if(!tokens.includes(sourceToken))return false;pending=null;return true}
 function hasPending(){return !!pending;}
 window.NexoInterpreter=Object.freeze({handle,cancel,cancelForSource,hasPending});
})();
