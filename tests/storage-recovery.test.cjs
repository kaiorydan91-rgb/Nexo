const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js/storage/database.js'), 'utf8');

const definitions = {
  app_state: ['key', false], accounts: ['id', false], transactions: ['id', false],
  ledger_entries: ['id', false], categories: ['id', false], cards: ['id', false],
  installments: ['id', false], goals: ['id', false], budgets: ['id', false],
  debts: ['id', false], assets: ['id', false], liabilities: ['id', false],
  recurring: ['id', false], conversations: ['id', false], memories: ['id', false],
  knowledge: ['id', false], audit_log: ['id', true], settings: ['key', false], metadata: ['key', false]
};

function fakeIndexedDB(initialVersion, initialStores = definitions) {
  let db = null;
  const calls = [];
  function makeDb(version, stores) {
    let versionValue = version;
    const map = new Map(Object.entries(stores).map(([name, [keyPath, autoIncrement]]) => [name, { keyPath, autoIncrement }]));
    const objectStoreNames = {
      contains: name => map.has(name),
      get length() { return map.size; },
      [Symbol.iterator]: () => map.keys()
    };
    return {
      get version() { return versionValue; },
      set version(value) { versionValue = value; },
      objectStoreNames,
      createObjectStore(name, options) {
        if (map.has(name)) throw new Error('ConstraintError');
        map.set(name, { keyPath: options.keyPath, autoIncrement: !!options.autoIncrement });
        return {};
      },
      transaction(name) {
        return { objectStore(storeName) {
          const info = map.get(storeName);
          if (!info) throw new Error('NotFoundError');
          return { keyPath: info.keyPath, autoIncrement: info.autoIncrement };
        }};
      },
      close() {},
      _stores: map
    };
  }
  if (initialVersion != null) db = makeDb(initialVersion, initialStores);

  return {
    calls,
    open(name, requestedVersion) {
      calls.push(requestedVersion == null ? null : requestedVersion);
      const req = {};
      queueMicrotask(() => {
        if (!db) {
          db = makeDb(0, {});
          db.version = 1;
          req.result = db;
          req.transaction = { abort() {} };
          req.onupgradeneeded?.({ oldVersion: 0, newVersion: 1, target: req });
          req.onsuccess?.({ target: req });
          return;
        }
        if (requestedVersion != null && requestedVersion < db.version) {
          req.error = Object.assign(new Error('A requested version is lower than the existing database version.'), { name: 'VersionError' });
          req.onerror?.({ target: req });
          return;
        }
        if (requestedVersion != null && requestedVersion > db.version) {
          const oldVersion = db.version;
          db.version = requestedVersion;
          req.result = db;
          req.transaction = { abort() {} };
          req.onupgradeneeded?.({ oldVersion, newVersion: requestedVersion, target: req });
        } else req.result = db;
        req.onsuccess?.({ target: req });
      });
      return req;
    }
  };
}

function loadStorage(idb) {
  const context = { window: { indexedDB: idb }, indexedDB: idb, console, setTimeout, clearTimeout };
  vm.runInNewContext(source, context);
  return context.window.NexoStorage;
}

test('abre banco criado por versão posterior sem pedir downgrade nem migração destrutiva', async () => {
  const idb = fakeIndexedDB(5);
  const storage = loadStorage(idb);
  await storage.init();
  const info = await storage.diagnostics();
  assert.equal(info.version, 5);
  assert.deepEqual(idb.calls, [null]);
});

test('atualiza banco antigo até o esquema mínimo exigido, criando apenas tabelas ausentes', async () => {
  const oldStores = { app_state: definitions.app_state, accounts: definitions.accounts, audit_log: definitions.audit_log };
  const idb = fakeIndexedDB(1, oldStores);
  const storage = loadStorage(idb);
  await storage.init();
  const info = await storage.diagnostics();
  assert.equal(info.version, 3);
  assert.deepEqual(idb.calls, [null, 3]);
  assert.ok(info.stores.includes('transactions'));
});

test('recusa banco posterior com estrutura incompatível sem alterar sua versão ou tabelas', async () => {
  const incompleteStores = { ...definitions };
  delete incompleteStores.metadata;
  const idb = fakeIndexedDB(7, incompleteStores);
  const storage = loadStorage(idb);
  await assert.rejects(storage.init(), /faltam estruturas necessárias: metadata/);
  assert.deepEqual(idb.calls, [null]);
});


test('exporta em modo somente leitura as tabelas de um IndexedDB existente, mesmo com esquema incompatível',async()=>{
 const rows={accounts:[{id:'a',name:'Principal',balanceCents:1234}],app_state:[{key:'main',value:{v:5}}]};
 const names=Object.keys(rows);let closed=false,openedWithVersion=false;
 const db={version:9,objectStoreNames:{length:names.length,item:i=>names[i]},
  transaction(storeNames,mode){assert.equal(mode,'readonly');const tx={};let pending=0;tx.objectStore=name=>({getAll(){const req={};pending++;queueMicrotask(()=>{req.result=structuredClone(rows[name]);req.onsuccess?.();pending--;if(pending===0)queueMicrotask(()=>tx.oncomplete?.())});return req}});return tx},
  close(){closed=true}};
 const idb={databases:async()=>[{name:'nexo-local'}],open(name,version){assert.equal(name,'nexo-local');assert.equal(arguments.length,1);openedWithVersion=version!==undefined;const req={};queueMicrotask(()=>{req.result=db;req.onsuccess?.()});return req}};
 const storage=loadStorage(idb);const result=await storage.exportRawDatabase();
 assert.equal(result.databaseVersion,9);assert.deepEqual(result.stores.accounts,rows.accounts);assert.deepEqual(result.stores.app_state,rows.app_state);assert.equal(closed,true);assert.equal(openedWithVersion,false);
});

test('não cria um banco vazio ao tentar exportar quando IndexedDB informa que o banco não existe',async()=>{
 let opened=false;const idb={databases:async()=>[],open(){opened=true;throw new Error('não deveria abrir')}};
 const storage=loadStorage(idb);await assert.rejects(storage.exportRawDatabase(),/não foi encontrado/);assert.equal(opened,false);
});


test('backup lê dados financeiros e estado principal em uma única transação consistente', async () => {
  const names = Object.keys(definitions);
  const financeNames = ['accounts','transactions','ledger_entries','cards','installments','assets','liabilities','budgets','goals','debts','recurring'];
  const transactionScopes = [];
  const data = Object.fromEntries(names.map(name => [name, []]));
  data.app_state = [{ key: 'main', value: { v: 5, txs: [], mem: [], chat: [], pots: [], kb: [] } }];
  const db = {
    version: 3,
    objectStoreNames: { contains: name => names.includes(name), get length() { return names.length; }, item: index => names[index] },
    close() {},
    transaction(scope, mode) {
      if (typeof scope === 'string') {
        return { objectStore(name) { const [keyPath, autoIncrement] = definitions[name]; return { keyPath, autoIncrement }; } };
      }
      transactionScopes.push({ scope: [...scope], mode });
      const tx = { oncomplete: null, onerror: null, onabort: null, pending: 0 };
      tx.objectStore = name => ({
        get(key) {
          const req = {};
          tx.pending++;
          queueMicrotask(() => { req.result = (data[name] || []).find(row => row.key === key); req.onsuccess?.(); done(); });
          return req;
        },
        getAll() {
          const req = {};
          tx.pending++;
          queueMicrotask(() => { req.result = structuredClone(data[name] || []); req.onsuccess?.(); done(); });
          return req;
        }
      });
      function done() { tx.pending--; if (tx.pending === 0) queueMicrotask(() => tx.oncomplete?.()); }
      return tx;
    }
  };
  const idb = { open() { const req = {}; queueMicrotask(() => { req.result = db; req.onsuccess?.(); }); return req; } };
  const storage = loadStorage(idb);
  const backup = await storage.createBackup();
  assert.equal(backup.formatVersion, 2);
  assert.deepEqual(Object.keys(backup.finance).sort(), financeNames.slice().sort());
  assert.equal(transactionScopes.length, 1);
  assert.equal(transactionScopes[0].mode, 'readonly');
  assert.ok(financeNames.every(name => transactionScopes[0].scope.includes(name)));
  assert.ok(transactionScopes[0].scope.includes('app_state'));
  assert.ok(transactionScopes[0].scope.includes('audit_log'));
});
