// SPDX-FileCopyrightText: 2026 AtlasBound
// SPDX-License-Identifier: AGPL-3.0-only
// See LICENSE and NOTICE in the package root.
'use strict';
// The seams a plan's work touches, as tables: a changed file by the seam's path rules, a changed line by the names the seam lists, each
// list read the way its kind says (anywhere in the line, first after the indentation, first at the margin); a test file fires none.
const test = require('node:test');
const assert = require('node:assert/strict');
const { seamsOf, firedSeams, personSees } = require('../../core/seam.cjs');
const { seams: TABLE } = require('../../contracts/seams.json');

const seamsFired = (work) => firedSeams(seamsOf(work)).map((one) => one.seam).join(' ');
const firedByLine = (text, file = 'src/a.txt') => seamsFired({ names: [], rows: [{ file, line: 1, text }] });
const firedByName = (name) => seamsFired({ names: [name], rows: [] });
const unlike = (table, read) => table.filter(([given, want]) => read(given) !== want).map(([given, want]) => `${given} => ${read(given)}, not ${want}`);

test('a changed file fires the seam whose path rule holds its name: a contract, a module\'s entry, a store\'s schema', () => {
  assert.deepEqual(unlike([['src/cart/total.js', ''], ['.treaty/pins/a.json', 'contract'], ['vendor/.treaty/trust.json', 'contract'],
    ['src/treaty/a.js', ''], ['src/index.ts', 'exports'], ['index.cjs', 'exports'], ['web/index.mjsx', 'exports'], ['pkg/__init__.py', 'exports'],
    ['src/mod.rs', 'exports'], ['src/lib.rs', 'exports'], ['package.json', 'exports'], ['api/Cargo.toml', 'exports'], ['go.mod', 'exports'],
    ['pyproject.toml', 'exports'], ['src/reindex.js', ''], ['src/index.json', ''], ['src/index.js/a.txt', ''], ['db/migrations/001.rb', 'stored'],
    ['db/migration/a.rb', 'stored'], ['src/schema/user.ts', 'stored'], ['api/schemas/a.json', 'stored'], ['q/report.sql', 'stored'],
    ['api/a.proto', 'stored'], ['a.avsc', 'stored'], ['api/schema.graphql', 'stored'], ['src/schema.ts', ''], ['src/sql.ts', ''],
    ['migrations/index.js', 'exports stored']], firedByName), []);
});

test('a test file is one by a folder of its path or by its own name, and a file a person sees by its ending or its folder', () => {
  const isTest = (file) => (firedByLine('export const a = 1;', file) === '' ? 'test' : '');
  assert.deepEqual(unlike([['src/cart/total.js', ''], ['test/cart.js', 'test'], ['a/tests/x.py', 'test'], ['src/__tests__/a.tsx', 'test'],
    ['spec/models/user.rb', 'test'], ['api/specs/a.yml', 'test'], ['pkg/testdata/in.json', 'test'], ['e2e/fixtures/a.sql', 'test'],
    ['src/a.test.ts', 'test'], ['src/a.spec.mjs', 'test'], ['src/a.test.ctsx', 'test'], ['pkg/conn_test.go', 'test'], ['pkg/conn_test.F90', 'test'],
    ['tools/test_parse.py', 'test'], ['test_parse.py', 'test'], ['tools/test_.py', ''], ['src/contest/a.js', ''], ['src/latest.js', ''],
    ['src/a.test.md', ''], ['src/a.tests.js', ''], ['pkg/conn_test.', ''], ['pkg/conn_test.d/a.go', ''], ['src/test', ''], ['tools/mytest_parse.py', '']],
  isTest), []);
  const seen = (file) => (personSees(file) ? 'seen' : '');
  assert.deepEqual(unlike([['web/index.html', 'seen'], ['a.htm', 'seen'], ['x.scss', 'seen'], ['src/App.vue', 'seen'], ['src/Cart.tsx', 'seen'],
    ['app/views/cart.rb', 'seen'], ['public/robots.txt', 'seen'], ['templates/a.txt', 'seen'], ['src/components/a.ts', 'seen'], ['a.razor', 'seen'],
    ['src/ui/cart.ts', 'seen'], ['src/screens/Home.kt', 'seen'], ['src/app/core.cljs', 'seen'], ['apps/web/api.js', ''], ['frontend/lib/db.ts', ''],
    ['src/static.js', ''], ['docs/pages.md', ''], ['src/a.htmlx', ''], ['src/cart/total.js', ''], [null, '']], seen), []);
  assert.deepEqual(seamsOf({ names: ['src/App.vue', 'src/a.js', 'test/b.html'], rows: [] }).ui, ['src/App.vue', 'test/b.html']);
});

test('a name a seam holds fires anywhere in the line, inside a longer word too, and only as it is written', () => {
  assert.deepEqual(unlike([['const s = JSON.stringify(rows);', 'stored'], ['json.stringify(rows)', ''], ['  s = UserSerializer.new', 'stored'],
    ['user.save()', 'stored'], ['save(user)', ''], ['INSERT INTO users VALUES (1)', 'stored'], ['insert into users', ''],
    ['UPDATE public.users SET name = 1', 'stored'], ['SELECT id FROM users', 'stored'], ['UPDATED_AT = 1', ''],
    ['const queue = [];', 'queue'], ['enqueue(x)', 'queue'], ['QUEUE = 1', ''], ['jobs.push(1)', 'queue'], ['job_id = 1', 'queue'],
    ['run from cron daily', 'queue'], ['respawn(cmd)', 'queue'], ['child.spawn (cmd)', ''], ['emitter.emit(name)', 'queue'], ['emit(name)', ''],
    ['eval(code)', 'evaluated'], ['eval (code)', ''], ['new Function(\'a\', body)', 'evaluated'], ['const template = load();', 'evaluated'],
    ['re.compile(p)', 'evaluated'], ['vm.runInContext(c)', 'evaluated']], firedByLine), []);
});

test('a name a seam opens with fires only first on the line after its indentation, and a head only at the margin', () => {
  assert.deepEqual(unlike([['export const a = 1;', 'exports'], ['  export { a };', 'exports'], ['exports.run = run;', 'exports'],
    ['const b = 1; export { b };', ''], ['module.exports = { a };', 'exports'], ['x = module.exports', ''], ['    pub fn run() {}', 'exports'],
    ['pub(crate) struct A;', 'exports'], ['    public void run() {', 'exports'], ['a public API', ''], ['publication = 1', ''],
    ['def total(rows):', 'exports'], ['  def total(rows):', ''], ['class Cart:', 'exports'], ['  class Cart:', ''], ['func Run() {', 'exports'],
    ['fn main() {', 'exports'], ['define(x)', ''], ['    case \'paid\':', 'dispatch'], ['case status', 'dispatch'],
    ['in case of doubt: ask', ''], ['lowercase x:', ''], ['', '']], firedByLine), []);
});

test('a line that picks by a key fires the dispatch seam: a switch, a registration, a listener, a compared kind, a keyed row', () => {
  assert.deepEqual(unlike([['switch (kind) {', 'dispatch'], ['switch(kind) {', 'dispatch'], ['text.match(word)', 'dispatch'],
    ['app.registerRoute(x)', 'dispatch'], ['unregister(x)', 'dispatch'], ['a registered user', 'dispatch'], ['the registry', ''],
    ['handlers[name] = fn', 'dispatch'], ['const h = handler [key]', 'dispatch'], ['handlersMap[x]', ''], ['bus.on(\'paid\', fn)', 'dispatch'],
    ['bus.on(name, fn)', 'dispatch'], ['button(\'x\')', ''], ['el.addEventListener(name, fn)', 'dispatch'], ['if (kind === \'paid\') {', 'dispatch'],
    ['mode == "c"', 'dispatch'], ['op===\'add\'', 'dispatch'], ['row.kind === KIND', ''], ['typeof x === \'string\'', ''], ['type = \'a\'', ''],
    ['  \'paid\': (order) => ship(order),', 'dispatch'], ['"order.paid": function (order) {', 'dispatch'], ['`k`: async (x) => 1,', 'dispatch'],
    ['\'k\': 5,', ''], ['  [\'paid\']: ship,', 'dispatch'], ['[key]: 1', '']], firedByLine), []);
});

test('every name the table lists fires its seam where its kind puts it, and a name taken out or added moves the counts', () => {
  const placed = { holds: (name) => `x ${name} y`, opens: (name) => `  ${name}x`, heads: (name) => `${name}x` };
  const kinds = TABLE.flatMap(({ seam, line = {} }) => Object.entries(line).map(([kind, names]) => [seam, kind, names]));
  kinds.forEach(([seam, kind, names]) => assert.deepEqual(names.filter((name) => !firedByLine(placed[kind](name)).split(' ').includes(seam)), [], `${seam} ${kind}`));
  assert.deepEqual(kinds.map(([seam, kind, names]) => [seam, kind, new Set(names).size]), [['exports', 'opens', 5], ['exports', 'heads', 4],
    ['stored', 'holds', 35], ['queue', 'holds', 25], ['dispatch', 'holds', 67], ['dispatch', 'opens', 1], ['evaluated', 'holds', 12]]);
});

test('a test file fires no seam by its name or its lines, a blank line fires none, and each seam names where it fired', () => {
  const work = { names: ['src/index.js', 'test/index.js'], rows: [{ file: 'src/a.js', line: 4, text: 'export function total(rows) { return JSON.stringify(rows); }' },
    { file: 'src/a.js', line: 9, text: '  queue.on(\'job\', (job) => job.save());' }, { file: 'src/a.js', line: 10, text: ' \t' },
    { file: 'test/a.test.js', line: 1, text: 'module.exports = JSON.parse(queue);' }] };
  assert.deepEqual(firedSeams(seamsOf(work)).map((one) => [one.seam, ...one.hits]), [['exports', 'src/index.js', 'src/a.js:4'],
    ['stored', 'src/a.js:4', 'src/a.js:9'], ['queue', 'src/a.js:9'], ['dispatch', 'src/a.js:9']]);
});

test('a contract term the plan rests on fires the contract seam, and the lenses of the fired seams are mandatory, each once', () => {
  const out = seamsOf({ names: ['src/a.js'], rows: [{ file: 'src/a.js', line: 1, text: 'export const a = 1;' }], relied: ['billing.ct-price#amount'] });
  assert.deepEqual(firedSeams(out).map((one) => [one.seam, one.hits]), [['contract', ['billing.ct-price#amount']], ['exports', ['src/a.js:1']]]);
  assert.deepEqual(out.mandatory, ['causal-contract', 'blast-radius', 'consistency']);
  assert.deepEqual([out.base, out.shown, out.seams.length, out.seams.filter((one) => !one.hits.length).every((one) => one.lenses.length === 0)],
    [['runtime', 'edges', 'gates', 'neighbours', 'mutation'], 3, 6, true]);
});
