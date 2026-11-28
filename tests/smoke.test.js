const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const appSource = fs.readFileSync(path.join(root, 'js/app.js'), 'utf8');
const storageSource = fs.readFileSync(path.join(root, 'js/storage/database.js'), 'utf8');
const migrationsSource = fs.readFileSync(path.join(root, 'js/storage/migrations.js'), 'utf8');

function extractFunction(source, name, signature) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matcher = new RegExp(`function ${escaped}\\(${signature}\\)\\{[\\s\\S]*?\\n\\}`);
  const match = source.match(matcher);
  assert.ok(match, `A função ${name} precisa existir no código`);
  return match[0];
}

const calc = vm.runInNewContext(`${extractFunction(appSource, 'calc', 'expr')}\ncalc`);
const parseValor = vm.runInNewContext(`${extractFunction(appSource, 'parseValor', 's')}\nparseValor`);
const dividir = vm.runInNewContext(`${extractFunction(appSource, 'parseValor', 's')}\n${extractFunction(appSource, 'capNome', 's')}\n${extractFunction(appSource, 'dividir', 'valor,partesTxt')}\ndividir`);

test('calculadora aceita operações matemáticas previstas', () => {
  assert.equal(calc('120*3'), 360);
  assert.equal(calc('(250+80)/2'), 165);
  assert.equal(calc('15% de 200'), 30);
  assert.equal(calc('99999999999999999999% de 99999999999999999999'), null);
  assert.equal(calc('2^3^2'), 512);
  assert.equal(calc('-2^2'), -4);
});

test('calculadora rejeita entrada inválida e divisão por zero', () => {
  assert.equal(calc('2/0'), null);
  assert.equal(calc('alert(1)'), null);
  assert.equal(calc('2+'), null);
});

test('parser financeiro interpreta milhar e centavos no padrão brasileiro', () => {
  assert.equal(parseValor('1.000'), 1000);
  assert.equal(parseValor('1.234,56'), 1234.56);
  assert.equal(parseValor('1.234.567,89'), 1234567.89);
  assert.equal(parseValor('2,5 mil'), 2500);
  assert.equal(parseValor('R$ 45,90'), 45.9);
  assert.equal(parseValor('12.3456'), null);
});

test('divisão rejeita alocações acima do total e distribui o restante', () => {
  const invalid = dividir(100, '80 para reserva, 80 para contas');
  assert.match(invalid.erro, /ultrapassam o total/);
  const valid = dividir(1000, '50% reserva, 30% para contas e resto lazer');
  assert.equal(valid.partes.reduce((sum, item) => sum + item[1], 0), 1000);
  assert.equal(valid.sobra, 0);
  const partial = dividir(1000, '50% reserva, 30% contas');
  assert.equal(partial.sobra, 200);
  const decimal = dividir(100, '12,50 para transporte');
  assert.equal(decimal.partes[0][1], 12.5);
  assert.match(dividir(100, '999999999999999999 para reserva').erro, /não é válida/);
});

test('migração v4 -> v5 preserva registros e completa dados antigos', () => {
  const context = { window: {} };
  vm.runInNewContext(migrationsSource, context);
  const migrate = context.window.NexoMigrations.migrate;
  const result = migrate({
    v: 4,
    txs: [{ id: 7, t: 'out', v: 12, cat: 'Alimentação', date: '2026-11-01' }],
    mem: [], chat: [], pots: [], kb: [],
    abbr: { M: 'mercado' }
  });
  assert.equal(result.v, 5);
  assert.equal(result.txs.length, 1);
  assert.ok(result.mem.some(item => item.txt === 'M = mercado'));
  assert.ok(result.mem.every(item => Number.isInteger(item.id) && item.id > 0));
});

test('migração não quebra com itens nulos e IDs repetidos', () => {
  const context = { window: {} };
  vm.runInNewContext(migrationsSource, context);
  const result = context.window.NexoMigrations.migrate({
    v: 5,
    txs: [null, { id: 1, t: 'out', v: '12', cat: 'Mercado', date: '2026-11-01' }],
    mem: [null, 'lembrete', { id: 2, tipo: 'fato', txt: 'teste' }, { id: 2, tipo: 'pref', txt: 'outro' }],
    chat: [null, { role: 'user', content: 'oi' }],
    pots: [null, { nome: 'Reserva', v: '20' }],
    kb: [null, { q: 'pergunta', a: 'resposta' }]
  });
  assert.equal(result.txs.length, 1);
  assert.equal(result.chat.length, 1);
  assert.equal(result.pots[0].v, 20);
  assert.equal(result.kb.length, 1);
  assert.equal(new Set(result.mem.map(item => item.id)).size, result.mem.length);
});

test('backup aceita apenas o formato esperado e rejeita lançamentos inválidos', () => {
  const context = { window: {}, indexedDB: null };
  vm.runInNewContext(storageSource, context);
  const backup = {
    format: 'nexo-backup', formatVersion: 1,
    data: { v: 5, txs: [], mem: [], chat: [], pots: [], kb: [] }, audit: []
  };
  assert.equal(context.window.NexoStorage.parseBackup(JSON.stringify(backup)).format, 'nexo-backup');
  assert.throws(() => context.window.NexoStorage.parseBackup('{}'), /compatível/);
  const invalid = structuredClone(backup);
  invalid.data.txs.push({ id: 1, t: 'transfer', v: -20, cat: 'Teste', date: 'ontem' });
  assert.throws(() => context.window.NexoStorage.parseBackup(JSON.stringify(invalid)), /Registro financeiro inválido/);
});

test('aplicação não usa eval nem new Function', () => {
  assert.doesNotMatch(appSource, /new\s+Function\s*\(/);
  assert.doesNotMatch(appSource, /\beval\s*\(/);
});

test('consulta distingue semana passada de últimos sete dias', () => {
  const FixedDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : ['2026-11-28T12:00:00Z'])); }
  };
  const perDe = vm.runInNewContext(`${extractFunction(appSource, 'perDe', 'n')}\nperDe`, { Date: FixedDate });
  assert.deepEqual(Array.from(perDe('semana passada')), ['na semana passada', '2026-11-16', '2026-11-22']);
  assert.deepEqual(Array.from(perDe('ultimos 7 dias')), ['nos últimos 7 dias', '2026-11-22', '2026-11-28']);
  assert.deepEqual(Array.from(perDe('mes passado')), ['no mês passado', '2026-10-01', '2026-10-31']);
  assert.deepEqual(Array.from(perDe('ano passado')), ['no ano passado', '2025-01-01', '2025-12-31']);
});

test('validação bloqueia transferências inválidas e impede saldo negativo', () => {
  const source = extractFunction(appSource, 'capNome', 's') + '\n' + extractFunction(appSource, 'nomeCaixa', 's') + '\n' + extractFunction(appSource, 'validarOperacoes', 'ops');
  const validar = vm.runInNewContext(`${source}\nvalidarOperacoes`, {
    S: { txs: [], pots: [{ nome: 'Reserva', v: 150 }, { nome: 'Viagem', v: 20 }] },
    R: value => `R$ ${Number(value).toFixed(2)}`
  });
  assert.match(validar([{ op: 'transferir', de: 'Reserva', para: 'Viagem', v: 200 }]), /saldo negativo/);
  assert.match(validar([{ op: 'transferir', de: 'Reserva', para: 'Reserva', v: 20 }]), /duas caixas diferentes/);
  assert.match(validar([{ op: 'transferir', de: 'Fantasma', para: 'Viagem', v: 20 }]), /não existe/);
  assert.equal(validar([{ op: 'transferir', de: 'Reserva', para: 'Viagem', v: 100 }]), null);
  assert.match(validar([{ op: 'separar', caixa: 'Reserva', v: -200 }]), /Saldo insuficiente/);
});

test('gráfico de pizza prevê tratamento para uma fatia e lista vazia', () => {
  assert.match(appSource, /if\(g\.length===1\)\{const \[k,v\]=g\[0\];tap\(mk\('circle'/);
  assert.match(appSource, /if\(!g\.length&&!cx\)/);
});


test('normalização de nome de caixa entende preposições e artigos', () => {
  const source = extractFunction(appSource, 'capNome', 's') + '\n' + extractFunction(appSource, 'nomeCaixa', 's');
  const nomeCaixa = vm.runInNewContext(`${source}\nnomeCaixa`);
  assert.equal(nomeCaixa('da reserva'), 'Reserva');
  assert.equal(nomeCaixa('de a reserva'), 'Reserva');
  assert.equal(nomeCaixa('o fundo viagem'), 'Fundo viagem');
});


test('mensagem nova não descarta proposta pendente e permite cancelamento explícito', () => {
  const source = extractFunction(appSource, 'podeEnviarComPendencia', 'texto');
  const norm = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const blocked = vm.runInNewContext(`${source}\npodeEnviarComPendencia`, { pend: [{ op: 'add' }], norm });
  assert.equal(blocked('quanto gastei hoje?'), false);
  assert.equal(blocked('cancela'), true);
  const clear = vm.runInNewContext(`${source}\npodeEnviarComPendencia`, { pend: null, norm });
  assert.equal(clear('quanto gastei hoje?'), true);
  assert.match(appSource, /if\(!podeEnviarComPendencia\(q\)\)/);
  assert.doesNotMatch(appSource, /\$\('#q'\)\.value='';pend=null;cur=/);
});


test('parser rejeita valores que excedem a precisão segura de centavos', () => {
  const parse = vm.runInNewContext(`${extractFunction(appSource, 'parseValor', 's')}\nparseValor`);
  assert.equal(parse('999999999999999999999999'), null);
  assert.equal(parse('1.234,56'), 1234.56);
});

test('backup rejeita datas impossíveis e valores sem precisão segura', () => {
  const context = { window: {}, indexedDB: null };
  vm.runInNewContext(storageSource, context);
  const base = {format:'nexo-backup',formatVersion:1,data:{v:5,txs:[{id:1,t:'out',v:10,cat:'Teste',date:'2026-02-30'}],mem:[],chat:[],pots:[],kb:[]},audit:[]};
  assert.throws(() => context.window.NexoStorage.parseBackup(JSON.stringify(base)), /Registro financeiro inválido/);
  base.data.txs[0].date='2026-02-28';
  base.data.txs[0].v=1e20;
  assert.throws(() => context.window.NexoStorage.parseBackup(JSON.stringify(base)), /Registro financeiro inválido/);
});

test('cópia local mais recente prevalece sobre um IndexedDB desatualizado', () => {
  const fn = extractFunction(appSource, 'preferLegacyState', 'stored,legacy');
  const prefer = vm.runInNewContext(`${fn}\npreferLegacyState`);
  assert.equal(prefer({ts:100},{ts:101}), true);
  assert.equal(prefer({ts:102},{ts:101}), false);
  assert.equal(prefer({ts:100},null), false);
});

test('gráficos podem selecionar a semana anterior como período próprio', () => {
  const FixedDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : ['2026-11-28T12:00:00Z'])); }
  };
  const perF = vm.runInNewContext(`${extractFunction(appSource, 'perF', 'sp')}\nperF`, { Date: FixedDate });
  assert.deepEqual(JSON.parse(JSON.stringify(perF({periodo:'semanaPassada'}))), {de:'2026-11-16',ate:'2026-11-22'});
});


test('validação protege o saldo das caixas ao criar, editar, excluir e restaurar lançamentos', () => {
  const source = extractFunction(appSource, 'capNome', 's') + '\n' + extractFunction(appSource, 'nomeCaixa', 's') + '\n' + extractFunction(appSource, 'validarOperacoes', 'ops');
  const state = { txs:[{id:1,t:'in',v:100,cat:'Transferência',caixa:'Reserva'}], pots:[{nome:'Reserva',v:20}] };
  const validar = vm.runInNewContext(`${source}\nvalidarOperacoes`, { S: state, R: value => `R$ ${Number(value).toFixed(2)}` });
  assert.match(validar([{op:'add',t:'out',v:30,caixa:'Reserva'}]), /Saldo insuficiente/);
  assert.match(validar([{op:'delete',id:1}]), /Não é possível excluir/);
  assert.match(validar([{op:'edit',id:1,v:10}]), /Não é possível editar/);
  assert.match(validar([{op:'edit',id:1,v:0}]), /valor positivo/);
  assert.match(validar([{op:'restore',tx:{id:1,t:'in',v:10,caixa:'Reserva'}}]), /identificador já foi utilizado/);
  assert.equal(validar([{op:'add',t:'in',v:20,caixa:'Reserva'}]), null);
});


test('gráficos reconhecem mês e ano anteriores como períodos separados', () => {
  const FixedDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : ['2026-11-28T12:00:00Z'])); }
  };
  const perF = vm.runInNewContext(`${extractFunction(appSource, 'perF', 'sp')}\nperF`, { Date: FixedDate });
  assert.deepEqual(JSON.parse(JSON.stringify(perF({periodo:'mesPassado'}))), {de:'2026-10-01',ate:'2026-10-31'});
  assert.deepEqual(JSON.parse(JSON.stringify(perF({periodo:'anoPassado'}))), {de:'2025-01-01',ate:'2025-12-31'});
});

test('calculadora não retorna infinito no atalho de porcentagem', () => {
  const calc = vm.runInNewContext(`${extractFunction(appSource, 'calc', 'expr')}\ncalc`);
  assert.equal(calc('99999999999999999999% de 99999999999999999999'), null);
  assert.equal(calc('15% de 200'), 30);
});


test('pergunta “quanto é” remove o prefixo sem perder a expressão', () => {
  const extract = vm.runInNewContext(`${extractFunction(appSource, 'extrairExpressao', 'q')}\nextrairExpressao`);
  assert.equal(extract('Quanto é 15% de 200?'), '15% de 200');
  assert.equal(calc(extract('Quanto é 15% de 200?')), 30);
  assert.equal(extract('calcula (250+80)/2'), '(250+80)/2');
});

test('migração trata versão nula como estrutura legada padrão', () => {
  const context = { window: {} };
  vm.runInNewContext(migrationsSource, context);
  const result = context.window.NexoMigrations.migrate({v:null,txs:[],mem:[],chat:[],pots:[],kb:[],abbr:{M:'mercado'}});
  assert.equal(result.v, 5);
  assert.ok(result.mem.some(item => item.txt === 'M = mercado'));
});

test('validação rejeita centavos fracionários, ajustes nulos e exclusão de caixa inexistente', () => {
  const source = extractFunction(appSource, 'capNome', 's') + '\n' + extractFunction(appSource, 'nomeCaixa', 's') + '\n' + extractFunction(appSource, 'validarOperacoes', 'ops');
  const validar = vm.runInNewContext(`${source}\nvalidarOperacoes`, {
    S: {txs:[],pots:[{nome:'Reserva',v:100}]},
    R: value => `R$ ${Number(value).toFixed(2)}`
  });
  assert.match(validar([{op:'ajustar',caixa:'Reserva',v:null}]), /valor válido/);
  assert.match(validar([{op:'ajustar',caixa:'Reserva',v:1.234}]), /valor válido/);
  assert.match(validar([{op:'meta',caixa:'Reserva',alvo:null}]), /meta precisa/);
  assert.match(validar([{op:'apagar_caixa',caixa:'Fantasma'}]), /não existe/);
  assert.equal(validar([{op:'apagar_caixa',caixa:'da reserva'}]), null);
});

test('backup rejeita valores com fração menor que um centavo', () => {
  const context = {window:{},indexedDB:null};
  vm.runInNewContext(storageSource, context);
  const backup = {format:'nexo-backup',formatVersion:1,data:{v:5,txs:[{id:1,t:'out',v:1.234,cat:'Teste',date:'2026-11-28'}],mem:[],chat:[],pots:[],kb:[]},audit:[]};
  assert.throws(() => context.window.NexoStorage.parseBackup(JSON.stringify(backup)), /Registro financeiro inválido/);
});


test('excluir uma caixa desassocia lançamentos e desfazer restaura os vínculos', () => {
  const block = appSource.match(/function exec\(o\)\{[\s\S]*?\n(?=function validarOperacoes)/);
  assert.ok(block, 'A função exec precisa estar disponível');
  const state = {pots:[{nome:'Reserva',v:40,mov:[{d:'2026-11-28',v:40,nota:'Teste'}]}],txs:[{id:1,t:'out',v:10,cat:'Teste',caixa:'Reserva'}]};
  const helpers = `function nomeCaixa(s){return String(s||'').trim().replace(/^(?:de|da|do|das|dos)\\s+/i,'').replace(/^(?:o|a|os|as|um|uma)\\s+/i,'').replace(/^./,c=>c.toUpperCase())} function hoje(){return '2026-11-28'} function nid(a){return a.length+1}`;
  const exec = vm.runInNewContext(`${helpers}\n${block[0]}\nexec`, {S:state, JSON});
  const inverse = exec({op:'apagar_caixa',caixa:'da reserva'});
  assert.equal(state.pots.length, 0);
  assert.equal('caixa' in state.txs[0], false);
  exec(inverse);
  assert.equal(state.pots[0].nome, 'Reserva');
  assert.equal(state.txs[0].caixa, 'Reserva');
});

test('desfazer a criação de uma meta remove somente uma caixa ainda vazia', () => {
  const block = appSource.match(/function exec\(o\)\{[\s\S]*?\n(?=function validarOperacoes)/);
  assert.ok(block);
  const state = {pots:[],txs:[]};
  const helpers = `function nomeCaixa(s){return String(s||'').trim().replace(/^./,c=>c.toUpperCase())} function hoje(){return '2026-11-28'} function nid(a){return a.length+1}`;
  const exec = vm.runInNewContext(`${helpers}\n${block[0]}\nexec`, {S:state, JSON});
  const inverse = exec({op:'meta',caixa:'Notebook',alvo:1500,ate:'2027-05-28',meses:6});
  assert.equal(state.pots.length, 1);
  exec(inverse);
  assert.equal(state.pots.length, 0);
});

test('migração mantém proposta pendente apenas quando a origem é uma mensagem válida', () => {
  const context = {window:{}};
  vm.runInNewContext(migrationsSource, context);
  const base = {v:5,txs:[],mem:[],chat:[{role:'user',content:'separa 20 para reserva'}],pots:[],kb:[],pending:{ops:[{op:'separar',caixa:'Reserva',v:20}],srcIndex:0}};
  assert.equal(context.window.NexoMigrations.migrate(base).pending.ops.length, 1);
  base.pending.srcIndex=9;
  assert.equal(context.window.NexoMigrations.migrate(base).pending, undefined);
});


test('apagar mensagem anterior atualiza o índice da proposta pendente', () => {
  const source = appSource.match(/function delMsg\(m\)\{[\s\S]*?\nfunction sheet/);
  assert.ok(source);
  assert.match(source[0], /S\.pending\.srcIndex-=removed/);
  assert.match(source[0], /S\.pending\.srcIndex>=i&&S\.pending\.srcIndex<j/);
});

test('restaurar backup recupera proposta pendente válida', () => {
  assert.match(appSource, /S=migrated;storageBlocked=false;restorePending\(\);cur=pend&&pend\.src\?pend\.src:null/);
  assert.match(appSource, /function restorePending\(\)/);
});


test('consultas reconhecem últimos 30 dias', () => {
  const FixedDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : ['2026-11-28T12:00:00Z'])); }
  };
  const perDe = vm.runInNewContext(`${extractFunction(appSource, 'perDe', 'n')}\nperDe`, {Date:FixedDate});
  assert.deepEqual(Array.from(perDe('ultimos 30 dias')), ['nos últimos 30 dias','2026-10-30','2026-11-28']);
});

test('prazo de meta soma meses sem avançar além do último dia do mês', () => {
  const fn = extractFunction(appSource, 'somarMesesClamped', 'date,months');
  const FixedDate = class extends Date {
    constructor(...args) { super(...(args.length ? args : ['2026-08-31T12:00:00Z'])); }
  };
  const add = vm.runInNewContext(`${fn}\nsomarMesesClamped`, {Date:FixedDate});
  assert.equal(add(new FixedDate(),6).toISOString().slice(0,10), '2027-02-28');
});

test('service worker mantém página em cache quando a resposta de rede falha', () => {
  const sw = fs.readFileSync(path.join(root,'service-worker.js'),'utf8');
  assert.match(sw,/const CACHE_NAME = 'nexo-shell-v10'/);
  assert.match(sw,/new Request\(path, \{ cache: 'reload' \}\)/);
  assert.match(sw,/if \(fresh\.ok\)[\s\S]*?return \(await caches\.match\(request\)\) \|\| \(await caches\.match\('\.\/index\.html'\)\) \|\| fresh/);
});


test('migração recupera IDs enormes ou repetidos com identificadores seguros', () => {
  const context={window:{}};
  vm.runInNewContext(migrationsSource,context);
  const state=context.window.NexoMigrations.migrate({v:5,txs:[{id:1e300,t:'out',v:10,cat:'Teste',date:'2026-11-28'},{id:1e300,t:'in',v:20,cat:'Teste',date:'2026-11-28'}],mem:[{id:1e300,txt:'A'},{id:1e300,txt:'B'}],chat:[],pots:[],kb:[]});
  assert.deepEqual(Array.from(state.txs.map(x=>x.id)),[1,2]);
  assert.deepEqual(Array.from(state.mem.map(x=>x.id)),[1,2]);
  assert.ok(state.txs.every(x=>Number.isSafeInteger(x.id)));
});

test('backup mantém compatibilidade com saldo negativo legado em caixa', () => {
  const context={window:{},indexedDB:null};
  vm.runInNewContext(storageSource,context);
  const backup={format:'nexo-backup',formatVersion:1,data:{v:5,txs:[],mem:[],chat:[],pots:[{nome:'Reserva',v:-5}],kb:[]},audit:[]};
  assert.equal(context.window.NexoStorage.parseBackup(JSON.stringify(backup)).data.pots[0].v,-5);
});


test('migração preserva desfazer seguro e descarta operações de reversão malformadas', () => {
  const context={window:{}};
  vm.runInNewContext(migrationsSource,context);
  const state=context.window.NexoMigrations.migrate({v:5,txs:[],mem:[],pots:[],kb:[],chat:[{role:'user',content:'gastei 10',undo:[{op:'delete',id:1},{op:'restore',tx:{id:2,t:'out',v:12,cat:'Mercado',date:'2026-11-28'}},{op:'edit',id:2,date:'data-inválida'},{op:'executar',code:'malicioso'}],chart:'malformado'}]});
  assert.equal(state.chat[0].undo.length,2);
  assert.deepEqual(Array.from(state.chat[0].undo.map(x=>x.op)),['delete','restore']);
  assert.equal(state.chat[0].chart,undefined);
});

test('migração mantém operação de exclusão como proposta pendente', () => {
  const context={window:{}};
  vm.runInNewContext(migrationsSource,context);
  const state=context.window.NexoMigrations.migrate({v:5,txs:[],mem:[],pots:[],kb:[],chat:[{role:'user',content:'apaga o último registro'}],pending:{ops:[{op:'delete',id:4}],srcIndex:0}});
  assert.equal(state.pending.ops[0].op,'delete');
});


test('backup permite registro legado sem valor e migração normaliza sinal pelo tipo', () => {
  const context={window:{},indexedDB:null};
  vm.runInNewContext(storageSource,context);
  const backup={format:'nexo-backup',formatVersion:1,data:{v:5,txs:[{id:1,t:'out',v:0,cat:'Legado',date:'2026-11-28'}],mem:[],chat:[],pots:[],kb:[]},audit:[]};
  assert.equal(context.window.NexoStorage.parseBackup(JSON.stringify(backup)).data.txs[0].v,0);
  const migration={window:{}};vm.runInNewContext(migrationsSource,migration);
  const state=migration.window.NexoMigrations.migrate({v:5,txs:[{id:1,t:'out',v:-15,cat:'Legado',date:'2026-11-28'}],mem:[],chat:[],pots:[],kb:[]});
  assert.equal(state.txs[0].v,15);
});

test('excluir ou editar um registro que não existe mais é bloqueado', () => {
  const source=extractFunction(appSource,'capNome','s')+'\n'+extractFunction(appSource,'nomeCaixa','s')+'\n'+extractFunction(appSource,'validarOperacoes','ops');
  const validar=vm.runInNewContext(`${source}\nvalidarOperacoes`,{S:{txs:[],pots:[]},R:value=>String(value)});
  assert.match(validar([{op:'delete',id:999}]),/não existe mais/);
  assert.match(validar([{op:'edit',id:999,v:20}]),/não existe mais/);
});

test('HTML, manifesto e service worker referenciam somente arquivos locais existentes', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  const serviceWorker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
  const htmlRefs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]);
  for (const ref of htmlRefs) {
    if (/^(?:https?:|data:|#|mailto:)/i.test(ref)) continue;
    assert.ok(fs.existsSync(path.join(root, ref)), `Arquivo HTML ausente: ${ref}`);
  }
  for (const icon of manifest.icons || []) {
    assert.ok(fs.existsSync(path.join(root, icon.src)), `Ícone do manifesto ausente: ${icon.src}`);
  }
  const coreMatch = serviceWorker.match(/const CORE = \[([\s\S]*?)\];/);
  assert.ok(coreMatch, 'Lista CORE do service worker precisa existir');
  const coreRefs = [...coreMatch[1].matchAll(/'([^']+)'/g)].map(match => match[1]);
  for (const ref of coreRefs) {
    const local = ref === './' ? 'index.html' : ref.replace(/^\.\//, '');
    assert.ok(fs.existsSync(path.join(root, local)), `Arquivo do cache ausente: ${ref}`);
  }
});

test('catálogo de conhecimento contém pares válidos e perguntas únicas', () => {
  const knowledgeSource = fs.readFileSync(path.join(root, 'js/data/knowledge.js'), 'utf8');
  const context = { window: {} };
  vm.runInNewContext(knowledgeSource, context);
  const entries = context.window.NEXO_KB;
  assert.ok(Array.isArray(entries));
  assert.equal(entries.length, 216);
  const keys = entries.map(([question, answer]) => {
    assert.equal(typeof question, 'string');
    assert.ok(question.trim());
    assert.equal(typeof answer, 'string');
    assert.ok(answer.trim());
    return question.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  });
  assert.equal(new Set(keys).size, keys.length, 'Perguntas duplicadas no catálogo');
});

test('CSS não usa shorthand font inválido com inherit', () => {
  const css = fs.readFileSync(path.join(root, 'css/app.css'), 'utf8');
  assert.doesNotMatch(css, /font\s*:\s*[^;{}]*\binherit\b/i);
});

test('apagar mensagem de origem cancela proposta financeira do interpretador', () => {
  const source = appSource.match(/function delMsg\(m\)\{[\s\S]*?\nfunction sheet/);
  assert.ok(source);
  assert.match(source[0], /NexoInterpreter\.cancelForSource\(m\)/);
  assert.match(source[0], /A proposta financeira foi cancelada porque a mensagem que a originou foi removida/);
});

test('limpar conversa cancela também a proposta do novo interpretador financeiro', () => {
  assert.match(appSource, /if\(window\.NexoInterpreter\)NexoInterpreter\.cancel\(\);S\.chat=\[\]/);
  assert.match(appSource, /NexoInterpreter\.handle\(q,cur\)/);
});

test('entrada de moeda aceita separadores brasileiros sem distorcer milhares',()=>{
  const match=appSource.match(/const parseCashNumber=value=>\{[\s\S]*?\};\nconst cashInput=/);
  assert.ok(match,'parseCashNumber deve existir para validar valores digitados');
  const helper=match[0].replace(/\nconst cashInput=[\s\S]*$/,'');
  const parse=vm.runInNewContext(helper+'\nparseCashNumber');
  assert.equal(parse('1.000,50'),1000.5);
  assert.equal(parse('1000,50'),1000.5);
  assert.equal(parse('1000.50'),1000.5);
  assert.equal(parse('1.000'),1000);
  assert.equal(parse('1.000.000,99'),1000000.99);
  assert.ok(Number.isNaN(parse('1.2.3')));
});

test('ajuste de caixa exige nome e protege somas contra estouro de precisão',()=>{
  const source=extractFunction(appSource,'capNome','s')+'\n'+extractFunction(appSource,'nomeCaixa','s')+'\n'+extractFunction(appSource,'validarOperacoes','ops');
  const validar=vm.runInNewContext(source+'\nvalidarOperacoes',{S:{txs:[],pots:[{nome:'Reserva',v:10}]},R:value=>String(value)});
  assert.match(validar([{op:'ajustar',caixa:'',v:5}]),/Informe o nome da caixa/);
  assert.match(validar([{op:'meta',caixa:'Reserva',alvo:100,meses:-2}]),/inteiro e não negativo/);
  const huge=vm.runInNewContext(source+'\nvalidarOperacoes',{S:{txs:[],pots:[{nome:'Reserva',v:Number.MAX_SAFE_INTEGER/100}]},R:value=>String(value)});
  assert.match(huge([{op:'separar',caixa:'Reserva',v:0.02}]),/precisão segura/);
});
