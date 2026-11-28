const $=s=>document.querySelector(s);
const KB=Array.isArray(window.NEXO_KB)?window.NEXO_KB:[];

const PAL=['#0A84FF','#30D158','#FF9F0A','#BF5AF2','#FF453A','#64D2FF','#FFD60A','#AC8E68'];
const TIPOS={pref:'Preferência',abrev:'Abreviação',meta:'Meta',fato:'Sobre você',assunto:'Em andamento',instr:'Instrução'};
const DEF=[['abrev','G = ganhei/recebi'],['abrev','A = alimentação'],['abrev','PS = produtos e serviços pessoais'],['abrev','E = escola'],['abrev','I = investimentos'],['abrev','S = saldo (confirmar pelo contexto)']];
let S={v:4,txs:[],mem:[],chat:[],pots:[],kb:[]},view='chat',pend=null,cur=null;
let storageMode='indexeddb',storageError='',appReady=false,storageBlocked=false;
const hoje=()=>new Date().toLocaleDateString('sv-SE'),nid=a=>{const used=new Set(a.map(x=>Number(x.id)).filter(Number.isSafeInteger));let id=a.reduce((m,x)=>Math.max(m,Number.isSafeInteger(Number(x.id))?Number(x.id):0),0)+1;if(!Number.isSafeInteger(id))id=1;while(used.has(id)&&Number.isSafeInteger(id))id++;if(!Number.isSafeInteger(id))throw new Error('Não há identificadores seguros disponíveis.');return id};
function preferLegacyState(stored,legacy){return !!legacy&&Number(legacy.ts)>Number(stored&&stored.ts||0)}
function restorePending(){const saved=S.pending;if(!saved||!Array.isArray(saved.ops)||!saved.ops.length){pend=null;delete S.pending;return}const i=Number(saved.srcIndex),src=Number.isInteger(i)?S.chat[i]:null;const fallback=[...S.chat].reverse().find(m=>m&&m.role==='user');pend=saved.ops;pend.src=src&&src.role==='user'?src:(fallback||null);if(!pend.src){pend=null;delete S.pending}}
const bal=()=>S.txs.reduce((s,t)=>s+(t.t==='in'?t.v:-t.v),0),sep=()=>S.pots.reduce((s,p)=>s+p.v,0),livre=()=>bal()-sep();
function el(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
async function load(){
 try{
  await NexoStorage.init();
  const stored=await NexoStorage.loadState();
  let legacyText=null;try{legacyText=localStorage.getItem('nexo_offline')}catch(_){/* O IndexedDB continua sendo a fonte principal quando o localStorage está bloqueado. */}
  if(stored){
   let legacyState=null;try{if(legacyText)legacyState=NexoMigrations.migrate(JSON.parse(legacyText))}catch(_){legacyState=null}
   if(legacyState&&preferLegacyState(stored,legacyState)){S=legacyState;await NexoStorage.saveState(S,{reason:'Recuperação da cópia local mais recente'});}
   else{S=NexoMigrations.migrate(stored);if(JSON.stringify(stored)!==JSON.stringify(S))await NexoStorage.saveState(S,{reason:'Migração e normalização do modelo de dados'});}
   if(legacyText){try{localStorage.removeItem('nexo_offline')}catch(_){/* O IndexedDB já contém os dados escolhidos. */}}
  }
  else{
   S=NexoMigrations.migrate(legacyText?JSON.parse(legacyText):S);
   await NexoStorage.saveState(S,{reason:legacyText?'Migração do armazenamento antigo':'Inicialização do Nexo'});
   if(legacyText){try{localStorage.removeItem('nexo_offline')}catch(_){/* A cópia antiga pode permanecer; o IndexedDB já recebeu os dados. */}}
  }
  storageMode='indexeddb';storageError='';
 }catch(e){
  const primaryError=e&&e.message?e.message:String(e||'erro desconhecido');
  let legacy=null,legacyReadable=true;
  try{legacy=localStorage.getItem('nexo_offline')}catch(_){legacyReadable=false}
  if(legacy){
   try{
    S=NexoMigrations.migrate(JSON.parse(legacy));
    storageMode='localstorage';storageError='O banco IndexedDB não pôde ser aberto ('+primaryError+'). O Nexo está usando uma cópia local de compatibilidade. Faça um backup assim que possível.';
   }catch(err){
    storageMode='blocked';storageBlocked=true;
    storageError='Não foi possível abrir o IndexedDB: '+primaryError+' A cópia local também não pôde ser validada: '+(err&&err.message?err.message:String(err))+'. Nenhum dado foi apagado. Exporte uma cópia bruta de recuperação antes de tentar restaurar um backup.';
   }
  }else if(!window.indexedDB&&legacyReadable){
   storageMode='localstorage';storageError='Este navegador não oferece IndexedDB. O Nexo está usando o armazenamento local de compatibilidade.';
   S=NexoMigrations.migrate(S);try{localStorage.setItem('nexo_offline',JSON.stringify(S))}catch(err){storageBlocked=true;storageError='O navegador bloqueou o armazenamento local ('+(err&&err.message?err.message:'erro desconhecido')+'). Os dados não foram substituídos.'}
  }else{
   storageMode='blocked';storageBlocked=true;S=NexoMigrations.migrate(S);
   storageError='Não foi possível acessar o banco local ('+primaryError+') e não há uma cópia de compatibilidade disponível'+(legacyReadable?' neste navegador.':'; o navegador também bloqueou o acesso ao armazenamento local.')+' A edição foi bloqueada para proteger os dados existentes.';
  }
 }
 restorePending();
 appReady=true;$('#q').disabled=false;$('#f button').disabled=false;render();
}
function save(reason='Dados atualizados'){
 if(storageBlocked)return;
 S.ts=Date.now();
 if(storageMode==='indexeddb'){
  NexoStorage.saveState(S,{reason}).catch(e=>{
   storageMode='localstorage';storageError='Falha ao gravar no IndexedDB. O Nexo mudou para armazenamento local de compatibilidade.';
   try{localStorage.setItem('nexo_offline',JSON.stringify(S));}catch(_){storageBlocked=true;storageError='Falha ao gravar os dados. Edição bloqueada; exporte um backup assim que possível.';render();}
  });
 }else{
  try{localStorage.setItem('nexo_offline',JSON.stringify(S));}
  catch(e){storageBlocked=true;storageError='Falha ao gravar os dados. Edição bloqueada; exporte um backup assim que possível.';render();}
 }
}
function filt(f){f=f||{};return S.txs.filter(t=>(!f.de||t.date>=f.de)&&(!f.ate||t.date<=f.ate)&&(!f.categoria||t.cat.toLowerCase()===String(f.categoria).toLowerCase())&&(!f.tipo||t.t===f.tipo))}
function grupos(l,por,tipo){const g={};l.filter(t=>!tipo||t.t===tipo).forEach(t=>{const k=por==='mes'?t.date.slice(0,7):por==='dia'?t.date:t.cat;g[k]=(g[k]||0)+(tipo?t.v:(t.t==='in'?t.v:-t.v))});
 const e=Object.entries(g);return por==='categoria'?e.sort((a,b)=>b[1]-a[1]):e.sort()}

/* ---------- Gráficos interativos (iguais à versão anterior) ---------- */
const TV={barras:'Barras',ranking:'Ranking',pizza:'Pizza',linha:'Saldo',comparativo:'Entradas × saídas',calor:'Calendário',kpi:'Indicadores'},PER={'7d':'7 dias',semanaPassada:'Semana passada',mesPassado:'Mês passado',anoPassado:'Ano passado','30d':'30 dias',mes:'Mês',ano:'Ano',tudo:'Tudo'};
function perF(sp){const f=Object.assign({},sp.filtros||{}),p=sp.periodo,d=new Date(),iso=x=>x.toLocaleDateString('sv-SE');
 if(p==='7d'||p==='30d'){const a=new Date();a.setDate(d.getDate()-(p==='7d'?6:29));f.de=iso(a);f.ate=iso(d)}else if(p==='semanaPassada'){const a=new Date(d.getFullYear(),d.getMonth(),d.getDate()-((d.getDay()+6)%7)-7),b=new Date(a);b.setDate(a.getDate()+6);f.de=iso(a);f.ate=iso(b)}else if(p==='mesPassado'){const a=new Date(d.getFullYear(),d.getMonth()-1,1),b=new Date(d.getFullYear(),d.getMonth(),0);f.de=iso(a);f.ate=iso(b)}else if(p==='anoPassado'){f.de=(d.getFullYear()-1)+'-01-01';f.ate=(d.getFullYear()-1)+'-12-31'}else if(p==='mes'){f.de=iso(d).slice(0,8)+'01';f.ate=iso(d)}else if(p==='ano'){f.de=iso(d).slice(0,4)+'-01-01';f.ate=iso(d)}else if(p==='tudo'){delete f.de;delete f.ate}return f}
function chart(sp){const NS='http://www.w3.org/2000/svg',c=el('div','card g'),re=()=>{c.replaceWith(chart(sp));save()};c.append(el('h3',null,sp.titulo||'Gráfico'));
 const chips=(o,curk,fn)=>{const r=el('div','chips');Object.entries(o).forEach(([k,t])=>{const b=el('button','chip'+(k===curk?' on':''),t);b.setAttribute('aria-pressed',k===curk);b.onclick=()=>{fn(k);re()};r.append(b)});return r};
 const cx=sp.dados==='caixas';c.append(chips(TV,sp.tipo,k=>sp.tipo=k));if(!cx)c.append(chips(PER,sp.periodo,k=>sp.periodo=k));
 const f=perF(sp),l=filt(f),det=el('div','det mu','Toque no gráfico para ver detalhes.');det.setAttribute('aria-live','polite');
 if(!l.length&&!cx){c.append(el('p','mu','Sem registros nesse período. Escolha outro acima.'));return c}
 const tt=sp.dados==='receitas'?'in':'out',ins=l.filter(t=>t.t==='in'),outs=l.filter(t=>t.t==='out'),sum=a=>a.reduce((s,t)=>s+t.v,0);
 if(sp.tipo==='kpi'){const k=el('div','kp'),top=grupos(l,'categoria','out')[0],dd=new Set(outs.map(t=>t.date)).size||1;let dl='';
  if(f.de&&f.ate){const a=new Date(f.de),b=new Date(f.ate),n=(b-a)/864e5+1,pa=new Date(a-n*864e5).toLocaleDateString('sv-SE'),pb=new Date(a-864e5).toLocaleDateString('sv-SE'),pv=sum(filt(Object.assign({},f,{de:pa,ate:pb})).filter(t=>t.t==='out'));if(pv)dl=(sum(outs)>=pv?'+':'')+Math.round((sum(outs)/pv-1)*100)+'% vs período anterior'}
  [['Receitas',R(sum(ins))],['Despesas',R(sum(outs)),dl],['Resultado',R(sum(ins)-sum(outs))],['Maior gasto',top?top[0]+' · '+R(top[1]):'—'],['Média por dia com gasto',R(sum(outs)/dd)],['Registros',l.length]].forEach(([a,b,x])=>{const d=el('div');d.append(el('span',null,a),el('b',null,b));if(x)d.append(el('span',null,x));k.append(d)});c.append(k);return c}
 const kf=sp.tipo==='linha'||sp.tipo==='calor'||sp.agrupar==='dia'?t=>t.date:sp.agrupar==='mes'||sp.tipo==='comparativo'?(sp.periodo==='7d'||sp.periodo==='30d'?t=>t.date:t=>t.date.slice(0,7)):t=>t.cat;
 const W=320;let H=180;const svg=document.createElementNS(NS,'svg'),mk=(n,a,x)=>{const e=document.createElementNS(NS,n);for(const k in a)e.setAttribute(k,a[k]);if(x!=null)e.textContent=x;svg.append(e);return e};
 const sel=(e,k,head,sub)=>{svg.querySelectorAll('[data-k]').forEach(x=>x.style.opacity=x.dataset.k===k?1:.3);det.className='det';det.replaceChildren(el('b',null,head));if(sub)det.append(el('div','mu',sub));
  if(!cx)l.filter(t=>kf(t)===k).slice(-4).reverse().forEach(t=>det.append(el('div','mu',t.date+' · '+t.cat+(t.note?' · '+t.note:'')+' · '+(t.t==='in'?'+':'−')+R(t.v))))};
 const tap=(e,k,head,sub)=>{e.dataset.k=k;e.setAttribute('tabindex',0);e.onclick=()=>sel(e,k,head,sub);e.onkeydown=x=>{if(x.key==='Enter'||x.key===' '){x.preventDefault();sel(e,k,head,sub)}}};
 let g=cx?S.pots.map(p=>[p.nome,p.v]).concat([['Livre',livre()]]):(()=>{const m={};l.filter(t=>t.t===tt).forEach(t=>{const k=kf(t);m[k]=(m[k]||0)+t.v});const e=Object.entries(m);return sp.agrupar==='dia'||sp.agrupar==='mes'?e.sort():e.sort((a,b)=>b[1]-a[1])})();
 const tot=g.reduce((s,x)=>s+Math.abs(x[1]),0)||1,pc=v=>Math.round(Math.abs(v)/tot*100)+'%';
 if(!g.length&&!cx){c.append(el('p','mu','Não há registros desse tipo no período selecionado. Escolha outro período ou tipo de gráfico.'));return c}
 if(sp.tipo==='pizza'){let a=-Math.PI/2;const r=62,cX=W/2,cY=H/2;
  if(g.length===1){const [k,v]=g[0];tap(mk('circle',{cx:cX,cy:cY,r,fill:'none',stroke:PAL[0],'stroke-width':30}),k,k+': '+R(v),pc(v)+' do total')}
  else g.forEach(([k,v],i)=>{const fr=Math.abs(v)/tot,b=a+fr*Math.PI*2-1e-4,p=x=>[cX+r*Math.cos(x),cY+r*Math.sin(x)],[x1,y1]=p(a),[x2,y2]=p(b);
   tap(mk('path',{d:`M${x1} ${y1}A${r} ${r} 0 ${fr>.5?1:0} 1 ${x2} ${y2}`,fill:'none',stroke:PAL[i%8],'stroke-width':30}),k,k+': '+R(v),pc(v)+' do total');a=b});
  mk('text',{x:cX,y:cY-4,'text-anchor':'middle','font-size':11,opacity:.6},'Total');mk('text',{x:cX,y:cY+14,'text-anchor':'middle','font-size':15,'font-weight':700},R(cx?bal():tot))}
 else if(sp.tipo==='ranking'){g=g.slice(0,8);H=g.length*30+6;const mx=Math.max(...g.map(x=>Math.abs(x[1])))||1;g.forEach(([k,v],i)=>{const y=4+i*30;mk('text',{x:0,y:y+15},k.slice(0,14));
   tap(mk('rect',{x:100,y:y+2,width:Math.max(3,150*Math.abs(v)/mx),height:20,rx:7,fill:PAL[i%8]}),k,k+': '+R(v),pc(v)+' do total');mk('text',{x:104+150*Math.abs(v)/mx,y:y+16},R(v))})}
 else if(sp.tipo==='calor'){const days=[...new Set(l.map(t=>t.date))].sort(),end=new Date(f.ate||hoje()),st=new Date(f.de||days[0]||hoje());if(end-st>41*864e5)st.setTime(end-41*864e5);
  const m={};outs.forEach(t=>m[t.date]=(m[t.date]||0)+t.v);const mx=Math.max(1,...Object.values(m)),off=st.getUTCDay(),n=Math.round((end-st)/864e5)+1;H=Math.ceil((n+off)/7)*42+18;
  'DSTQQSS'.split('').forEach((d,i)=>mk('text',{x:i*45+22,y:11,'text-anchor':'middle',opacity:.5},d));
  for(let i=0;i<n;i++){const d=new Date(st.getTime()+i*864e5).toISOString().slice(0,10),v=m[d]||0,p=i+off;tap(mk('rect',{x:(p%7)*45+2,y:Math.floor(p/7)*42+16,width:41,height:38,rx:9,fill:v?'var(--out)':'currentColor','fill-opacity':v?.15+.85*v/mx:.06}),d,d.slice(8)+'/'+d.slice(5,7)+': '+R(v),v?'gasto do dia':'sem gastos');mk('text',{x:(p%7)*45+8,y:Math.floor(p/7)*42+30,opacity:.7,'pointer-events':'none'},+d.slice(8))}}
 else{const pairs=sp.tipo==='comparativo';let rows;
  if(sp.tipo==='linha'){const m={};l.forEach(t=>m[t.date]=(m[t.date]||0)+(t.t==='in'?t.v:-t.v));let s0=bal()-l.reduce((s,t)=>s+(t.t==='in'?t.v:-t.v),0);rows=Object.entries(m).sort().map(([k,v])=>[k,s0+=v])}
  else if(pairs){const m={};l.forEach(t=>{const k=kf(t);m[k]=m[k]||[0,0];m[k][t.t==='in'?0:1]+=t.v});rows=Object.entries(m).sort()}else rows=g;
  const vals=rows.flatMap(x=>pairs?x[1]:[x[1]]),mx=Math.max(0,...vals),mn=Math.min(0,...vals),rg=(mx-mn)||1,y=v=>8+(H-36)*(mx-v)/rg,n=rows.length,bw=(W-20)/(n||1);
  mk('line',{x1:10,x2:W-10,y1:y(0),y2:y(0),stroke:'currentColor','stroke-opacity':.2});
  if(sp.tipo==='linha'){const pt=rows.map(([k,v],i)=>[10+bw*(i+.5),y(v)]);if(pt.length){mk('path',{d:`M${pt[0][0]} ${y(0)}L${pt.map(p=>p.join(' ')).join('L')}L${pt[n-1][0]} ${y(0)}Z`,fill:PAL[0],'fill-opacity':.15});mk('polyline',{points:pt.map(p=>p.join(',')).join(' '),fill:'none',stroke:PAL[0],'stroke-width':2.5,'stroke-linejoin':'round'})}
   rows.forEach(([k,v],i)=>tap(mk('circle',{cx:pt[i][0],cy:pt[i][1],r:n>20?3:5,fill:PAL[0]}),k,k.slice(8)+'/'+k.slice(5,7)+': saldo '+R(v)))}
  else rows.forEach(([k,v],i)=>{const x0=10+bw*i;if(pairs){[0,1].forEach(j=>mk('rect',{x:x0+bw*(.1+j*.4),y:y(v[j]),width:bw*.38,height:Math.max(1,y(0)-y(v[j])),rx:4,fill:j?'var(--out)':'var(--in)','pointer-events':'none'}));tap(mk('rect',{x:x0,y:0,width:bw,height:H-20,fill:'transparent'}),k,k+': resultado '+R(v[0]-v[1]),'Entradas '+R(v[0])+' · Saídas '+R(v[1]))}
   else tap(mk('rect',{x:x0+bw*.15,y:Math.min(y(v),y(0)),width:bw*.7,height:Math.max(1,Math.abs(y(v)-y(0))),rx:6,fill:PAL[i%8]}),k,k+': '+R(v),pc(v)+' do total');
   if(n<=8)mk('text',{x:x0+bw/2,y:H-6,'text-anchor':'middle',opacity:.6},(k.length>7&&/\d/.test(k)?k.slice(5):k).slice(0,8))})}
 svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.setAttribute('width','100%');svg.setAttribute('role','img');svg.setAttribute('aria-label',(sp.titulo||'gráfico')+'. Toque nos elementos para detalhes.');c.append(svg,det);return c}

/* ---------- Execução de operações financeiras (com confirmação e desfazer) ---------- */
function desc(o){if(o.op==='ajustar'){const p=S.pots.find(x=>nomeCaixa(x.nome).toLowerCase()===nomeCaixa(o.caixa).toLowerCase()),df=+o.v-(p?p.v:0);return'Atualizar “'+o.caixa+'” para '+R(+o.v)+' ('+(df>=0?'rendimento +':'perda ')+R(Math.abs(df))+')'}
 if(o.op==='separar')return(+o.v>=0?'Separar '+R(+o.v)+' para “':'Devolver '+R(-o.v)+' ao livre, de “')+o.caixa+'”';
 if(o.op==='transferir')return'Mover '+R(+o.v)+' de “'+o.de+'” para “'+o.para+'”';
 if(o.op==='apagar_caixa')return'Apagar “'+nomeCaixa(o.caixa)+'” e devolver o valor ao livre';
  if(o.op==='meta')return+o.alvo>0?'Meta “'+o.caixa+'”: '+R(+o.alvo)+(o.ate?' até '+o.ate.slice(8)+'/'+o.ate.slice(5,7)+'/'+o.ate.slice(0,4)+(o.meses?' ('+R(o.alvo/o.meses)+' por mês)':''):''):'Remover a meta de “'+o.caixa+'”';
 if(o.op==='add')return(o.t==='in'?'Receita ':'Despesa ')+R(+o.v)+' em '+o.cat+(o.note?' ('+o.note+')':'')+(o.caixa?(o.t==='in'?' indo para “':' saindo de “')+o.caixa+'”':'')+' — '+(o.date||hoje());
 const t=S.txs.find(x=>x.id==o.id);if(o.op==='delete')return'Excluir #'+o.id+(t?' ('+t.cat+' '+R(t.v)+')':'');
 return'Editar #'+o.id+': '+['v','cat','note','date','t'].filter(k=>o[k]!=null).map(k=>k+' → '+o[k]).join(', ')}
function exec(o){const pot=n=>{n=nomeCaixa(n);let p=S.pots.find(x=>x.nome.toLowerCase()===n.toLowerCase());if(!p){p={nome:n,v:0};S.pots.push(p)}return p},mv=(n,d,nt)=>{const p=pot(n),current=Math.round(p.v*100),delta=Math.round(d*100),next=current+delta;if(!Number.isSafeInteger(current)||!Number.isSafeInteger(delta)||!Number.isSafeInteger(next))throw new Error('O saldo da caixa excede o limite de precisão segura.');p.v=next/100;(p.mov=p.mov||[]).push({d:hoje(),v:delta/100,nota:nt||''});if(p.mov.length>30)p.mov.shift()};
 if(o.op==='separar'){mv(o.caixa,+o.v,+o.v>=0?'Separado do livre':'Devolvido ao livre');return{op:'separar',caixa:o.caixa,v:-o.v}}
 if(o.op==='transferir'){mv(o.de,-o.v,'Para '+o.para);mv(o.para,+o.v,'De '+o.de);return{op:'transferir',de:o.para,para:o.de,v:+o.v}}
 if(o.op==='apagar_caixa'){const nome=nomeCaixa(o.caixa).toLowerCase(),p=S.pots.find(x=>nomeCaixa(x.nome).toLowerCase()===nome);if(!p)return null;const txRefs=S.txs.filter(t=>t.caixa&&nomeCaixa(t.caixa).toLowerCase()===nome).map(t=>({id:t.id,caixa:t.caixa}));txRefs.forEach(ref=>{const t=S.txs.find(x=>x.id==ref.id);if(t)delete t.caixa});S.pots=S.pots.filter(x=>x!==p);return{op:'restore_pot',pot:JSON.parse(JSON.stringify(p)),txRefs}}
 if(o.op==='restore_pot'){S.pots.push(o.pot);(o.txRefs||[]).forEach(ref=>{const t=S.txs.find(x=>x.id==ref.id);if(t)t.caixa=ref.caixa});return{op:'apagar_caixa',caixa:o.pot.nome}}
 if(o.op==='ajustar'){const p=pot(o.caixa),dfCents=Math.round(+o.v*100)-Math.round(p.v*100),df=dfCents/100;if(!dfCents)return null;return exec({op:'add',t:dfCents>0?'in':'out',v:Math.abs(df),cat:'Rendimento',note:'ajuste de '+p.nome,caixa:p.nome})}
 if(o.op==='meta'){const nome=nomeCaixa(o.caixa),existia=S.pots.some(x=>nomeCaixa(x.nome).toLowerCase()===nome.toLowerCase()),p=pot(o.caixa),prev={op:'meta',caixa:p.nome,alvo:p.alvo||0,ate:p.ate||'',meses:0,tipo:p.tipo||null,created:!existia};if(+o.alvo>0){p.alvo=+o.alvo;p.ate=o.ate||'';p.tipo='Meta'}else{delete p.alvo;delete p.ate;if(Object.prototype.hasOwnProperty.call(o,'tipo')){if(o.tipo)p.tipo=o.tipo;else delete p.tipo}else if(p.tipo==='Meta')delete p.tipo;if(o.created&&Math.abs(p.v||0)<.005&&!(p.mov||[]).length&&!S.txs.some(t=>t.caixa&&nomeCaixa(t.caixa).toLowerCase()===nomeCaixa(p.nome).toLowerCase()))S.pots=S.pots.filter(x=>x!==p)}return prev}
  if(o.op==='mem_del'){S.mem=S.mem.filter(m=>m.id!=o.id);return null}
 if(o.op==='add'||o.op==='restore'){const t=o.tx||{id:nid(S.txs),t:o.t,v:+o.v,cat:o.cat,note:o.note||'',date:o.date||hoje(),caixa:o.caixa||''};S.txs.push(t);S.txs.sort((a,b)=>a.id-b.id);if(t.caixa)mv(t.caixa,t.t==='in'?t.v:-t.v,t.cat);return{op:'delete',id:t.id}}
 const i=S.txs.findIndex(x=>x.id==o.id);if(i<0)return null;const t=S.txs[i];
 if(o.op==='delete'){S.txs.splice(i,1);if(t.caixa)mv(t.caixa,t.t==='in'?-t.v:t.v,'Registro #'+t.id+' removido');return{op:'restore',tx:Object.assign({},t)}}
 const inv={op:'edit',id:t.id},antes=t.caixa?(t.t==='in'?t.v:-t.v):0;['v','cat','note','date','t'].forEach(k=>{if(o[k]!=null){inv[k]=t[k];t[k]=k==='v'?+o[k]:o[k]}});if(t.caixa){const depois=t.t==='in'?t.v:-t.v,delta=Math.round((depois-antes)*100)/100;if(delta)mv(t.caixa,delta,'Edição do registro #'+t.id)}return inv}
function validarOperacoes(ops){
 const chave=n=>nomeCaixa(n).toLocaleLowerCase('pt-BR'),saldos=new Map(S.pots.map(p=>[chave(p.nome),Number(p.v)||0]));
 const centavosValidos=value=>{const n=Number(value),c=Math.round(n*100);return Number.isFinite(n)&&Number.isSafeInteger(c)&&Math.abs(n*100-c)<1e-7};
 const contribuicao=t=>(t.t==='in'?1:-1)*Number(t.v||0),txById=id=>S.txs.find(t=>t.id==id);
 const ajustar=(nome,delta)=>{const key=chave(nome);if(!key)return 'Informe o nome da caixa.';const atual=saldos.has(key)?saldos.get(key):0,atualCents=Math.round(atual*100),deltaCents=Math.round(delta*100);if(!Number.isSafeInteger(atualCents)||!Number.isSafeInteger(deltaCents))return 'O saldo da caixa excede o limite de precisão segura.';const nextCents=atualCents+deltaCents;if(!Number.isSafeInteger(nextCents))return 'O saldo da caixa excede o limite de precisão segura.';if(nextCents<0)return 'Saldo insuficiente na caixa “'+nomeCaixa(nome)+'”. Disponível: '+R(atual)+'.';saldos.set(key,nextCents/100);return null};
 for(const o of ops){
  if(o.op==='transferir'){
   const de=chave(o.de),para=chave(o.para),v=Number(o.v);
   if(!de||!para||de===para)return 'A transferência precisa ter duas caixas diferentes.';
   if(!Number.isFinite(v)||v<=0||!centavosValidos(o.v))return 'Informe um valor positivo e válido para transferir.';
   if(!saldos.has(de))return 'A caixa de origem “'+o.de+'” não existe. Crie ou abasteça essa caixa antes da transferência.';
   const erro=ajustar(o.de,-v);if(erro)return 'A caixa “'+o.de+'” tem '+R(saldos.get(de))+'. Não é possível transferir '+R(v)+' sem deixar o saldo negativo.';
   const destError=ajustar(o.para,v);if(destError)return destError;
  }
  if(o.op==='separar'){
   const v=Number(o.v);if(!Number.isFinite(v)||v===0||!centavosValidos(o.v))return 'Informe um valor diferente de zero e válido.';
   const erro=ajustar(o.caixa,v);if(erro)return erro;
  }
  if(o.op==='add'||o.op==='restore'){
   const t=o.op==='restore'?o.tx:o;if(!t||!['in','out'].includes(t.t)||!Number.isFinite(Number(t.v))||Number(t.v)<=0||!centavosValidos(t.v))return 'O lançamento precisa ter um valor positivo e válido.';
   if(t.caixa){const erro=ajustar(t.caixa,contribuicao(t));if(erro)return erro}
  }
  if(o.op==='delete'){
   const t=txById(o.id);if(!t)return 'O registro #'+o.id+' não existe mais. Atualize a conversa e tente novamente.';if(t.caixa){const erro=ajustar(t.caixa,-contribuicao(t));if(erro)return 'Não é possível excluir esse registro: '+erro}
  }
  if(o.op==='restore'&&o.tx&&S.txs.some(t=>t.id===o.tx.id))return 'Não é possível restaurar o registro #'+o.tx.id+' porque esse identificador já foi utilizado por outro lançamento. Nenhum dado foi alterado.';
  if(o.op==='edit'){
   const t=txById(o.id);if(!t)return 'O registro #'+o.id+' não existe mais. Atualize a conversa e tente novamente.';const updated=Object.assign({},t,o);if(o.v!=null&&(!Number.isFinite(Number(o.v))||Number(o.v)<=0||!centavosValidos(o.v)))return 'O lançamento editado precisa ter um valor positivo e válido.';if(o.t!=null&&!['in','out'].includes(o.t))return 'O tipo do lançamento editado é inválido.';if(t&&t.caixa){const delta=contribuicao(updated)-contribuicao(t),erro=ajustar(t.caixa,delta);if(erro)return 'Não é possível editar esse registro: '+erro}
  }
  if(o.op==='ajustar'){
   const v=Number(o.v);if(!chave(o.caixa))return 'Informe o nome da caixa que deseja ajustar.';if(o.v==null||!Number.isFinite(v)||v<0||!centavosValidos(o.v))return 'O saldo ajustado precisa ser um valor válido e não negativo.';
   saldos.set(chave(o.caixa),v);
  }
  if(o.op==='meta'){
   const alvo=Number(o.alvo),nome=chave(o.caixa);if(o.alvo==null||!nome||!Number.isFinite(alvo)||alvo<0||!centavosValidos(o.alvo))return 'A meta precisa ter um valor válido e não negativo.';if(alvo===0&&!saldos.has(nome))return 'Não existe uma meta ou caixa com esse nome para remover.';if(o.meses!=null&&(!Number.isSafeInteger(Number(o.meses))||Number(o.meses)<0))return 'O prazo da meta precisa ser um número inteiro e não negativo de meses.';
  }
  if(o.op==='restore_pot'){
   const nome=chave(o.pot&&o.pot.nome);if(!nome)return 'A caixa a restaurar não tem nome.';if(saldos.has(nome))return 'Já existe uma caixa chamada “'+nomeCaixa(nome)+'”. A restauração foi bloqueada para evitar duplicidade.';const v=Number(o.pot.v);if(o.pot.v==null||!centavosValidos(o.pot.v))return 'O saldo da caixa a restaurar é inválido.';saldos.set(nome,v);
  }
  if(o.op==='apagar_caixa'){const nome=chave(o.caixa);if(!saldos.has(nome))return 'A caixa “'+nomeCaixa(o.caixa)+'” não existe.';saldos.delete(nome)}
 }
 return null;
}
function podeEnviarComPendencia(texto){return !pend||/cancela|desfaz|deixa pra la|esquece isso/.test(norm(texto))}

function apply(ok){const ops=pend,src=ops.src;pend=null;delete S.pending;let msg='Cancelado. Nada foi alterado.';
 if(ok){const erro=validarOperacoes(ops);if(erro){S.chat.push({role:'assistant',content:'Não realizei a operação: '+erro});save('Operação bloqueada por validação de saldo');render();return}
  ops.forEach(o=>{const v=exec(o);if(v&&src)(src.undo=src.undo||[]).push(v)});msg='Feito. Saldo: '+R(bal())+(S.pots.length?' (livre '+R(livre())+')':'')+'.'}
 S.chat.push({role:'assistant',content:msg});save(ok?'Operação confirmada':'Proposta cancelada');render()}
function propor(ops,txt){pend=ops;pend.src=cur;S.chat.push({role:'assistant',content:txt||'Confere aí 👇'});S.pending={ops,srcIndex:S.chat.indexOf(cur)};save('Nova proposta de alteração');render()}
function undesc(x){const t=S.txs.find(y=>y.id==x.id);if(x.op==='delete')return t?(t.t==='in'?'Receita ':'Despesa ')+R(t.v)+' em '+t.cat+' (#'+t.id+') sai do histórico':'Registro #'+x.id;
 if(x.op==='restore')return'O registro #'+x.tx.id+' ('+x.tx.cat+' '+R(x.tx.v)+') volta';if(x.op==='edit')return'A edição do registro #'+x.id+' é desfeita';
 if(x.op==='mem_del'){const m=S.mem.find(y=>y.id==x.id);return'Lembrança apagada: '+(m?m.txt:'#'+x.id)}if(x.op==='transferir')return'Transferência de '+R(x.v)+' para “'+x.de+'” desfeita';
 if(x.op==='meta')return'A meta de “'+x.caixa+'” volta ao que era';if(x.op==='apagar_caixa')return'A caixa “'+x.caixa+'” é removida';if(x.op==='restore_pot')return'A caixa “'+x.pot.nome+'” volta com '+R(x.pot.v);return'Movimento de '+R(Math.abs(x.v))+' em “'+x.caixa+'” desfeito'}
function delMsg(m){const i=S.chat.indexOf(m);if(i<0)return;const inverses=(m.undo||[]).slice().reverse(),erro=validarOperacoes(inverses);if(erro){alert('Não é seguro desfazer essa mensagem agora: '+erro+' Faça os ajustes necessários antes de tentar novamente.');return}let j=i+1;while(j<S.chat.length&&S.chat[j].role!=='user')j++;const removed=j-i;if(S.pending){if(S.pending.srcIndex>=i&&S.pending.srcIndex<j){pend=null;delete S.pending}else if(S.pending.srcIndex>=j)S.pending.srcIndex-=removed}const cancelledFinancePending=!!(window.NexoInterpreter&&NexoInterpreter.cancelForSource(m));if(cur===m)cur=null;S.chat.splice(i,removed);inverses.forEach(exec);if(cancelledFinancePending)S.chat.push({role:'assistant',content:'A proposta financeira foi cancelada porque a mensagem que a originou foi removida.'});save('Mensagem removida e alterações revertidas');render()}
function sheet(m){if($('#sh'))return;const o=el('div');o.id='sh';o.onclick=e=>{if(e.target===o)o.remove()};const c=el('div','card g');c.append(el('h3',null,'Apagar esta mensagem?'),el('p','mu','“'+m.content.slice(0,90)+(m.content.length>90?'…':'')+'”'));
 const u=m.undo||[];if(u.length){c.append(el('p',null,'Isto também será desfeito:'));u.forEach(x=>c.append(el('div','row',undesc(x))))}else c.append(el('p','mu','A resposta do Nexo a ela também sai da conversa.'));
 const r=el('div');r.style.cssText='display:flex;gap:8px;margin-top:10px';const y=el('button','btn p','Apagar'),n=el('button','btn','Cancelar');y.style.background='var(--out)';y.onclick=()=>{o.remove();delMsg(m)};n.onclick=()=>o.remove();r.append(y,n);c.append(r);o.append(c);document.body.append(o);n.focus()}
function hold(e,m){let t;const stop=()=>{clearTimeout(t);e.classList.remove('hold')};e.tabIndex=0;e.setAttribute('aria-label','Sua mensagem. Pressione e segure, ou tecle Delete, para apagar.');
 e.addEventListener('pointerdown',()=>{e.classList.add('hold');t=setTimeout(()=>{stop();navigator.vibrate&&navigator.vibrate(15);sheet(m)},500)});['pointerup','pointerleave','pointercancel','pointermove'].forEach(k=>e.addEventListener(k,k==='pointermove'?x=>{if(Math.abs(x.movementY)>4)stop()}:stop));
 e.addEventListener('contextmenu',x=>{x.preventDefault();stop();sheet(m)});e.addEventListener('keydown',x=>{if(x.key==='Delete'||x.key==='Backspace')sheet(m)})}
function memRow(m){const r=el('div','row'),l=el('span');l.append(el('div',null,m.txt),el('div','mu',TIPOS[m.tipo]+' · desde '+m.d));
 const b=el('button','btn','Esquecer');b.onclick=()=>{S.mem=S.mem.filter(x=>x!==m);save();render()};r.append(l,b);return r}

/* ---------- Dicionários para entender linguagem natural sem IA ---------- */
const R=n=>(n<0?'−':'')+'R$ '+Math.abs(n).toFixed(2).replace('.',',').replace(/\B(?=(\d{3})+(?!\d))/g,'.');
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const SYN={'Alimentação':['comida','alimentacao','lanche','restaurante','mercado','ifood','padaria','almoco','janta','jantar','marmita','feira','supermercado','pizza','hamburguer'],
 'Transporte':['uber','99','gasolina','combustivel','onibus','metro','passagem','carro','moto','estacionamento'],
 'Educação':['escola','faculdade','curso','mensalidade escolar','material escolar','livro didatico'],
 'Moradia':['aluguel','luz','agua','energia','internet','condominio','gas de cozinha'],
 'Saúde':['farmacia','remedio','consulta','medico','dentista','plano de saude','exame'],
 'Lazer':['cinema','show','viagem','jogo','streaming','netflix','bar','balada','passeio'],
 'Produtos e serviços pessoais':['roupa','sapato','salao','barbearia','academia','celular novo','perfume'],
 'Investimentos':['tesouro','cdb','acoes','fundo imobiliario','poupanca']};
const INC_WORDS=['salario','freela','freelance','bonus','venda','vendi','pix recebido','mesada','reembolso','13 salario'];
function catFromWord(w){w=norm(w).trim();if(w.length<3)return null;for(const[cat,ls]of Object.entries(SYN))if(ls.some(s=>w===s||w.startsWith(s)||s.startsWith(w+' ')))return cat;return null}
function abrevFor(tokRaw){const m=S.mem.find(x=>x.tipo==='abrev'&&x.txt.split('=')[0].trim()===tokRaw);if(!m)return null;const val=m.txt.split('=').slice(1).join('=').trim();return val}
function parseValor(s){
 const raw=String(s??'').trim().toLowerCase().replace(/^r\$\s*/,'').replace(/\s*(?:reais?)$/,'');
 const m=raw.match(/^(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(mil)?$/);
 if(!m)return null;let number=m[1];
 if(number.includes(','))number=number.replace(/\./g,'').replace(',','.');
 else if(/^\d{1,3}(?:\.\d{3})+$/.test(number))number=number.replace(/\./g,'');
 const v=Number(number)*(m[2]?1000:1),cents=Math.round(v*100);return Number.isFinite(v)&&Number.isSafeInteger(cents)?cents/100:null;
}
function capNome(s){s=s.trim().replace(/\s+/g,' ');return s.charAt(0).toUpperCase()+s.slice(1)}
function nomeCaixa(s){return capNome(String(s||'').trim().replace(/^(?:de|da|do|das|dos)\s+/i,'').replace(/^(?:o|a|os|as|um|uma)\s+/i,''))}

/* ---------- Calculadora segura ---------- */
function extrairExpressao(q){return String(q||'').trim().replace(/^(quanto\s+(?:é|e)|calcula|qual(?:\s+o\s+resultado)?\s+de)\s+/i,'').replace(/[?!.,;:]+$/,'').trim()}
function calc(expr){
 expr=String(expr||'').trim();if(!expr||expr.length>240)return null;
 const pctDe=expr.match(/^(\d+(?:[.,]\d+)?)\s*%\s*(?:de|do|da)\s*(\d+(?:[.,]\d+)?)$/i);
 if(pctDe){const value=(Number(pctDe[1].replace(',','.'))/100)*Number(pctDe[2].replace(',','.'));return Number.isFinite(value)&&Math.abs(value)<=1e18?value:null}
 const tokens=[];let i=0;const re=/\s*(\d+(?:[.,]\d+)?|[()+\-*/^%])/y;
 while(i<expr.length){re.lastIndex=i;const m=re.exec(expr);if(!m||m.index!==i)return null;tokens.push(m[1]);i=re.lastIndex;if(tokens.length>256)return null;}
 let p=0,depth=0;
 const peek=()=>tokens[p];
 const take=x=>{if(peek()===x){p++;return true}return false};
 function primary(){
  if(take('(')){if(++depth>32)throw Error('depth');const v=expression();if(!take(')'))throw Error('paren');depth--;return percent(v)}
  const t=peek();if(!t||!/^\d/.test(t))throw Error('number');p++;const n=Number(t.replace(',','.'));if(!Number.isFinite(n))throw Error('number');return percent(n);
 }
 function percent(v){while(take('%'))v/=100;return v}
 function power(){const a=primary();if(take('^'))return Math.pow(a,unary());return a}
 function unary(){if(take('+'))return unary();if(take('-'))return -unary();return power()}
 function term(){let v=unary();while(peek()==='*'||peek()==='/'){const op=tokens[p++],b=unary();if(op==='/'&&b===0)throw Error('zero');v=op==='*'?v*b:v/b;}return v}
 function expression(){let v=term();while(peek()==='+'||peek()==='-'){const op=tokens[p++],b=term();v=op==='+'?v+b:v-b;}return v}
 try{const value=expression();if(p!==tokens.length||!Number.isFinite(value)||Math.abs(value)>1e18)return null;return value;}catch(e){return null}
}

/* ---------- Base de conhecimento local (fuzzy match, sem IA) ---------- */
const STOP=new Set(['o','a','os','as','de','da','do','das','dos','que','e','um','uma','para','com','em','no','na','por','qual','quais','como','quero','saber','voce','pode','me','diz','fala','sobre','e','se','eh']);
function toks(s){return norm(s).replace(/[?!.,;:]/g,'').split(/\s+/).filter(w=>w.length>1&&!STOP.has(w))}
function kbMatch(q,min){const qt=toks(q);if(!qt.length)return null;let best=null,bestScore=0;
  const base=KB.concat((S.kb||[]).map(x=>[x.q,x.a]));
  base.forEach(([kq,ka])=>kq.split('|').forEach(v=>{const kt=toks(v);if(!kt.length)return;let hit=0;qt.forEach(w=>{if(kt.includes(w))hit++;else if(kt.some(k=>k.length>3&&(k.includes(w)||w.includes(k))))hit+=.6});
   const score=hit/Math.max(kt.length,qt.length);if(score>bestScore){bestScore=score;best=ka}}));
  return bestScore>=(min||0.45)?best:null}

/* ---------- Diagnóstico (opinião baseada em histórico, sem IA) ---------- */
function diagnostico(){const m0=hoje().slice(0,7),ms={};S.txs.forEach(t=>{const m=t.date.slice(0,7);ms[m]=ms[m]||{in:0,out:0,cat:{}};ms[m][t.t]+=t.v;if(t.t==='out')ms[m].cat[t.cat]=(ms[m].cat[t.cat]||0)+t.v});
 const ks=Object.keys(ms).filter(k=>k<m0),at=ms[m0]||{in:0,out:0,cat:{}};let med=0;ks.forEach(k=>med+=ms[k].out);med=ks.length?med/ks.length:0;
 const dia=+hoje().slice(8),dm=new Date(+m0.slice(0,4),+m0.slice(5),0).getDate(),proj=dia?at.out/dia*dm:0;
 const top=Object.entries(at.cat).sort((a,b)=>b[1]-a[1])[0];
 let txt='Este mês você já gastou '+R(at.out)+'.';
 if(med>0){const dif=Math.round((proj/med-1)*100);txt+=' Na projeção para o fim do mês, dá '+R(Math.round(proj*100)/100)+', '+(dif>=0?dif+'% a mais':Math.abs(dif)+'% a menos')+' que sua média dos meses anteriores ('+R(Math.round(med*100)/100)+').'}
 else txt+=' Ainda não tenho meses anteriores para comparar.';
 if(top)txt+=' Maior gasto: '+top[0]+' ('+R(top[1])+').';
 if(livre()<0)txt+=' Atenção: seu saldo livre está negativo ('+R(livre())+').';
 return txt}

/* ---------- Divisão de valores ---------- */
function dividir(valor,partesTxt){
 valor=Number(valor);if(!Number.isFinite(valor)||valor<=0)return{partes:[],sobra:0,erro:'Informe um valor positivo para dividir.'};
 const parts=partesTxt.split(/,(?!\d)| e /i).map(s=>s.trim()).filter(Boolean);let restoNomes=[],fixos=[],usado=0,invalida=false;
 parts.forEach(p=>{const pm=p.match(/(\d+(?:[.,]\d+)?)\s*%\s*(?:para|em)?\s*(.+)/i);const vm=p.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:reais|r\$)?\s*(?:para|em)\s*(.+)/i);
  if(pm){const pct=Number(pm[1].replace(',','.'));if(!Number.isFinite(pct)||pct<0){invalida=true;return}const v=Math.round(valor*(pct/100)*100)/100;fixos.push([capNome(pm[2]),v]);usado+=v}
  else if(vm){const v=parseValor(vm[1]);if(v==null){invalida=true;return}fixos.push([capNome(vm[2]),v]);usado+=v}
  else{const nome=capNome(p.replace(/^(resto|restante)\s*/i,''));if(nome)restoNomes.push(nome)}});
 if(invalida)return{partes:[],sobra:0,erro:'Uma das quantias informadas não é válida. Confira os valores e tente novamente.'};
 let sobra=Math.round((valor-usado)*100)/100;if(sobra<-.005)return{partes:[],sobra,erro:'As quantias informadas ultrapassam o total que você quer dividir. Revise os valores e percentuais.'};
 if(restoNomes.length){const cada=Math.round(Math.max(0,sobra)/restoNomes.length*100)/100;restoNomes.forEach((n,i)=>fixos.push([n,i===restoNomes.length-1?Math.round((sobra-cada*(restoNomes.length-1))*100)/100:cada]));sobra=0}
 return{partes:fixos,sobra:Math.max(0,sobra)}}

/* ---------- Consultas, resumo e metas ---------- */
function perDe(n){const d=new Date(),iso=x=>x.toLocaleDateString('sv-SE'),a=new Date(d);
  if(/\bhoje\b/.test(n))return['hoje',iso(d),iso(d)];
  if(/\bontem\b/.test(n)){a.setDate(d.getDate()-1);return['ontem',iso(a),iso(a)]}
  if(/semana passada/.test(n)){const inicio=new Date(d.getFullYear(),d.getMonth(),d.getDate()-((d.getDay()+6)%7)-7),fim=new Date(inicio);fim.setDate(inicio.getDate()+6);return['na semana passada',iso(inicio),iso(fim)]}
  if(/(?:ultimos?\s+)?7 dias|semana/.test(n)){a.setDate(d.getDate()-6);return['nos últimos 7 dias',iso(a),iso(d)]}
  if(/(?:ultimos?\s+)?30 dias/.test(n)){a.setDate(d.getDate()-29);return['nos últimos 30 dias',iso(a),iso(d)]}
  if(/mes passado/.test(n))return['no mês passado',iso(new Date(d.getFullYear(),d.getMonth()-1,1)),iso(new Date(d.getFullYear(),d.getMonth(),0))];
  if(/ano passado/.test(n)){const y=d.getFullYear()-1;return['no ano passado',y+'-01-01',y+'-12-31']}
  if(/\bano\b/.test(n))return['neste ano',iso(d).slice(0,4)+'-01-01',iso(d)];
  if(/no total|sempre|\btudo\b/.test(n))return['no total','',''];
  if(/\bmes\b/.test(n))return['este mês',iso(d).slice(0,8)+'01',iso(d)];
  return null}
function catEm(n){const cs=[...new Set(S.txs.map(t=>t.cat).concat(Object.keys(SYN)))].filter(c=>c&&n.includes(norm(c)));if(cs.length)return cs[0];
  for(const w of n.split(/\s+/))if(w.length>3){const c=catFromWord(w);if(c)return c}return null}
function consulta(n,b){b=b||{};const p=perDe(n),tipo=/receb|ganh|receita|entrada/.test(n)?'in':/gast|despesa|saida|paguei/.test(n)?'out':(b.tipo||'out');
  const sp={tipo,cat:/geral|no total|todas/.test(n)?null:(catEm(n)||(b.tipo===tipo?b.cat:null)||null),per:p||b.per||perDe('mes')};S.ctx=sp;
  const l=filt({de:sp.per[1],ate:sp.per[2],categoria:sp.cat,tipo}),s=l.reduce((a,t)=>a+t.v,0),nome=(tipo==='in'?'Receitas':'Gastos')+(sp.cat?' em '+sp.cat:'')+' '+sp.per[0];
  if(!l.length)return nome+': nenhum registro.';
  let r=nome+': '+R(s)+' em '+l.length+' registro'+(l.length>1?'s':'')+' (média '+R(s/l.length)+').';
  if(!sp.cat){const top=grupos(l,'categoria',tipo)[0];if(top)r+=' Maior categoria: '+top[0]+' ('+R(top[1])+').'}
  const mx=l.reduce((m,x)=>x.v>m.v?x:m);return r+' Maior valor: '+R(mx.v)+(mx.note?' ('+mx.note+')':'')+' em '+mx.date.slice(8)+'/'+mx.date.slice(5,7)+'.'}
function resumo(n){const p=perDe(n)||perDe('mes'),l=filt({de:p[1],ate:p[2]});if(!l.length)return'Sem registros '+p[0]+'.';
  const sm=x=>l.filter(t=>t.t===x).reduce((a,t)=>a+t.v,0),top=grupos(l,'categoria','out').slice(0,3).map(([k,v])=>k+' '+R(v)).join(', ');
  return'Resumo '+p[0]+': receitas '+R(sm('in'))+', despesas '+R(sm('out'))+', resultado '+R(sm('in')-sm('out'))+'.'+(top?' Maiores gastos: '+top+'.':'')}
function somarMesesClamped(date,months){const day=date.getDate(),target=new Date(date.getFullYear(),date.getMonth()+months,1),last=new Date(target.getFullYear(),target.getMonth()+1,0).getDate();target.setDate(Math.min(day,last));return target}
function metaInfo(p){const f=Math.round(p.v/p.alvo*100),falta=Math.max(0,p.alvo-p.v);let t=p.nome+': '+R(p.v)+' de '+R(p.alvo)+' ('+Math.min(100,f)+'%).';
  if(falta<=0)return t+' Meta atingida! 🎉';t+=' Faltam '+R(falta)+'.';
  if(p.ate){const m=Math.max(1,Math.ceil((new Date(p.ate)-new Date(hoje()))/2592e6));t+=' Para chegar até '+p.ate.slice(8)+'/'+p.ate.slice(5,7)+'/'+p.ate.slice(0,4)+', guarde cerca de '+R(Math.ceil(falta/m*100)/100)+' por mês.'}return t}

/* ---------- Motor principal: interpreta a mensagem e decide o que fazer ---------- */
function motor(raw){const q=raw.trim(),n=norm(q),tokens=raw.split(/\s+/);

 // 1. Saudações e ajuda
 if(/^(oi|ola|e ai|bom dia|boa tarde|boa noite|opa|fala)\b/.test(n))return{t:'Oi! Posso consultar suas contas, saldos, patrimônio e parcelas; registrar receitas, despesas, transferências e compras no cartão. Antes de qualquer alteração, vou mostrar um resumo e pedir sua confirmação.'};
 if(/obrigad|valeu|vlw/.test(n))return{t:'Disponha!'};
 if(/^(tchau|ate mais|falou)\b/.test(n))return{t:'Até mais!'};
 if(/o que voce faz|pra que voce serve|como voce funciona|^ajuda\b/.test(n))return{t:'Consulto suas contas, cartões, faturas, parcelas e patrimônio; preparo receitas, despesas, transferências, compras parceladas e pagamentos de fatura; também mostro gráficos e acompanho suas caixas e metas antigas. Operações novas exigem confirmação. Tudo funciona localmente, sem internet.'};

 // 2. Hora e data
 if(/que (horas|hora) (e|sao)|horas agora/.test(n))return{t:'Agora são '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'.'};
 if(/que dia e hoje|data de hoje|hoje e dia/.test(n))return{t:'Hoje é '+new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'})+'.'};

 // 3. Cancelar proposta pendente
 if(pend&&/cancela|desfaz|deixa pra la|esquece isso/.test(n)){apply(false);return{done:true}}

 // 4. Memória: ensinar/esquecer abreviação ou fato
 let m;
 if(m=q.match(/^(?:a partir de agora[, ]*)?(?:defin[ae]?|lembr[ae])\s+(?:que\s+)?["']?([A-Za-zÀ-ÿ]{1,4})["']?\s*(?:=|significa|quer dizer|eh)\s*(.+)/i)){
  S.mem.push({id:nid(S.mem),tipo:'abrev',txt:m[1].trim()+' = '+m[2].trim(),d:hoje()});save();return{t:'Anotado: "'+m[1].trim()+'" = '+m[2].trim()+'.'}}
 if(m=q.match(/^lembr[ae]\s+que\s+(.+)/i)){S.mem.push({id:nid(S.mem),tipo:'fato',txt:capNome(m[1]),d:hoje()});save();return{t:'Vou lembrar disso.'}}
 if(m=q.match(/^esque[cç]a?\s+(?:que\s+)?(.+)/i)){const alvo=norm(m[1]);const antes=S.mem.length;S.mem=S.mem.filter(x=>!norm(x.txt).includes(alvo));save();return{t:S.mem.length<antes?'Esqueci isso.':'Não achei essa lembrança.'}}
 if(m=q.match(/^aprenda[:\s]+(.+?)\s*(?:->|=>|resposta[:\s]+)\s*(.+)/i)){S.kb=S.kb||[];S.kb.push({q:m[1].trim(),a:m[2].trim()});save();return{t:'Aprendido. Agora sei responder isso.'}}

 // 5. Calculadora
 if(/^(quanto e|calcula|qual( o resultado)? de)\s+/.test(n)||/^[\d\s()+\-*/.,%]+$/.test(q.trim())){
  const expr=extrairExpressao(q);const r=calc(expr);if(r!=null)return{t:'= '+ (Number.isInteger(r)?r:r.toFixed(2).replace('.',','))}}

 // 5a. Consultas, metas e continuidade da conversa
  const how=/^(como|onde|posso|da pra|o que)\s+(ver|consultar|fazer|saber|usar|funciona|criar|acompanhar|registrar|organizar|dividir|separar|mover|apagar|ensinar)/.test(n);
  if(!how){
   if(S.ctx&&S.ctx.per&&/^e\s+(?!ai\b|ae\b)/.test(n)&&!/\d/.test(n))return{t:consulta(n,S.ctx)};
   if((m=q.match(/(\d[\d.,]*(?:\s*mil)?).*?(?:em\s+)?(\d+)\s*(m[eê]s(?:es)?|anos?)/i))&&/quanto (preciso |devo |tenho que )?(guardar|juntar|poupar|economizar)/.test(n)){const v=parseValor(m[1]),k=/^ano/i.test(m[3])?+m[2]*12:+m[2];
    return{t:'Para juntar '+R(v)+' em '+k+(k>1?' meses':' mês')+', guarde '+R(Math.ceil(v/k*100)/100)+' por mês (sem contar rendimento).'}}
   if(!/quanto/.test(n)&&(m=q.match(/(?:juntar|guardar|economizar|poupar)\s+(?:r\$\s*)?(\d[\d.,]*(?:\s*mil)?)(?:\s*reais)?\s+(?:para|pra)\s+(?:comprar\s+|fazer\s+|pagar\s+)?(?:(?:um|uma|o|a|os|as)\s+)?(.+?)(?:\s+em\s+(\d+)\s*(m[eê]s(?:es)?|anos?)|\s*$)/i))){
    const v=parseValor(m[1]),k=m[3]?(/^ano/i.test(m[4])?+m[3]*12:+m[3]):0,d=somarMesesClamped(new Date(),k);
    propor([{op:'meta',caixa:capNome(m[2].replace(/[.!]+$/,'')),alvo:v,ate:k?d.toLocaleDateString('sv-SE'):'',meses:k}],'Criar esta meta?');return{done:true}}
   if(/minhas? metas?|como (esta|estao|anda|andam) (a |as |minha |minhas )?metas?|quanto falta|progresso d[ao]s? metas?/.test(n)){const ms=S.pots.filter(x=>x.alvo),um=ms.find(x=>n.includes(norm(x.nome)));
    return{t:um?metaInfo(um):ms.length?ms.map(metaInfo).join('\n'):'Você ainda não tem metas. Diga, por exemplo: "quero juntar 3000 para um notebook em 6 meses".'}}
   if(/quanto (eu )?(gastei|gasto|recebi|ganhei|paguei)|(total|soma) (de |dos |das )?(gastos|despesas|receitas|entradas)|maior gasto|gasto medio|quanto foi (gasto|recebido)/.test(n))return{t:consulta(n)};
   if(/resumo|balanco/.test(n))return{t:resumo(n)};
   if(/minhas categorias|gastos por categoria/.test(n)){const g=grupos(filt({}),'categoria','out');return{t:g.length?'Gastos por categoria (total): '+g.map(([k,v])=>k+' '+R(v)).join(', ')+'.':'Ainda não há gastos registrados.'}}}

  // 5b. Perguntas do catálogo financeiro (antes de gráficos e registros, para não virarem lançamento)
  if(/^quanto (rende|renderia|rendem)/.test(n)){const k=kbMatch(q,0.5);return{t:k||'As taxas mudam, então não simulo o rendimento de produtos específicos. Pergunte "como calcular juros compostos" para ver a fórmula e fazer a estimativa.'}}
  if(/\?\s*$|^(o que|oque|como|qual|quais|quando|onde|por que|porque|pq|quanto rende|vale a pena|devo|posso|compensa|diferenca|me explica|explica)\b/.test(n)){const k=kbMatch(q,0.5);if(k)return{t:k}}

  // 6. Gráficos / indicadores
 if(/grafic|mostra|visualiz|compara|evolu[cç][aã]o|panorama|ranking|pizza|calendari|indicador/.test(n)&&!/^(quanto|qnt)/.test(n)){
  let tipo='barras';if(/pizza|proporcao/.test(n))tipo='pizza';else if(/ranking|maiores/.test(n))tipo='ranking';else if(/evolu|saldo ao longo|linha/.test(n))tipo='linha';else if(/compara.*(entrada|saida)|entrada.*saida/.test(n))tipo='comparativo';else if(/calendari/.test(n))tipo='calor';else if(/indicador|resumo|kpi/.test(n))tipo='kpi';
  let periodo='mes';if(/semana passada/.test(n))periodo='semanaPassada';else if(/mes passado/.test(n))periodo='mesPassado';else if(/ano passado/.test(n))periodo='anoPassado';else if(/7 dias|semana/.test(n))periodo='7d';else if(/30 dias/.test(n))periodo='30d';else if(/ano/.test(n))periodo='ano';else if(/sempre|tudo|total/.test(n))periodo='tudo';
  let dados='despesas';if(/receita|entrada/.test(n)&&!/comparativ/.test(n))dados='receitas';if(/caixa|separad/.test(n))dados='caixas';
  const sp={tipo,periodo,dados,titulo:TV[tipo]+(dados==='caixas'?' · saldos separados':'')};
  S.chat.push({role:'assistant',chart:sp,content:'[gráfico]'});return{done:true}}

 // 7. Saldo
 if(/qnt tenho|quanto tenho|meu saldo|quanto (esta |ta )?livre|quanto sobrou|saldo atual/.test(n)){
  let t='Seu saldo é '+R(bal())+'.';if(S.pots.length)t+=' Livre: '+R(livre())+'. Separado: '+R(sep())+'.';return{t}}

 // 8. Opinião / diagnóstico
 if(/gastando muito|vale a pena|o que acha|sua opiniao|devo gastar|estou gastando|como estao meus gastos|analise meus gastos/.test(n))return{t:diagnostico()};

 // 9. Dividir / repartir
 if(m=q.match(/divid[ea]|repart[ei]|separ[ae].*em\b/i)){
  const vm=q.match(/(?:divid[ea]|repart[ei]|separ[ae])\s+(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(mil)?/i);const valor=vm?parseValor(vm[1]+(vm[2]?' mil':'')):livre();
  const restante=q.slice(q.search(/em\s|entre\s/i)).replace(/^(em|entre)\s/i,'');
  if(restante&&restante.length>2){const{partes,sobra,erro}=dividir(valor,restante);if(erro)return{t:erro};
   const ops=partes.filter(([,v])=>v>0.004).map(([nome,v])=>({op:'separar',caixa:nome,v}));
   if(ops.length){propor(ops,'Dividindo '+R(valor)+(sobra>0?' ('+R(sobra)+' ficará livre):':':'));return{done:true}}}
  return{t:'Me diga assim: "divide 1000 em 50% reserva, 30% contas e resto lazer".'}}

 // 10. Saldos separados: transferir entre caixas
 if(m=q.match(/transfer[ei]\w*\s+(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(mil)?\s*(?:reais?\s+)?(?:(?:de|do|da|dos|das)\s+)?(.+?)\s+para\s+(.+)/i)){
  const v=parseValor(m[1]+(m[2]?' mil':''));propor([{op:'transferir',de:nomeCaixa(m[3]),para:nomeCaixa(m[4]),v}]);return{done:true}}

 // 11. Saldos separados: ajustar valor total (rendimento/perda)
 if(m=q.match(/(.+?)\s+agora vale\s+(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(mil)?/i)||(m=q.match(/atualiz\w*\s+(.+?)\s+para\s+(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(mil)?/i))){
  const v=parseValor(m[2]+(m[3]?' mil':''));propor([{op:'ajustar',caixa:capNome(m[1]),v}]);return{done:true}}

 // 12. Saldos separados: apagar caixa
 if(m=q.match(/(?:apaga|remove|fecha)\s+a?\s*caixa\s+(.+)/i)||(m=q.match(/(?:apaga|remove|fecha)\s+(?:a\s+)?(.+?)\s+e devolve/i))){
  propor([{op:'apagar_caixa',caixa:nomeCaixa(m[1])}]);return{done:true}}

 // 13. Saldos separados: separar do livre / retirar de uma caixa / informar saldo já guardado
 if(m=q.match(/^(?:separ[ae]|guard[ae]|poe|põe|coloc[ae])\s+(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(mil)?\s*(?:reais|r\$)?\s*(?:para|na|no|em)\s+(.+)/i)){
  propor([{op:'separar',caixa:capNome(m[3]),v:parseValor(m[1]+(m[2]?' mil':''))}]);return{done:true}}
 if(m=q.match(/^(?:tir[ae]|retir[ae]|devolv[ae])\s+(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(mil)?\s*(?:reais|r\$)?\s*d[aeo]s?\s+(.+)/i)){
  propor([{op:'separar',caixa:capNome(m[3]),v:-parseValor(m[1]+(m[2]?' mil':''))}]);return{done:true}}
 if(m=q.match(/^tenho\s+(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(mil)?\s*(?:reais)?\s*(?:investidos?|guardados?|aplicados?|separados?)\s*(?:n[ao]s?|em)\s+(.+)/i)){
  propor([{op:'add',t:'in',v:parseValor(m[1]+(m[2]?' mil':'')),cat:'Transferência',note:'saldo já existente',caixa:capNome(m[3])}],'Vou registrar esse saldo guardado.');return{done:true}}

 // 14. Editar o último registro ("na verdade foram 12")
 if(m=q.match(/na verdade (?:foram?|era)\s+(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i)||(m=q.match(/^corrig[ae]\s+para\s+(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/i))){
  const last=S.txs[S.txs.length-1];if(last){propor([{op:'edit',id:last.id,v:parseValor(m[1])}]);return{done:true}}}

 // 15. Apagar o último registro
 if(/^(apaga|cancela|desfaz)\s+(isso|o ultimo|aquilo|o registro)/.test(n)){const last=S.txs[S.txs.length-1];if(last){propor([{op:'delete',id:last.id}]);return{done:true}}return{t:'Não achei nada recente para apagar.'}}

 // 16. Registro de receita ou despesa (regra principal)
 {let t=null,v=null,cat=null,note=null,caixa=null;
  if(INC_WORDS.some(w=>n.includes(w))||/\breceb[ie]|ganh[ei]|entrou|caiu na conta/.test(n))t='in';
  if(/gast[ei]i?|pagu[ei]i?|compr[ei]i?|sa[ií]u/.test(n))t='out';
  tokens.forEach(tok=>{const clean=tok.replace(/[.,!?]/g,'');if(clean.length<=3){const val=abrevFor(clean);if(val){if(/ganh|receb/.test(val))t=t||'in';else if(!cat)cat=capNome(val.split('(')[0].split('/')[0])}}});
  const vm=q.match(/(?:^|[^\d.,])(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d.,])\s*(mil)?/i);if(vm)v=parseValor(vm[1]+(vm[2]?' mil':''));
  const catm=q.match(/\b(?:n[ao]|em|de)\s+([a-zà-ú ]{3,25})/i);if(!cat&&catm)cat=catFromWord(catm[1])||capNome(catm[1]);
  if(!cat){for(const w of raw.split(/\s+/))if(catFromWord(w)){cat=catFromWord(w);break}}
  if(v!=null&&(t||cat)){t=t||'out';cat=cat||'Outros';
   const cm=q.match(/d[aeo]\s+(reserva|caixa\s+\w+|\w+)$/i);if(cm&&S.pots.some(p=>p.nome.toLowerCase()===norm(cm[1])))caixa=capNome(cm[1]);
   propor([{op:'add',t,v,cat,note,caixa}]);return{done:true}}}

 // 17. Base de conhecimento local
 const ans=kbMatch(q);if(ans)return{t:ans};

 return{t:'Não achei isso no meu catálogo de finanças. Reformule a pergunta ou me ensine com: "aprenda: '+q+' -> resposta".'}}

/* ---------- Motor financeiro estruturado (Fase 2) ---------- */
const cash=v=>(Number(v||0)/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const parseCashNumber=value=>{let raw=String(value??'').trim().replace(/^r\$\s*/i,'').replace(/\s+/g,'');if(!raw)return NaN;const comma=raw.lastIndexOf(','),dot=raw.lastIndexOf('.');if(comma>=0&&dot>=0){raw=comma>dot?raw.replace(/\./g,'').replace(',','.'):raw.replace(/,/g,'')}else if(comma>=0){if((raw.match(/,/g)||[]).length!==1)return NaN;raw=raw.replace(',','.')}else if(dot>=0){const parts=raw.split('.');if(parts.length>2){if(!/^\d{1,3}$/.test(parts[0])||parts.slice(1).some(part=>!/^\d{3}$/.test(part)))return NaN;raw=parts.join('')}else if(parts[1].length===3&&/^\d{1,3}$/.test(parts[0]))raw=parts.join('')}if(!/^\d+(?:\.\d{1,2})?$/.test(raw))return NaN;return Number(raw)};
const cashInput=v=>{const n=parseCashNumber(v);if(!Number.isFinite(n)||n<=0)throw new Error('Informe um valor maior que zero.');const c=Math.round(n*100);if(!Number.isSafeInteger(c)||c<=0)throw new Error('Valor fora do limite permitido.');return c};
const dateInput=()=>new Date().toLocaleDateString('sv-SE');
function field(label,input){const w=el('label','fin-field');w.append(el('span','mu',label),input);return w}
function finInput(type,placeholder,value){const i=el('input','fin-input');i.type=type;i.placeholder=placeholder||'';if(value!=null)i.value=value;if(type==='number'){i.min='0';i.step='0.01';i.inputMode='decimal'}return i}
function finSelect(items){const s=el('select','fin-input');items.forEach(([v,t])=>{const o=el('option');o.value=v;o.textContent=t;s.append(o)});return s}
function finButton(label,fn,primary=false){const b=el('button','btn'+(primary?' p':''),label);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){alert(e.message||'Não foi possível concluir a operação.')}finally{b.disabled=false}};return b}
function finForm(title,fields,submitText,handler){const c=el('section','card g fin-card');c.append(el('h3',null,title));const grid=el('div','fin-grid');fields.forEach(f=>grid.append(f));c.append(grid,finButton(submitText,handler,true));return c}
function financeDownload(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200)}
function financeCsvCell(value){let s=String(value??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
function exportFinanceCsv(data){
 const accounts=new Map(data.accounts.map(x=>[x.id,x.name])),cards=new Map(data.cards.map(x=>[x.id,x.name]));
 const rows=[['Data','Tipo','Categoria','Valor (centavos)','Conta/Origem','Destino','Cartão','Observação','ID']];
 data.transactions.slice().sort((a,b)=>a.date.localeCompare(b.date)||String(a.id).localeCompare(String(b.id))).forEach(t=>rows.push([t.date,({income:'Receita',expense:'Despesa',transfer:'Transferência',card_purchase:'Compra no cartão',card_payment:'Pagamento de fatura'}[t.type]||t.type),t.category||'',t.amountCents,accounts.get(t.accountId)||accounts.get(t.fromAccountId)||'',accounts.get(t.toAccountId)||'',cards.get(t.cardId)||'',t.note||'',t.id]));
 const csv='\ufeff'+rows.map(row=>row.map(financeCsvCell).join(';')).join('\r\n');financeDownload('nexo-lancamentos-'+hoje()+'.csv',csv,'text/csv;charset=utf-8');
}
function renderFinanceReport(host,data,from,to){
 const result=NexoFinance.report(data,{from,to});host.replaceChildren();
 const k=el('div','kp');[['Receitas',cash(result.incomeCents)],['Despesas',cash(result.expenseCents)],['Resultado',cash(result.resultCents)],['Lançamentos',String(result.count)]].forEach(([label,value])=>{const x=el('div');x.append(el('span',null,label),el('b',null,value));k.append(x)});host.append(k);
 host.append(el('p','mu','Período: '+result.from.split('-').reverse().join('/')+' a '+result.to.split('-').reverse().join('/')));
 host.append(el('h3',null,'Despesas por categoria'));
 if(!result.byCategory.length)host.append(el('p','mu','Não há despesas nesse período.'));
 const max=result.byCategory[0]?.amountCents||1;
 result.byCategory.slice(0,10).forEach(item=>{const box=el('div','g'),r=el('div','row');r.append(el('span',null,item.category),el('b',null,cash(item.amountCents)));const bar=el('div','progress-track'),fill=el('i','progress-fill');fill.style.width=Math.max(2,Math.round(item.amountCents/max*100))+'%';bar.append(fill);box.append(r,bar);host.append(box)});
 if(result.series.length){host.append(el('h3',null,'Movimento por mês'));result.series.slice(-6).forEach(item=>{const r=el('div','row');r.append(el('span',null,item.month),el('span','mu','Entradas '+cash(item.incomeCents)+' · Saídas '+cash(item.expenseCents)));host.append(r)})}
}
async function renderFinance(root){
 if(storageMode!=='indexeddb'){root.append(el('div','card g','O módulo financeiro estruturado precisa do IndexedDB. Neste navegador o Nexo está em modo de compatibilidade; seus dados antigos continuam preservados, mas contas e cartões não podem ser alterados aqui.'));return}
 let d;try{d=await NexoFinance.snapshot()}catch(e){root.append(el('div','card g','Não foi possível carregar os dados financeiros: '+e.message));return}if(view!=='fin')return;
 const totals=NexoFinance.totals(d),headerBalance=$('#bal');headerBalance.replaceChildren(document.createTextNode(cash(totals.accountBalances)),el('small',null,'saldo nas contas'));
 const section=title=>root.append(el('h2',null,title));
 const accountOpts=d.accounts.map(a=>[a.id,a.name+' · '+cash(a.balanceCents)]),cardOpts=d.cards.map(c=>[c.id,c.name+' · fatura '+cash(c.balanceCents)]);
 const summary=el('div','card g'),kp=el('div','kp');[['Saldo em contas',cash(totals.accountBalances)],['Patrimônio líquido',cash(totals.netWorth)],['Receitas no mês',cash(totals.incomeMonth)],['Despesas no mês',cash(totals.expensesMonth)],['Resultado do mês',cash(totals.resultMonth)],['Dívidas + faturas',cash(totals.liabilities)]].forEach(([k,val])=>{const x=el('div');x.append(el('span',null,k),el('b',null,val));kp.append(x)});summary.append(el('h3',null,'Visão financeira'),kp);root.append(summary);

 // Fase 4 — análise a partir do livro-caixa estruturado.
 section('Análises e relatórios');
 const analysis=el('div','card g'),period=el('div','fin-grid'),today=dateInput(),from=finInput('date','',today.slice(0,8)+'01'),to=finInput('date','',today);period.append(field('De',from),field('Até',to));analysis.append(period);
 const reportResult=el('div','g');const updateReport=()=>{try{renderFinanceReport(reportResult,d,from.value,to.value)}catch(e){reportResult.replaceChildren(el('p','out',e.message))}};
 analysis.append(finButton('Atualizar relatório',updateReport,true),reportResult);root.append(analysis);updateReport();

 // Fase 5 — orçamentos, objetivos e recorrências.
 section('Planejamento');
 const budgetMonth=finInput('month','',today.slice(0,7)),budgetCategory=finInput('text','Ex.: Alimentação'),budgetLimit=finInput('number','Limite em R$', '0');
 root.append(finForm('Orçamento mensal por categoria',[field('Mês',budgetMonth),field('Categoria',budgetCategory),field('Limite (R$)',budgetLimit)],'Salvar orçamento',async()=>{await NexoFinance.saveBudget({month:budgetMonth.value,category:budgetCategory.value,limitCents:cashInput(budgetLimit.value)});render()}));
 const budgets=el('div','card g');const paintBudgets=()=>{budgets.replaceChildren();const statuses=NexoFinance.budgetStatus(d,budgetMonth.value||today.slice(0,7));if(!statuses.length){budgets.append(el('p','mu','Nenhum orçamento definido para este mês.'));return}statuses.forEach(b=>{const item=el('div','g'),row=el('div','row');row.append(el('b',null,b.category),el('span',b.remainingCents<0?'out':'mu',cash(b.spentCents)+' / '+cash(b.limitCents)));const track=el('div','progress-track'),fill=el('i','progress-fill'+(b.percent>=100?' danger':''));fill.style.width=Math.min(100,Math.max(0,b.percent))+'%';track.append(fill);const foot=el('div','row');foot.append(el('span','mu',b.remainingCents>=0?'Restam '+cash(b.remainingCents):'Acima do limite em '+cash(-b.remainingCents)),finButton('Remover',async()=>{await NexoFinance.deleteBudget(b.id);render()}));item.append(row,track,foot);budgets.append(item)})};
 budgetMonth.onchange=paintBudgets;root.append(budgets);paintBudgets();
 const goalName=finInput('text','Ex.: Reserva de emergência'),goalTarget=finInput('number','Valor desejado'),goalDate=finInput('date','');
 root.append(finForm('Meta financeira',[field('Nome',goalName),field('Valor-alvo (R$)',goalTarget),field('Prazo (opcional)',goalDate)],'Criar meta',async()=>{await NexoFinance.createGoal({name:goalName.value,targetCents:cashInput(goalTarget.value),targetDate:goalDate.value});render()}));
 const goals=el('div','card g');if(!d.goals.length)goals.append(el('p','mu','Nenhuma meta criada.'));d.goals.forEach(g=>{const wrap=el('div','g'),row=el('div','row'),pct=Math.round(g.currentCents/g.targetCents*100);row.append(el('b',null,g.name),el('span','mu',cash(g.currentCents)+' / '+cash(g.targetCents)));const track=el('div','progress-track'),fill=el('i','progress-fill');fill.style.width=Math.min(100,Math.max(0,pct))+'%';track.append(fill);const details=el('div','row');details.append(el('span','mu',(g.targetDate?'Prazo '+g.targetDate+' · ':'')+Math.min(100,pct)+'% concluído'),finButton('Adicionar valor',async()=>{const raw=prompt('Quanto deseja acrescentar à meta '+g.name+'? (R$)');if(raw==null)return;const value=cashInput(raw);await NexoFinance.updateGoalProgress(g.id,value);render()}),finButton('Remover',async()=>{if(!confirm('Remover esta meta?'))return;await NexoFinance.deleteGoal(g.id);render()}));wrap.append(row,track,details);goals.append(wrap)});root.append(goals);
 const recurringType=finSelect([['expense','Despesa'],['income','Receita']]),recurringAmount=finInput('number','Valor'),recurringCategory=finInput('text','Categoria'),recurringAccount=finSelect(accountOpts),recurringFrequency=finSelect([['monthly','Mensal'],['weekly','Semanal'],['yearly','Anual']]),recurringDate=finInput('date','',today),recurringNote=finInput('text','Opcional');
 if(d.accounts.length)root.append(finForm('Lançamentos recorrentes',[field('Tipo',recurringType),field('Valor (R$)',recurringAmount),field('Categoria',recurringCategory),field('Conta',recurringAccount),field('Frequência',recurringFrequency),field('Primeira data',recurringDate),field('Observação',recurringNote)],'Criar recorrência',async()=>{await NexoFinance.createRecurring({type:recurringType.value,amountCents:cashInput(recurringAmount.value),category:recurringCategory.value,accountId:recurringAccount.value,frequency:recurringFrequency.value,firstDate:recurringDate.value,note:recurringNote.value});render()}));
 const recurringBox=el('div','card g');if(!d.recurring.length)recurringBox.append(el('p','mu','Nenhum lançamento recorrente.'));d.recurring.slice().sort((a,b)=>a.nextDate.localeCompare(b.nextDate)).forEach(r=>{const box=el('div','g'),row=el('div','row'),account=d.accounts.find(a=>a.id===r.accountId);row.append(el('b',null,(r.type==='income'?'Receita · ':'Despesa · ')+r.category),el('span',null,cash(r.amountCents)));const detail=el('div','mu','Conta: '+(account?.name||'indisponível')+' · Próxima data: '+r.nextDate+' · '+({weekly:'semanal',monthly:'mensal',yearly:'anual'}[r.frequency]||r.frequency)+(r.active?'':' · pausada'));const actions=el('div','row');if(r.active&&r.nextDate<=today)actions.append(finButton('Registrar ocorrência',async()=>{await NexoFinance.recordRecurring(r.id);render()},true));actions.append(finButton(r.active?'Pausar':'Reativar',async()=>{await NexoFinance.setRecurringActive(r.id,!r.active);render()}),finButton('Remover',async()=>{if(!confirm('Remover esta regra recorrente? Os lançamentos já registrados serão mantidos.'))return;await NexoFinance.deleteRecurring(r.id);render()}));box.append(row,detail,actions);recurringBox.append(box)});root.append(recurringBox);
 root.append(el('p','data-note','As recorrências nunca lançam valores automaticamente: o Nexo apenas avisa quando chega a data e espera você tocar em “Registrar ocorrência”. Metas são indicadores de progresso e não alteram o saldo das contas nem o patrimônio líquido.'));

 // Cadastro e operações existentes.
 section('Contas e movimentações');
 root.append(finForm('Nova conta',[field('Nome',finInput('text','Ex.: Conta principal')),field('Tipo',finSelect([['checking','Conta corrente'],['savings','Poupança'],['cash','Dinheiro'],['investment','Conta de investimentos']])),field('Saldo inicial (R$)',finInput('number','0,00','0'))],'Criar conta',async()=>{const f=[...root.querySelectorAll('.fin-card')].find(x=>x.querySelector('h3')?.textContent==='Nova conta'),i=f.querySelectorAll('input,select');const opening=Number(String(i[2].value||'0').replace(',','.'));if(!Number.isFinite(opening)||opening<0)throw new Error('Informe um saldo inicial válido.');await NexoFinance.createAccount({name:i[0].value,type:i[1].value,openingBalanceCents:Math.round(opening*100)});render()}));
 if(d.accounts.length){root.append(finForm('Registrar receita ou despesa',[field('Tipo',finSelect([['expense','Despesa'],['income','Receita']])),field('Valor (R$)',finInput('number','0,00')),field('Categoria',finInput('text','Ex.: Alimentação')),field('Conta',finSelect(accountOpts)),field('Data',finInput('date','',today)),field('Observação',finInput('text','Opcional'))],'Registrar lançamento',async()=>{const f=[...root.querySelectorAll('.fin-card')].find(x=>x.querySelector('h3')?.textContent==='Registrar receita ou despesa'),i=f.querySelectorAll('input,select');await NexoFinance.createTransaction({type:i[0].value,amountCents:cashInput(i[1].value),category:i[2].value,accountId:i[3].value,date:i[4].value,note:i[5].value});render()}));
  if(d.accounts.length>1)root.append(finForm('Transferir entre contas',[field('Origem',finSelect(accountOpts)),field('Destino',finSelect(accountOpts)),field('Valor (R$)',finInput('number','0,00')),field('Data',finInput('date','',today)),field('Observação',finInput('text','Opcional'))],'Transferir',async()=>{const f=[...root.querySelectorAll('.fin-card')].find(x=>x.querySelector('h3')?.textContent==='Transferir entre contas'),i=f.querySelectorAll('input,select');await NexoFinance.transfer({fromAccountId:i[0].value,toAccountId:i[1].value,amountCents:cashInput(i[2].value),date:i[3].value,note:i[4].value});render()}));
 }
 root.append(finForm('Cadastrar cartão',[field('Nome',finInput('text','Ex.: Cartão principal')),field('Limite (R$)',finInput('number','0,00')),field('Fechamento (dia)',finInput('number','1 a 31','25')),field('Vencimento (dia)',finInput('number','1 a 31','5'))],'Adicionar cartão',async()=>{const f=[...root.querySelectorAll('.fin-card')].find(x=>x.querySelector('h3')?.textContent==='Cadastrar cartão'),i=f.querySelectorAll('input');await NexoFinance.createCard({name:i[0].value,limitCents:cashInput(i[1].value),closingDay:Number(i[2].value),dueDay:Number(i[3].value)});render()}));
 if(d.cards.length){root.append(finForm('Compra no cartão',[field('Cartão',finSelect(cardOpts)),field('Valor total (R$)',finInput('number','0,00')),field('Categoria',finInput('text','Ex.: Compras')),field('Parcelas',finInput('number','1 a 60','1')),field('Data da compra',finInput('date','',today)),field('Observação',finInput('text','Opcional'))],'Registrar compra',async()=>{const f=[...root.querySelectorAll('.fin-card')].find(x=>x.querySelector('h3')?.textContent==='Compra no cartão'),i=f.querySelectorAll('input,select');await NexoFinance.cardPurchase({cardId:i[0].value,amountCents:cashInput(i[1].value),category:i[2].value,installments:Number(i[3].value),date:i[4].value,note:i[5].value});render()}));
  if(d.accounts.length)root.append(finForm('Pagar fatura',[field('Cartão',finSelect(cardOpts)),field('Conta de pagamento',finSelect(accountOpts)),field('Valor pago (R$)',finInput('number','0,00')),field('Data',finInput('date','',today))],'Registrar pagamento',async()=>{const f=[...root.querySelectorAll('.fin-card')].find(x=>x.querySelector('h3')?.textContent==='Pagar fatura'),i=f.querySelectorAll('input,select');await NexoFinance.payCard({cardId:i[0].value,accountId:i[1].value,amountCents:cashInput(i[2].value),date:i[3].value});render()}));
 }
 root.append(finForm('Cadastrar ativo',[field('Nome',finInput('text','Ex.: Reserva em dinheiro')),field('Valor atual (R$)',finInput('number','0,00')),field('Data de avaliação',finInput('date','',today)),field('Observação',finInput('text','Opcional'))],'Adicionar ativo',async()=>{const f=[...root.querySelectorAll('.fin-card')].find(x=>x.querySelector('h3')?.textContent==='Cadastrar ativo'),i=f.querySelectorAll('input');await NexoFinance.createValuation({name:i[0].value,amountCents:cashInput(i[1].value),date:i[2].value,note:i[3].value},'asset');render()}));
 root.append(finForm('Cadastrar dívida',[field('Nome',finInput('text','Ex.: Empréstimo')),field('Saldo devedor (R$)',finInput('number','0,00')),field('Data de avaliação',finInput('date','',today)),field('Observação',finInput('text','Opcional'))],'Adicionar dívida',async()=>{const f=[...root.querySelectorAll('.fin-card')].find(x=>x.querySelector('h3')?.textContent==='Cadastrar dívida'),i=f.querySelectorAll('input');await NexoFinance.createValuation({name:i[0].value,amountCents:cashInput(i[1].value),date:i[2].value,note:i[3].value},'liability');render()}));
 const list=(title,rows,formatter)=>{section(title);const c=el('div','card g');if(!rows.length)c.append(el('p','mu','Nenhum item cadastrado.'));rows.forEach(row=>c.append(formatter(row)));root.append(c)};
 list('Contas',d.accounts,a=>{const r=el('div','row'),left=el('span');left.append(el('b',null,a.name),el('div','mu',({checking:'Conta corrente',savings:'Poupança',cash:'Dinheiro',investment:'Investimentos'}[a.type]||a.type)));r.append(left,el('b',null,cash(a.balanceCents)));return r});
 list('Cartões e faturas',d.cards,c=>{const r=el('div','row'),left=el('span');left.append(el('b',null,c.name),el('div','mu','Limite '+cash(c.limitCents)+' · disponível '+cash(c.limitCents-c.balanceCents)+' · fecha dia '+c.closingDay+', vence dia '+c.dueDay));r.append(left,el('b',null,cash(c.balanceCents)));return r});
 list('Ativos e dívidas',d.assets.concat(d.liabilities.map(x=>({...x,_debt:true})),d.cards.filter(x=>x.balanceCents>0).map(x=>({id:x.id,name:x.name+' · fatura',balanceCents:x.balanceCents,_debt:true}))),(x)=>{const r=el('div','row'),left=el('span');left.append(el('b',null,x.name),el('div','mu',x._debt?'Dívida / passivo':'Ativo'));r.append(left,el('b',x._debt?'out':'in',cash(x._debt?x.balanceCents:x.valueCents)));return r});
 list('Parcelas em aberto',d.installments.filter(x=>x.status!=='paid'&&x.amountCents>(x.paidCents||0)).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)),x=>{const r=el('div','row'),left=el('span');left.append(el('b',null,'Parcela '+x.number+'/'+x.total),el('div','mu','Vencimento estimado: '+x.dueDate+(x.status==='partial'?' · pagamento parcial':'')));r.append(left,el('b',null,cash(x.amountCents-(x.paidCents||0))));return r});

 // Fase 6 — histórico pesquisável, edição protegida e exportação CSV.
 section('Histórico de lançamentos');const search=finInput('search','Buscar categoria, conta ou observação'),kind=finSelect([['all','Todos os tipos'],['income','Receitas'],['expense','Despesas'],['transfer','Transferências'],['card_purchase','Compras no cartão'],['card_payment','Pagamentos de fatura']]),filterFrom=finInput('date',''),filterTo=finInput('date','');filterFrom.value='';filterTo.value='';const filters=el('div','fin-grid');filters.append(field('Buscar',search),field('Tipo',kind),field('De',filterFrom),field('Até',filterTo));root.append(filters);
 root.append(finButton('Exportar lançamentos CSV',()=>exportFinanceCsv(d)));
 const txHost=el('div','g');root.append(txHost);
 const paintTransactions=()=>{txHost.replaceChildren();let rows=d.transactions.slice().sort((a,b)=>b.date.localeCompare(a.date)||String(b.id).localeCompare(String(a.id)));const q=search.value.trim().toLocaleLowerCase('pt-BR');rows=rows.filter(t=>(kind.value==='all'||t.type===kind.value)&&(!filterFrom.value||t.date>=filterFrom.value)&&(!filterTo.value||t.date<=filterTo.value)&&(!q||[t.category,t.note,d.accounts.find(a=>a.id===t.accountId)?.name,d.cards.find(c=>c.id===t.cardId)?.name].join(' ').toLocaleLowerCase('pt-BR').includes(q)));if(!rows.length){txHost.append(el('p','mu','Nenhum lançamento corresponde aos filtros.'));return}rows.slice(0,100).forEach(t=>{const row=el('div','card g'),head=el('div','row'),label=el('span');label.append(el('b',null,t.category||({income:'Receita',expense:'Despesa',transfer:'Transferência',card_purchase:'Compra no cartão',card_payment:'Pagamento de fatura'}[t.type]||t.type)),el('div','mu',t.date+' · '+({income:'Receita',expense:'Despesa',transfer:'Transferência',card_purchase:'Compra no cartão',card_payment:'Pagamento de fatura'}[t.type]||t.type)));const sign=t.type==='income'?'+ ':['expense','card_purchase'].includes(t.type)?'− ':'';head.append(label,el('b',t.type==='income'?'in':['expense','card_purchase'].includes(t.type)?'out':'',sign+cash(t.amountCents)));row.append(head);const meta=el('div','mu');const acc=t.accountId?d.accounts.find(a=>a.id===t.accountId)?.name:t.fromAccountId?((d.accounts.find(a=>a.id===t.fromAccountId)?.name||'')+' → '+(d.accounts.find(a=>a.id===t.toAccountId)?.name||'')):d.cards.find(c=>c.id===t.cardId)?.name||'';meta.textContent=[acc,t.note].filter(Boolean).join(' · ');row.append(meta);const actions=el('div','row');if(['income','expense'].includes(t.type)){const edit=finButton('Editar',async()=>{const editor=el('div','fin-grid'),amount=finInput('number','Valor',String((t.amountCents/100).toFixed(2))),cat=finInput('text','Categoria',t.category),dt=finInput('date','',t.date),note=finInput('text','Observação',t.note||''),saveEdit=finButton('Salvar edição',async()=>{await NexoFinance.updateTransaction({id:t.id,amountCents:cashInput(amount.value),category:cat.value,date:dt.value,note:note.value});render()},true),cancel=finButton('Cancelar',()=>editor.remove());editor.append(field('Valor (R$)',amount),field('Categoria',cat),field('Data',dt),field('Observação',note),saveEdit,cancel);row.append(editor)});actions.append(edit)}actions.append(finButton('Excluir',async()=>{if(!confirm('Excluir este lançamento e reverter seus efeitos no saldo?'))return;await NexoFinance.deleteTransaction(t.id);render()}));row.append(actions);txHost.append(row)});if(rows.length>100)txHost.append(el('p','mu','Mostrando os 100 registros mais recentes que correspondem aos filtros.'))};
 [search,kind,filterFrom,filterTo].forEach(input=>{input.addEventListener('input',paintTransactions);input.addEventListener('change',paintTransactions)});paintTransactions();
 root.append(el('p','data-note','Todos os valores são armazenados em centavos inteiros. Transferências não entram como receita ou despesa. Compras no cartão contam como despesa; o pagamento da fatura não cria uma segunda despesa. A edição direta está disponível para receitas e despesas simples. Para cartões e transferências, a reversão protegida evita alterar o histórico de forma inconsistente.'));
}

/* ---------- Backup, restauração e registro de alterações ---------- */
function dataPanel(){
 const c=el('div','card g');c.append(el('h3',null,'Dados e segurança'));
 const status=el('div','data-status'+(storageMode==='indexeddb'?'':' warning'));
 const statusText=storageMode==='indexeddb'?'Armazenamento IndexedDB ativo neste aparelho':storageMode==='blocked'?'Armazenamento indisponível — edição bloqueada':'Armazenamento local de compatibilidade';
 status.append(el('i'),el('span',null,statusText));
 c.append(status);
 if(storageError)c.append(el('p','data-note',storageError));
 c.append(el('p','data-note','Os dados ficam neste navegador e não são sincronizados automaticamente. Use o backup para transferir entre aparelhos. O arquivo de backup contém seus registros e não é criptografado. Não armazene senhas bancárias, códigos de acesso nem números completos de cartão.'));
 const actions=el('div','data-actions');
 const exportBtn=el('button','btn p','Exportar backup');exportBtn.type='button';exportBtn.disabled=storageMode==='blocked';
 exportBtn.onclick=async()=>{exportBtn.disabled=true;try{const backup=storageMode==='indexeddb'?await NexoStorage.createBackup():{format:'nexo-backup',formatVersion:1,createdAt:new Date().toISOString(),appVersion:S.v||5,data:S,audit:[]};const blob=new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='nexo-backup-'+hoje()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){alert('Não foi possível criar o backup: '+e.message)}finally{exportBtn.disabled=false}};
 const restoreBtn=el('button','btn','Restaurar backup');restoreBtn.type='button';
 const file=el('input');file.type='file';file.accept='application/json,.json';file.hidden=true;
 restoreBtn.onclick=()=>file.click();
 file.onchange=async()=>{const f=file.files&&file.files[0];if(!f)return;try{if(f.size>25*1024*1024)throw Error('O arquivo excede o limite de 25 MB.');const payload=NexoStorage.parseBackup(await f.text());const migrated=NexoMigrations.migrate(payload.data);const count=migrated.txs.length+(payload.finance?.transactions?.length||0);let warning='Restaurar este backup? Os dados atuais serão substituídos. O arquivo contém '+count+' lançamentos financeiros.';if(payload.formatVersion===1&&!payload.finance){if(storageMode==='indexeddb'){const existing=await NexoFinance.snapshot();const existingCount=Object.values(existing).reduce((total,rows)=>total+(Array.isArray(rows)?rows.length:0),0);if(existingCount)warning+='\n\nATENÇÃO: este é um backup antigo, sem dados do módulo financeiro. Ao restaurá-lo, os '+existingCount+' registros financeiros estruturados atuais (contas, lançamentos, cartões, parcelas, metas, orçamentos e recorrências) serão apagados.';}else warning+='\n\nATENÇÃO: este backup antigo não contém dados do módulo financeiro. O armazenamento financeiro estruturado não está acessível neste modo e não foi possível verificar se há registros nele.';}if(!confirm(warning))return;if(storageMode==='indexeddb'){await NexoStorage.restoreBackup({...payload,data:migrated});}else{if(payload.finance&&Object.values(payload.finance).some(rows=>Array.isArray(rows)&&rows.length))throw Error('Este backup contém dados do módulo financeiro, mas o IndexedDB não está disponível neste navegador. Abra o Nexo em um navegador compatível para não perder esses dados.');localStorage.setItem('nexo_offline',JSON.stringify(migrated));storageMode='localstorage';}S=migrated;storageBlocked=false;restorePending();cur=pend&&pend.src?pend.src:null;storageError='';render();alert('Backup restaurado.');}catch(e){alert('Não foi possível restaurar o backup: '+e.message)}finally{file.value=''}};
 actions.append(exportBtn,restoreBtn,file);c.append(actions);
 const auditTitle=el('h3',null,'Alterações recentes');c.append(auditTitle);
 const audit=el('div','audit-list');audit.append(el('p','data-note','Carregando histórico…'));c.append(audit);
 NexoStorage.listAudit(8).then(rows=>{if(!audit.isConnected)return;audit.replaceChildren();if(!rows.length){audit.append(el('p','data-note','Ainda não há alterações registradas.'));return;}rows.forEach(x=>{const item=el('div','audit-item');item.append(el('div',null,x.reason||'Dados atualizados'));const time=el('time');time.textContent=new Date(x.at).toLocaleString('pt-BR');item.append(time);audit.append(item)})}).catch(()=>{audit.replaceChildren(el('p','data-note','Histórico indisponível neste navegador.'))});
 return c;
}

/* ---------- Interface ---------- */
function render(){$('#q').disabled=!appReady||storageBlocked;$('#f button').disabled=!appReady||storageBlocked;$('#bal').firstChild.textContent=R(bal());$('#bal').lastChild.textContent=S.pots.length?'livre '+R(livre())+' · separado '+R(sep()):'saldo atual';
 const v=$('#v');v.replaceChildren();document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-selected',b.dataset.v===view));$('#f').style.display=view==='chat'?'':'none';
 if(storageBlocked){
  const warning=el('div','card g');warning.append(el('b',null,'Edição temporariamente bloqueada'),el('p','data-note',storageError));
  const recoveryActions=el('div','data-actions');
  const rawBtn=el('button','btn','Exportar cópia bruta de recuperação');rawBtn.type='button';
  rawBtn.onclick=async()=>{try{
   let legacy=null,legacyError='';try{legacy=localStorage.getItem('nexo_offline')}catch(err){legacyError=err.message||'localStorage indisponível'}
   let indexed=null,indexedError='';try{indexed=await NexoStorage.exportRawDatabase()}catch(err){indexedError=err.message||'IndexedDB indisponível'}
   if(legacy===null&&!indexed)throw new Error([legacyError,indexedError].filter(Boolean).join(' · ')||'Não há cópia local disponível para exportar.');
   const bundle={format:'nexo-recovery-bundle',formatVersion:1,exportedAt:new Date().toISOString(),localStorage:legacy===null?null:{key:'nexo_offline',rawValue:legacy},indexedDB:indexed,notes:'Cópia bruta de recuperação. Não importar pelo restaurador normal de backups.'};
   const blob=new Blob([JSON.stringify(bundle,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='nexo-recuperacao-bruta-'+hoje()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   if(indexedError)alert('A cópia do IndexedDB não pôde ser incluída: '+indexedError+'\nFoi exportada apenas a cópia local de compatibilidade.');
  }catch(err){alert('Não foi possível exportar a cópia de recuperação: '+err.message)}};
  const retryBtn=el('button','btn p','Tentar abrir novamente');retryBtn.type='button';retryBtn.onclick=()=>window.location.reload();
  recoveryActions.append(rawBtn,retryBtn);warning.append(recoveryActions,el('p','data-note','A cópia reúne, quando acessíveis, as tabelas do IndexedDB e a chave local de compatibilidade. É um arquivo bruto para recuperação técnica, não um backup restaurável pelo botão normal. Guarde-o sem alterar o armazenamento.'));v.append(warning)
 }
 if(view==='chat'){if(!S.chat.length)v.append(el('div','m g','Oi! Converse, registre um gasto ("15 na alimentação"), peça um gráfico ou separe saldo ("separa 500 para reserva"). Para apagar uma mensagem sua, mantenha o dedo sobre ela.'));
  S.chat.forEach(m=>{const e=m.chart?chart(m.chart):el('div','m '+(m.role==='user'?'u':'g'),m.content);if(m.role==='user')hold(e,m);v.append(e)});
  if(pend){const c=el('div','card g');c.append(el('h3',null,'Confirmar alteração?'));pend.forEach(o=>c.append(el('div','row',desc(o))));
   const r=el('div');r.style.cssText='display:flex;gap:8px;margin-top:10px';const y=el('button','btn p','Confirmar'),n=el('button','btn','Cancelar');y.onclick=()=>apply(true);n.onclick=()=>apply(false);r.append(y,n);c.append(r);v.append(c)}
  requestAnimationFrame(()=>v.scrollTop=v.scrollHeight)}
 else if(view==='sal'){const T=bal(),L=livre(),top=el('div','card g');top.append(el('span','mu','Patrimônio total'),el('div','big',R(T)));
  const items=S.pots.map((p,i)=>[p.nome,p.v,PAL[i%8]]).concat([['Livre',L,'var(--mu)']]),den=items.reduce((s,x)=>s+Math.max(0,x[1]),0)||1,bar=el('div','bar'),lg=el('div','lg');
  items.forEach(([nm,x,c])=>{if(x>0){const s=el('i');s.style.cssText=`flex:${x};background:${c}`;bar.append(s)}const s=el('span');s.append(el('i'),nm+' '+Math.round(Math.max(0,x)/den*100)+'%');s.firstChild.style.background=c;lg.append(s)});
  const kp=el('div','kp');kp.style.marginTop='10px';[['Livre para usar',R(L)],['Guardado',R(sep())]].forEach(([a,b])=>{const d=el('div');d.append(el('span',null,a),el('b',null,b));kp.append(d)});top.append(bar,lg,kp);v.append(top);
  if(!S.pots.length)v.append(el('p','mu','Nada separado ainda. Diga algo como "separa 500 para a reserva" ou "tenho 2.000 investidos no Tesouro".'));
  S.pots.forEach((p,i)=>{const c=el('div','card g'),h=el('div','row'),l=el('span');h.style.borderBottom='0';l.append(el('b',null,p.nome),el('div','mu',[p.tipo,p.local,p.alvo?'meta '+R(p.alvo)+' ('+Math.min(100,Math.round(p.v/p.alvo*100))+'%)':''].filter(Boolean).join(' · ')||'Saldo guardado'));h.append(l,el('span','big',R(p.v)));c.append(h,el('div','mu',Math.round(Math.max(0,p.v)/den*100)+'% do patrimônio'));
   (p.mov||[]).slice(-3).reverse().forEach(mo=>{const r=el('div','row');r.append(el('span','mu',mo.d.slice(8)+'/'+mo.d.slice(5,7)+' · '+(mo.nota||'Movimento')),el('span',mo.v<0?'out':'in',(mo.v<0?'− ':'+ ')+R(Math.abs(mo.v))));c.append(r)});v.append(c)})}
 else if(view==='fin'){renderFinance(v).catch(e=>v.append(el('div','card g','Erro ao abrir finanças: '+e.message)))}
 else if(view==='reg'){const c=el('div','card g');if(!S.txs.length)c.append(el('p','mu','Nenhum registro ainda.'));
  [...S.txs].reverse().forEach(t=>{const r=el('div','row'),l=el('span');l.append(el('div',null,t.cat+(t.note?' · '+t.note:'')),el('div','mu',t.date+' · #'+t.id));r.append(l,el('span',t.t,(t.t==='in'?'+ ':'− ')+R(t.v)));c.append(r)});v.append(c)}
 else{Object.keys(TIPOS).forEach(k=>{const l=S.mem.filter(mm=>mm.tipo===k);if(!l.length)return;v.append(el('h2',null,TIPOS[k]));const c=el('div','card g');l.forEach(mm=>c.append(memRow(mm)));v.append(c)});
  if((S.kb||[]).length){v.append(el('h2',null,'Respostas que você me ensinou'));const c=el('div','card g');S.kb.forEach((x,i)=>{const r=el('div','row'),l=el('span');l.append(el('div',null,x.q),el('div','mu',x.a));const b=el('button','btn','Remover');b.onclick=()=>{S.kb.splice(i,1);save('Resposta ensinada removida');render()};r.append(l,b);c.append(r)});v.append(c)}
  v.append(dataPanel());
  const b=el('button','btn','Limpar conversa');b.style.marginTop='16px';b.onclick=()=>{if(!confirm('Limpar toda a conversa? Uma proposta pendente também será cancelada.'))return;if(window.NexoInterpreter)NexoInterpreter.cancel();S.chat=[];pend=null;cur=null;S.ctx=null;delete S.pending;save('Conversa limpa e proposta cancelada');render()};v.append(b)}}
$('#q').disabled=true;$('#f button').disabled=true;
$('#f').onsubmit=async e=>{e.preventDefault();if(!appReady||storageBlocked)return;const q=$('#q').value.trim();if(!q)return;$('#q').value='';cur={role:'user',content:q,undo:[]};S.chat.push(cur);
 try{
  if(NexoInterpreter.hasPending()){
   const ir=await NexoInterpreter.handle(q,cur);if(ir.text)S.chat.push({role:'assistant',content:ir.text});
  }else if(!podeEnviarComPendencia(q)){
   S.chat.push({role:'assistant',content:'Há uma proposta aguardando confirmação. Confirme ou cancele a alteração antes de enviar outra mensagem. Nada foi alterado.'});
  }else{
   const ir=await NexoInterpreter.handle(q,cur);
   if(ir.handled!==false){if(ir.text)S.chat.push({role:'assistant',content:ir.text});}
   else{const r=motor(q);if(!r.done)S.chat.push({role:'assistant',content:r.t});}
  }
 }catch(err){S.chat.push({role:'assistant',content:'Não consegui processar essa mensagem: '+err.message+'. Nenhuma alteração foi confirmada.'});}
 if(S.chat.length>500)S.chat.splice(0,S.chat.length-500);save('Conversa atualizada');render()};
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{view=b.dataset.v;render()});
if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('service-worker.js').then(reg=>reg.update().catch(()=>{})).catch(()=>{}));
load().catch(e=>{console.error(e);storageMode='blocked';storageBlocked=true;storageError='Não foi possível inicializar os dados. A edição foi bloqueada para evitar sobrescrever informações.';appReady=true;render()});
