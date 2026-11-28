/* Versioned migration of the Nexo conversation-era data structure. */
(function(){
 'use strict';
 const CURRENT=5;
 const DEFAULT_MEM=[['abrev','G = ganhei/recebi'],['abrev','A = alimentação'],['abrev','PS = produtos e serviços pessoais'],['abrev','E = escola'],['abrev','I = investimentos'],['abrev','S = saldo (confirmar pelo contexto)']];
 function validDate(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const [y,m,d]=value.split('-').map(Number);if(y<1000)return false;const date=new Date(Date.UTC(y,m-1,d));return date.getUTCFullYear()===y&&date.getUTCMonth()===m-1&&date.getUTCDate()===d}
 function migrate(input){
  const source=input&&typeof input==='object'&&!Array.isArray(input)?input:{};
  let state=Object.assign({txs:[],mem:[],chat:[],pots:[],kb:[]},source);
  for(const key of ['txs','mem','chat','pots','kb'])if(!Array.isArray(state[key]))state[key]=[];
  let version=source.v!==undefined&&source.v!==null&&source.v!==''&&Number.isInteger(Number(source.v))?Number(source.v):4;
  let addDefaultMemories=false;
  const futureVersion=version>CURRENT;
  if(futureVersion){
   // Aceita uma versão futura somente se o núcleo de dados continuar usando
   // a estrutura conhecida. Campos adicionais são preservados; estruturas
   // desconhecidas são recusadas sem tentar reescrever o conteúdo.
   const arrays=['txs','mem','chat','pots','kb'];
   if(arrays.some(key=>!Array.isArray(source[key])))throw new Error('Os dados estão na versão '+version+' do Nexo e usam uma estrutura mais nova incompatível. Atualize o aplicativo antes de editar.');
   const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
   const compatible=
    state.txs.every(x=>object(x)&&['in','out'].includes(x.t)&&Number.isFinite(Number(x.v))&&typeof x.cat==='string'&&validDate(x.date))&&
    state.mem.every(x=>typeof x==='string'||(object(x)&&typeof x.txt==='string'))&&
    state.chat.every(x=>object(x)&&['user','assistant'].includes(x.role)&&(typeof x.content==='string'||object(x.chart)))&&
    state.pots.every(x=>object(x)&&typeof x.nome==='string'&&Number.isFinite(Number(x.v))&&(x.mov==null||Array.isArray(x.mov)))&&
    state.kb.every(x=>object(x)&&typeof x.q==='string'&&typeof x.a==='string');
   if(!compatible)throw new Error('Os dados estão na versão '+version+' do Nexo, mas alguns registros usam uma estrutura que esta edição não reconhece. O conteúdo foi preservado; publique uma versão compatível antes de editar.');
  }
  if(version<1)version=1;
  while(version<CURRENT){
   if(version===4){
    if(!Array.isArray(state.txs))state.txs=[];
    if(!Array.isArray(state.mem))state.mem=[];
    if(!Array.isArray(state.chat))state.chat=[];
    if(!Array.isArray(state.pots))state.pots=[];
    if(!Array.isArray(state.kb))state.kb=[];
    if(state.abbr&&typeof state.abbr==='object'){
     Object.entries(state.abbr).forEach(([key,value])=>state.mem.push({tipo:'abrev',txt:String(key)+' = '+String(value),d:new Date().toLocaleDateString('sv-SE')}));
     delete state.abbr;
    }
    addDefaultMemories=!state.mem.length&&!state.txs.length;
   }
   version++;
  }
  // Normalize records so one malformed row cannot break the entire interface.
  state.mem=state.mem.filter(item=>typeof item==='string'||(item&&typeof item==='object'&&!Array.isArray(item))).map(item=>typeof item==='string'?{tipo:'fato',txt:item,d:new Date().toLocaleDateString('sv-SE')}:Object.assign({},item));
  let nextMemId=1;const usedMemIds=new Set();
  state.mem.forEach(item=>{let id=Number(item.id);if(!Number.isSafeInteger(id)||id<1||usedMemIds.has(id)){while(usedMemIds.has(nextMemId))nextMemId++;id=nextMemId++}item.id=id;usedMemIds.add(id);if(!item.tipo||!['pref','abrev','meta','fato','assunto','instr'].includes(item.tipo))item.tipo='fato';item.txt=String(item.txt??'');item.d=typeof item.d==='string'&&item.d?item.d:new Date().toLocaleDateString('sv-SE')});
  if(addDefaultMemories&&!state.mem.length&&!state.txs.length)DEFAULT_MEM.forEach(([tipo,txt])=>{while(usedMemIds.has(nextMemId))nextMemId++;state.mem.push({id:nextMemId++,tipo,txt,d:new Date().toLocaleDateString('sv-SE')})});
  const money=value=>{const amount=Number(value),cents=Math.round(amount*100);return Number.isFinite(amount)&&Number.isSafeInteger(cents)?cents/100:0};
  state.txs=state.txs.filter(item=>item&&typeof item==='object'&&!Array.isArray(item)).map(item=>{
   const tx=Object.assign({},item);tx.v=Math.abs(money(tx.v));tx.cat=String(tx.cat||'Outros');tx.date=validDate(tx.date)?tx.date:new Date().toLocaleDateString('sv-SE');tx.t=tx.t==='in'?'in':'out';
   return tx;
  });
  let nextTxId=1;const usedTxIds=new Set();
  state.txs.forEach(item=>{let id=Number(item.id);if(!Number.isSafeInteger(id)||id<1||usedTxIds.has(id)){while(usedTxIds.has(nextTxId))nextTxId++;id=nextTxId++}item.id=id;usedTxIds.add(id)});
  const validMoney=(value,positive=false)=>{const amount=Number(value),cents=Math.round(amount*100);return Number.isFinite(amount)&&Number.isSafeInteger(cents)&&Math.abs(amount*100-cents)<1e-7&&(!positive||cents>0)};
  const validId=value=>Number.isSafeInteger(Number(value))&&Number(value)>0;
  const cleanUndo=op=>{
   if(!op||typeof op!=='object'||Array.isArray(op))return null;
   if(op.op==='delete')return validId(op.id)?{op:'delete',id:Number(op.id)}:null;
   if(op.op==='restore'){
    const tx=op.tx;if(!tx||typeof tx!=='object'||Array.isArray(tx)||!validId(tx.id)||!['in','out'].includes(tx.t)||!validMoney(tx.v,true))return null;
    return{op:'restore',tx:{id:Number(tx.id),t:tx.t,v:money(tx.v),cat:String(tx.cat||'Outros'),note:String(tx.note||''),date:validDate(tx.date)?tx.date:new Date().toLocaleDateString('sv-SE'),caixa:typeof tx.caixa==='string'?tx.caixa:''}};
   }
   if(op.op==='edit'){
    if(!validId(op.id))return null;const clean={op:'edit',id:Number(op.id)};if(op.v!=null){if(!validMoney(op.v,true))return null;clean.v=money(op.v)}if(op.cat!=null){if(typeof op.cat!=='string'||!op.cat.trim())return null;clean.cat=op.cat}if(op.note!=null){if(typeof op.note!=='string')return null;clean.note=op.note}if(op.date!=null){if(!validDate(op.date))return null;clean.date=op.date}if(op.t!=null){if(!['in','out'].includes(op.t))return null;clean.t=op.t}return Object.keys(clean).length>2?clean:null;
   }
   if(op.op==='separar')return typeof op.caixa==='string'&&op.caixa.trim()&&validMoney(op.v)&&Number(op.v)!==0?{op:'separar',caixa:op.caixa,v:money(op.v)}:null;
   if(op.op==='transferir')return typeof op.de==='string'&&op.de.trim()&&typeof op.para==='string'&&op.para.trim()&&validMoney(op.v,true)?{op:'transferir',de:op.de,para:op.para,v:money(op.v)}:null;
   if(op.op==='meta')return typeof op.caixa==='string'&&op.caixa.trim()&&validMoney(op.alvo)?{op:'meta',caixa:op.caixa,alvo:money(op.alvo),ate:validDate(op.ate)?op.ate:'',meses:Number.isSafeInteger(Number(op.meses))&&Number(op.meses)>0?Number(op.meses):0,tipo:typeof op.tipo==='string'?op.tipo:null,created:!!op.created}:null;
   if(op.op==='restore_pot'){
    const pot=op.pot;if(!pot||typeof pot!=='object'||Array.isArray(pot)||typeof pot.nome!=='string'||!pot.nome.trim()||!validMoney(pot.v))return null;
    const movements=Array.isArray(pot.mov)?pot.mov.filter(m=>m&&typeof m==='object'&&!Array.isArray(m)&&validMoney(m.v)).slice(-30).map(m=>Object.assign({},m,{d:validDate(m.d)?m.d:new Date().toLocaleDateString('sv-SE'),v:money(m.v),nota:String(m.nota||'')})):[];
    const cleanPot={nome:pot.nome.trim(),v:money(pot.v),mov:movements};if(typeof pot.tipo==='string')cleanPot.tipo=pot.tipo;if(typeof pot.local==='string')cleanPot.local=pot.local;if(Number.isFinite(Number(pot.alvo))&&Number(pot.alvo)>0&&validMoney(pot.alvo,true))cleanPot.alvo=money(pot.alvo);if(validDate(pot.ate))cleanPot.ate=pot.ate;
    const txRefs=Array.isArray(op.txRefs)?op.txRefs.filter(ref=>ref&&typeof ref==='object'&&validId(ref.id)&&typeof ref.caixa==='string').map(ref=>({id:Number(ref.id),caixa:ref.caixa})):[];
    return{op:'restore_pot',pot:cleanPot,txRefs};
   }
   return null;
  };
  state.chat=state.chat.filter(item=>item&&typeof item==='object'&&!Array.isArray(item)).map(item=>{const row=Object.assign({},item,{role:item.role==='user'?'user':'assistant',content:String(item.content??(item.chart?'[gráfico]':'')),undo:Array.isArray(item.undo)?item.undo.map(cleanUndo).filter(Boolean).slice(0,100):[]});if(row.chart&&typeof row.chart==='object'&&!Array.isArray(row.chart)){const chart=row.chart;row.chart=Object.assign({},chart,{tipo:['barras','ranking','pizza','linha','comparativo','calor','kpi'].includes(chart.tipo)?chart.tipo:'barras',periodo:['7d','semanaPassada','mesPassado','anoPassado','30d','mes','ano','tudo'].includes(chart.periodo)?chart.periodo:'mes',dados:['despesas','receitas','caixas'].includes(chart.dados)?chart.dados:'despesas',titulo:typeof chart.titulo==='string'?chart.titulo:'Gráfico'});}else delete row.chart;return row});
  state.pots=state.pots.filter(item=>item&&typeof item==='object'&&!Array.isArray(item)&&String(item.nome||'').trim()).map(item=>{const pot=Object.assign({},item,{nome:String(item.nome).trim(),v:money(item.v),mov:Array.isArray(item.mov)?item.mov.filter(m=>m&&typeof m==='object'&&!Array.isArray(m)).map(m=>Object.assign({},m,{d:validDate(m.d)?m.d:new Date().toLocaleDateString('sv-SE'),v:money(m.v),nota:String(m.nota||'')})):[]});if(Number.isFinite(Number(pot.alvo))&&Number(pot.alvo)>0)pot.alvo=Number(pot.alvo);else delete pot.alvo;return pot;});
  state.kb=state.kb.filter(item=>item&&typeof item==='object'&&!Array.isArray(item)).map(item=>Object.assign({},item,{q:String(item.q||''),a:String(item.a||'')})).filter(item=>item.q&&item.a);
  if(state.pending&&typeof state.pending==='object'&&!Array.isArray(state.pending)&&Array.isArray(state.pending.ops)){const allowed=new Set(['separar','transferir','apagar_caixa','ajustar','meta','add','edit','delete']);const ops=state.pending.ops.filter(op=>op&&typeof op==='object'&&!Array.isArray(op)&&allowed.has(op.op)).slice(0,100);const srcIndex=Number(state.pending.srcIndex);if(ops.length&&Number.isInteger(srcIndex)&&srcIndex>=0&&srcIndex<state.chat.length&&state.chat[srcIndex].role==='user')state.pending={ops,srcIndex};else delete state.pending}else delete state.pending;
  state.v=futureVersion?version:CURRENT;
  return state;
 }
 window.NexoMigrations=Object.freeze({CURRENT_VERSION:CURRENT,migrate});
})();
