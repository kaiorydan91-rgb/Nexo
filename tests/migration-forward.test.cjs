const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js/storage/migrations.js'), 'utf8');
function migrate() {
  const context = { window: {} };
  vm.runInNewContext(source, context);
  return context.window.NexoMigrations.migrate;
}

test('migração aceita versão futura com estrutura central compatível e preserva versão e campos extras', () => {
  const state = {
    v: 6,
    settingsV6: { analytics: true },
    txs: [{ id: 9, t: 'out', v: 12.5, cat: 'Teste', date: '2026-11-28', sourceTag: 'importado' }],
    mem: [{ id: 1, tipo: 'fato', txt: 'Teste', custom: 'preservar' }],
    chat: [{ role: 'assistant', content: 'Relatório', chart: { tipo: 'barras', periodo: 'mes', dados: 'despesas', titulo: 'Teste', futureOption: 'keep' } }],
    pots: [{ id: 1, nome: 'Reserva', v: 10, mov: [{ d: '2026-11-28', v: 10, nota: 'teste', extra: 'keep' }] }],
    kb: [{ q: 'Pergunta', a: 'Resposta', custom: 'keep' }]
  };
  const result = migrate()(state);
  assert.equal(result.v, 6);
  assert.deepEqual(result.settingsV6, { analytics: true });
  assert.equal(result.txs[0].sourceTag, 'importado');
  assert.equal(result.mem[0].custom, 'preservar');
  assert.equal(result.chat[0].chart.futureOption, 'keep');
  assert.equal(result.pots[0].mov[0].extra, 'keep');
  assert.equal(result.kb[0].custom, 'keep');
});

test('migração recusa versão futura com formato financeiro incompatível em vez de descartar registros', () => {
  const state = { v: 8, txs: [{ amount: 10 }], mem: [], chat: [], pots: [], kb: [] };
  assert.throws(() => migrate()(state), /estrutura que esta edição não reconhece/);
});

test('migração recusa versão futura sem os arrays centrais esperados', () => {
  const state = { v: 8, txs: [], mem: [], chat: [], pots: [] };
  assert.throws(() => migrate()(state), /estrutura mais nova incompatível/);
});
