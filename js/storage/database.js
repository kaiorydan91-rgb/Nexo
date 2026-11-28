/* Nexo local database layer. No network access and no external dependencies. */
(function(){
 'use strict';
 const DB_NAME='nexo-local';
 const DB_VERSION=3;
 const MAX_AUDIT=500;
 let dbPromise=null,writeQueue=Promise.resolve(),lastFingerprint=null;
 const STORE_DEFS={
  app_state:{keyPath:'key'}, accounts:{keyPath:'id'}, transactions:{keyPath:'id'},
  ledger_entries:{keyPath:'id'}, categories:{keyPath:'id'}, cards:{keyPath:'id'},
  installments:{keyPath:'id'}, goals:{keyPath:'id'}, budgets:{keyPath:'id'},
  debts:{keyPath:'id'}, assets:{keyPath:'id'}, liabilities:{keyPath:'id'},
  recurring:{keyPath:'id'}, conversations:{keyPath:'id'}, memories:{keyPath:'id'},
  knowledge:{keyPath:'id'}, audit_log:{keyPath:'id',autoIncrement:true},
  settings:{keyPath:'key'}, metadata:{keyPath:'key'}
 };
 function clone(value){return JSON.parse(JSON.stringify(value));}
 function createStores(db){
  Object.entries(STORE_DEFS).forEach(([name,opts])=>{
   if(!db.objectStoreNames.contains(name))db.createObjectStore(name,opts);
  });
 }
 function openRequest(version){
  return new Promise((resolve,reject)=>{
   let req,settled=false;
   try{req=version==null?indexedDB.open(DB_NAME):indexedDB.open(DB_NAME,version)}
   catch(err){reject(err);return}
   req.onupgradeneeded=()=>{try{createStores(req.result)}catch(err){try{req.transaction.abort()}catch(_){};if(!settled){settled=true;reject(err)}}};
   req.onsuccess=()=>{const db=req.result;if(settled){db.close();return}settled=true;resolve(db)};
   req.onerror=()=>{if(!settled){settled=true;reject(req.error||new Error('Não foi possível abrir o banco local.'))}};
   req.onblocked=()=>{if(!settled){settled=true;reject(new Error('A atualização do banco local está bloqueada por outra aba ou instalação do Nexo. Feche outras abas do Nexo e tente novamente.'))}};
  });
 }
 function validateSchema(db){
  const missing=Object.keys(STORE_DEFS).filter(name=>!db.objectStoreNames.contains(name));
  if(missing.length)throw new Error('O banco local está na versão '+db.version+', mas faltam estruturas necessárias: '+missing.join(', ')+'. Os dados foram preservados; abra uma versão compatível do Nexo para atualizar o banco.');
  for(const [name,definition] of Object.entries(STORE_DEFS)){
   const actual=db.transaction(name,'readonly').objectStore(name);
   if(actual.keyPath!==definition.keyPath)throw new Error('A estrutura da tabela '+name+' não é compatível com esta versão do Nexo. O banco foi mantido intacto para evitar perda de dados.');
   if(!!actual.autoIncrement!==!!definition.autoIncrement)throw new Error('A configuração da tabela '+name+' não é compatível com esta versão do Nexo. O banco foi mantido intacto.');
  }
 }
 function open(){
  if(!('indexedDB' in window))return Promise.reject(new Error('IndexedDB não está disponível neste navegador.'));
  if(dbPromise)return dbPromise;
  dbPromise=(async()=>{
   // Primeiro abre sem informar uma versão. Isso permite reconhecer um banco
   // criado por uma edição mais recente, em vez de provocar VersionError.
   let db=await openRequest();
   if(db.version<DB_VERSION){
    const dbCurrentVersion=db.version;db.close();
    // Só atualiza quando o banco é mais antigo que esta versão do esquema.
    db=await openRequest(Math.max(DB_VERSION,dbCurrentVersion+1));
   }
   try{validateSchema(db)}catch(err){db.close();throw err}
   db.onversionchange=()=>{db.close();dbPromise=null};
   return db;
  })().catch(err=>{dbPromise=null;throw err});
  return dbPromise;
 }
 function request(req){return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||new Error('Falha na operação do banco local.'))})}
 async function init(){await open();return true}
 async function loadState(){
  const db=await open();const tx=db.transaction('app_state','readonly');
  const rec=await request(tx.objectStore('app_state').get('main'));
  await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Leitura cancelada.'))});
  if(!rec)return null;
  if(!rec.value||typeof rec.value!=='object'||Array.isArray(rec.value))throw new Error('O registro principal do banco local está inválido. A edição foi bloqueada para proteger os dados.');
  const state=rec.value;const stable=clone(state);delete stable.ts;lastFingerprint=JSON.stringify(stable);return state;
 }
 function fingerprint(state){const stable=clone(state);delete stable.ts;return JSON.stringify(stable)}
 function saveState(state,options){
  const snapshot=clone(state),reason=(options&&options.reason)||'Dados atualizados';
  writeQueue=writeQueue.catch(()=>{}).then(async()=>{
   const db=await open();const fp=fingerprint(snapshot),changed=fp!==lastFingerprint;
   await new Promise((resolve,reject)=>{
    const tx=db.transaction(['app_state','audit_log'],'readwrite');
    tx.objectStore('app_state').put({key:'main',value:snapshot,updatedAt:Date.now(),schemaVersion:snapshot.v||5});
    if(changed){
     const audit=tx.objectStore('audit_log');
     const req=audit.getAll();
     req.onsuccess=()=>{const rows=req.result||[];rows.sort((a,b)=>a.id-b.id);rows.slice(0,Math.max(0,rows.length-MAX_AUDIT+1)).forEach(x=>audit.delete(x.id));audit.add({at:Date.now(),reason,summary:{transactions:(snapshot.txs||[]).length,boxes:(snapshot.pots||[]).length,memories:(snapshot.mem||[]).length}})};
     req.onerror=()=>{try{tx.abort()}catch(_){}};
    }
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Falha ao salvar os dados.'));tx.onabort=()=>reject(tx.error||new Error('Gravação cancelada.'));
   });
   lastFingerprint=fp;return true;
  });
  return writeQueue;
 }
 async function financeSnapshot(){
  const names=['accounts','transactions','ledger_entries','cards','installments','assets','liabilities','budgets','goals','debts','recurring'];
  const db=await open(),tx=db.transaction(names,'readonly');
  const out={};
  await Promise.all(names.map(async name=>{out[name]=await request(tx.objectStore(name).getAll())}));
  return out;
 }
 function financeAtomic(mutator,reason){
  if(typeof mutator!=='function')return Promise.reject(new Error('Operação financeira inválida.'));
  const names=['accounts','transactions','ledger_entries','cards','installments','assets','liabilities','budgets','goals','debts','recurring'];
  writeQueue=writeQueue.catch(()=>{}).then(async()=>{
   const db=await open();
   return new Promise((resolve,reject)=>{
    const tx=db.transaction([...names,'audit_log'],'readwrite'),data={};let failed=false,result;
    const fail=e=>{if(failed)return;failed=true;try{tx.abort()}catch(_){};reject(e instanceof Error?e:new Error('Operação financeira cancelada.'))};
    names.forEach(name=>{const req=tx.objectStore(name).getAll();req.onsuccess=()=>{data[name]=req.result||[];if(names.every(n=>Object.prototype.hasOwnProperty.call(data,n))){try{
      result=mutator(data);
      names.forEach(n=>{const store=tx.objectStore(n);store.clear();data[n].forEach(row=>store.put(row))});
      const audit=tx.objectStore('audit_log'),auditReq=audit.getAll();auditReq.onsuccess=()=>{const rows=auditReq.result||[];rows.sort((a,b)=>a.id-b.id);rows.slice(0,Math.max(0,rows.length-MAX_AUDIT+1)).forEach(row=>audit.delete(row.id));audit.add({at:Date.now(),reason:String(reason||'Dados financeiros atualizados'),summary:{accounts:data.accounts.length,transactions:data.transactions.length,cards:data.cards.length,assets:data.assets.length,liabilities:data.liabilities.length}})};auditReq.onerror=()=>fail(auditReq.error||new Error('Não foi possível registrar a alteração financeira.'));
     }catch(e){fail(e)}}};req.onerror=()=>fail(req.error||new Error('Não foi possível ler os dados financeiros.'))});
    tx.oncomplete=()=>resolve(result);tx.onerror=()=>{if(!failed)reject(tx.error||new Error('Falha ao gravar dados financeiros.'))};tx.onabort=()=>{if(!failed)reject(tx.error||new Error('Operação financeira revertida.'))};
   });
  });
  return writeQueue;
 }
 async function listAudit(limit){await writeQueue.catch(()=>{});const db=await open();const tx=db.transaction('audit_log','readonly');const rows=await request(tx.objectStore('audit_log').getAll());return rows.sort((a,b)=>b.id-a.id).slice(0,Math.max(1,Math.min(100,limit||20)))}
 async function createBackup(){
  await writeQueue.catch(()=>{});
  const financeStores=['accounts','transactions','ledger_entries','cards','installments','assets','liabilities','budgets','goals','debts','recurring'];
  const db=await open(),names=['app_state','audit_log',...financeStores],tx=db.transaction(names,'readonly');
  const completed=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Falha ao ler os dados para o backup.'));tx.onabort=()=>reject(tx.error||new Error('Leitura do backup cancelada.'))});
  const jobs=[request(tx.objectStore('app_state').get('main')),request(tx.objectStore('audit_log').getAll())];
  financeStores.forEach(name=>jobs.push(request(tx.objectStore(name).getAll())));
  const values=await Promise.all(jobs);await completed;
  const rec=values[0],audit=values[1],finance=Object.fromEntries(financeStores.map((name,index)=>[name,values[index+2]]));
  if(!rec||!rec.value)throw new Error('Não há dados salvos para exportar.');
  return {format:'nexo-backup',formatVersion:2,createdAt:new Date().toISOString(),appVersion:rec.value.v||5,data:rec.value,finance,audit:audit.sort((a,b)=>a.id-b.id).slice(-MAX_AUDIT)};
 }
 function parseBackup(raw){
  let payload;try{payload=JSON.parse(raw)}catch(e){throw new Error('O arquivo não contém JSON válido.')}
  if(!payload||payload.format!=='nexo-backup'||![1,2].includes(payload.formatVersion))throw new Error('Este arquivo não é um backup compatível do Nexo.');if(payload.formatVersion===2&&(!payload.finance||typeof payload.finance!=='object'))throw new Error('O backup versão 2 não contém os dados financeiros estruturados.');
  if(!payload.data||typeof payload.data!=='object'||Array.isArray(payload.data))throw new Error('O backup não contém dados válidos.');
  for(const key of ['txs','mem','chat','pots','kb'])if(!Array.isArray(payload.data[key]))throw new Error('Estrutura inválida no campo '+key+'.');
  if(['txs','mem','chat','pots','kb'].some(key=>payload.data[key].length>100000))throw new Error('O backup contém volume de dados acima do limite de segurança.');
  const isObject=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
  const safeCents=value=>{const n=Number(value),cents=Math.round(n*100);return Number.isFinite(n)&&Number.isSafeInteger(cents)&&cents>0&&Math.abs(n*100-cents)<1e-7};
  const safeNonNegativeCents=value=>{const n=Number(value),cents=Math.round(n*100);return Number.isFinite(n)&&Number.isSafeInteger(cents)&&cents>=0&&Math.abs(n*100-cents)<1e-7};
  const safeSignedCents=value=>{const n=Number(value),cents=Math.round(n*100);return Number.isFinite(n)&&Number.isSafeInteger(cents)&&Math.abs(n*100-cents)<1e-7};
  const validDate=value=>{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const [y,m,d]=value.split('-').map(Number);if(y<1000)return false;const date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d};
  payload.data.txs.forEach((item,index)=>{if(!isObject(item)||!['in','out'].includes(item.t)||!safeNonNegativeCents(item.v)||typeof item.cat!=='string'||!item.cat.trim()||!validDate(item.date))throw new Error('Registro financeiro inválido na posição '+(index+1)+'.')});
  payload.data.mem.forEach((item,index)=>{if(typeof item!=='string'&&!isObject(item))throw new Error('Lembrança inválida na posição '+(index+1)+'.')});
  payload.data.chat.forEach((item,index)=>{if(!isObject(item)||!['user','assistant'].includes(item.role))throw new Error('Mensagem inválida na posição '+(index+1)+'.')});
  payload.data.pots.forEach((item,index)=>{if(!isObject(item)||typeof item.nome!=='string'||!item.nome.trim()||!Number.isFinite(Number(item.v))||!safeSignedCents(item.v))throw new Error('Caixa inválida na posição '+(index+1)+'.')});
  payload.data.kb.forEach((item,index)=>{if(!isObject(item)||typeof item.q!=='string'||typeof item.a!=='string')throw new Error('Resposta aprendida inválida na posição '+(index+1)+'.')});
  if(payload.finance!=null){
   const financeStores=['accounts','transactions','ledger_entries','cards','installments','assets','liabilities','budgets','goals','debts','recurring'];
   if(!isObject(payload.finance))throw new Error('Estrutura financeira do backup inválida.');
   if(!Object.prototype.hasOwnProperty.call(payload.finance,'recurring'))payload.finance.recurring=[];
   if(financeStores.some(key=>!Array.isArray(payload.finance[key])||payload.finance[key].length>100000))throw new Error('Estrutura financeira do backup inválida.');
   for(const key of financeStores){const seen=new Set();payload.finance[key].forEach((row,index)=>{if(!isObject(row)||typeof row.id!=='string'||!row.id.trim()||seen.has(row.id))throw new Error('Registro financeiro inválido em '+key+' na posição '+(index+1)+'.');seen.add(row.id)})}
   const safeInt=v=>Number.isSafeInteger(v);
   payload.finance.accounts.forEach(x=>{if(typeof x.name!=='string'||!x.name.trim()||typeof x.type!=='string'||!x.type.trim())throw new Error('Conta inválida no backup: nome ou tipo ausente.');if(!safeInt(x.balanceCents)||x.balanceCents<0||!safeInt(x.openingBalanceCents)||x.openingBalanceCents<0)throw new Error('Saldo de conta inválido no backup.')});
   payload.finance.transactions.forEach(x=>{if(!safeInt(x.amountCents)||x.amountCents<=0||!['income','expense','transfer','card_purchase','card_payment'].includes(x.type)||!validDate(x.date))throw new Error('Lançamento financeiro inválido no backup.')});
   payload.finance.cards.forEach(x=>{if(typeof x.name!=='string'||!x.name.trim()||!safeInt(x.limitCents)||x.limitCents<=0||!safeInt(x.balanceCents)||x.balanceCents<0||x.balanceCents>x.limitCents)throw new Error('Cartão inválido no backup: nome, limite ou fatura ausente/inválido.')});
   payload.finance.installments.forEach(x=>{if(!safeInt(x.amountCents)||x.amountCents<=0||!safeInt(x.paidCents||0)||(x.paidCents||0)<0||(x.paidCents||0)>x.amountCents||!validDate(x.dueDate))throw new Error('Parcela inválida no backup.')});
   payload.finance.assets.forEach(x=>{if(typeof x.name!=='string'||!x.name.trim()||!safeInt(x.valueCents)||x.valueCents<=0)throw new Error('Ativo inválido no backup.')});
   payload.finance.liabilities.forEach(x=>{if(typeof x.name!=='string'||!x.name.trim()||!safeInt(x.balanceCents)||x.balanceCents<=0||!validDate(x.date))throw new Error('Dívida inválida no backup.')});
   payload.finance.assets.forEach(x=>{if(!validDate(x.date))throw new Error('Data de ativo inválida no backup.')});
   payload.finance.budgets.forEach(x=>{if(typeof x.category!=='string'||!x.category.trim()||!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(x.month||''))||!safeInt(x.limitCents)||x.limitCents<=0)throw new Error('Orçamento inválido no backup.')});
   payload.finance.goals.forEach(x=>{if(typeof x.name!=='string'||!x.name.trim()||!safeInt(x.targetCents)||x.targetCents<=0||!safeInt(x.currentCents)||x.currentCents<0||(x.targetDate&&!validDate(x.targetDate)))throw new Error('Meta financeira inválida no backup.')});
   payload.finance.recurring.forEach(x=>{if(!['income','expense'].includes(x.type)||!safeInt(x.amountCents)||x.amountCents<=0||typeof x.category!=='string'||!x.category.trim()||typeof x.accountId!=='string'||!x.accountId.trim()||!['weekly','monthly','yearly'].includes(x.frequency)||!validDate(x.nextDate)||!Number.isInteger(x.interval)||x.interval<1||x.interval>12||!Number.isInteger(x.anchorDay)||x.anchorDay<1||x.anchorDay>31||typeof x.active!=='boolean')throw new Error('Lançamento recorrente inválido no backup.')});
   payload.finance.cards.forEach(x=>{if(!Number.isInteger(x.closingDay)||x.closingDay<1||x.closingDay>31||!Number.isInteger(x.dueDay)||x.dueDay<1||x.dueDay>31)throw new Error('Datas de fechamento ou vencimento inválidas no backup.')});
   const accountIds=new Set(payload.finance.accounts.map(x=>x.id)),cardIds=new Set(payload.finance.cards.map(x=>x.id)),transactionIds=new Set(payload.finance.transactions.map(x=>x.id));
   payload.finance.recurring.forEach(x=>{if(!accountIds.has(x.accountId))throw new Error('Recorrência aponta para uma conta inexistente.')});
   payload.finance.transactions.forEach(x=>{
    if(['income','expense','card_payment'].includes(x.type)&&(!accountIds.has(x.accountId)||typeof x.accountId!=='string'))throw new Error('Lançamento aponta para uma conta inexistente.');
    if(x.type==='transfer'&&(!accountIds.has(x.fromAccountId)||!accountIds.has(x.toAccountId)||x.fromAccountId===x.toAccountId))throw new Error('Transferência aponta para contas inválidas.');
    if(['card_purchase','card_payment'].includes(x.type)&&!cardIds.has(x.cardId))throw new Error('Lançamento aponta para um cartão inexistente.');
   });
   payload.finance.ledger_entries.forEach(x=>{if(!transactionIds.has(x.transactionId)||!accountIds.has(x.accountId)||!safeInt(x.deltaCents))throw new Error('Livro-caixa contém vínculo inválido.')});
   payload.finance.installments.forEach(x=>{if(!cardIds.has(x.cardId)||!transactionIds.has(x.transactionId)||typeof x.groupId!=='string')throw new Error('Parcela contém vínculo inválido.')});
  }
  if(payload.audit!=null&&(!Array.isArray(payload.audit)||payload.audit.length>MAX_AUDIT*5||payload.audit.some(row=>!isObject(row))))throw new Error('Histórico de alterações inválido.');
  return payload;
 }
 async function exportRawDatabase(){
  if(!('indexedDB' in window))throw new Error('IndexedDB não está disponível neste navegador.');
  if(typeof indexedDB.databases==='function'){
   const known=await indexedDB.databases();
   if(!known.some(item=>item&&item.name===DB_NAME))throw new Error('O banco local do Nexo não foi encontrado.');
  }
  const db=await new Promise((resolve,reject)=>{
   let req,settled=false;
   try{req=indexedDB.open(DB_NAME)}catch(err){reject(err);return}
   req.onupgradeneeded=event=>{
    if(event.oldVersion===0){
     try{req.transaction.abort()}catch(_){}
     if(!settled){settled=true;reject(new Error('O banco local ainda não existe; nenhuma tabela foi criada.'))}
    }
   };
   req.onsuccess=()=>{if(settled){req.result.close();return}settled=true;resolve(req.result)};
   req.onerror=()=>{if(!settled){settled=true;reject(req.error||new Error('Não foi possível ler o banco local para recuperação.'))}};
   req.onblocked=()=>{if(!settled){settled=true;reject(new Error('A leitura do banco local está bloqueada por outra aba do Nexo. Feche as outras abas e tente novamente.'))}};
  });
  try{
   const names=[];
   for(let i=0;i<db.objectStoreNames.length;i++)names.push(db.objectStoreNames.item?db.objectStoreNames.item(i):db.objectStoreNames[i]);
   const stores={};
   if(names.length){
    const tx=db.transaction(names,'readonly');
    const completed=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Falha ao ler as tabelas locais.'));tx.onabort=()=>reject(tx.error||new Error('Leitura do banco local cancelada.'))});
    await Promise.all(names.map(name=>new Promise((resolve,reject)=>{
     let req;try{req=tx.objectStore(name).getAll()}catch(err){reject(err);return}
     req.onsuccess=()=>{stores[name]=req.result||[];resolve()};
     req.onerror=()=>reject(req.error||new Error('Falha ao ler a tabela '+name+'.'));
    })));
    await completed;
   }
   return {format:'nexo-raw-recovery',formatVersion:1,database:DB_NAME,databaseVersion:db.version,exportedAt:new Date().toISOString(),stores};
  }finally{db.close()}
 }
 function restoreBackup(payload){
  const snapshot=clone(payload.data),auditRows=Array.isArray(payload.audit)?payload.audit.slice(-MAX_AUDIT):[];
  const finance=payload.finance||{accounts:[],transactions:[],ledger_entries:[],cards:[],installments:[],assets:[],liabilities:[],budgets:[],goals:[],debts:[],recurring:[]};
  if(!Array.isArray(finance.recurring))finance.recurring=[];
  writeQueue=writeQueue.catch(()=>{}).then(async()=>{
   const db=await open(),names=['app_state','audit_log','accounts','transactions','ledger_entries','cards','installments','assets','liabilities','budgets','goals','debts','recurring'];
   await new Promise((resolve,reject)=>{
    const tx=db.transaction(names,'readwrite');
    tx.objectStore('app_state').put({key:'main',value:snapshot,updatedAt:Date.now(),schemaVersion:snapshot.v||5});
    const audit=tx.objectStore('audit_log');audit.clear();
    auditRows.forEach(row=>audit.add({at:Number(row.at)||Date.now(),reason:String(row.reason||'Registro importado'),summary:row.summary&&typeof row.summary==='object'?row.summary:{}}));
    audit.add({at:Date.now(),reason:'Backup restaurado',summary:{transactions:(snapshot.txs||[]).length,boxes:(snapshot.pots||[]).length,memories:(snapshot.mem||[]).length}});
    names.filter(n=>n!=='app_state'&&n!=='audit_log').forEach(name=>{const store=tx.objectStore(name);store.clear();(finance[name]||[]).forEach(row=>store.put(row))});
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error||new Error('Falha ao restaurar o backup.'));tx.onabort=()=>reject(tx.error||new Error('Restauração cancelada.'));
   });
   lastFingerprint=fingerprint(snapshot);return true;
  });
  return writeQueue;
 }
 window.NexoStorage=Object.freeze({init,loadState,saveState,listAudit,createBackup,parseBackup,restoreBackup,exportRawDatabase,financeSnapshot,financeAtomic,diagnostics:async()=>{const db=await open();return{name:DB_NAME,version:db.version,requiredVersion:DB_VERSION,stores:Object.keys(STORE_DEFS)};}});
})();
