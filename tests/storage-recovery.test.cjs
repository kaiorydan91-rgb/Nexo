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
  assert.equal(info.version, 2);
  assert.deepEqual(idb.calls, [null, 2]);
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
