const test = require('node:test');
const assert = require('node:assert/strict');
const J = require('../jsontools.js');

test('parse errors report line and column', () => {
  const r = J.parse('{\n  "a": 1,\n  "b": }');
  assert.equal(r.ok, false); assert.equal(r.line, 3); assert.ok(r.column >= 7 && r.column <= 9, String(r.column));
  assert.equal(J.parse('{"a":').ok, false);
  assert.deepEqual(J.parse('[1,2]').value, [1, 2]);
});

test('format, sort, minify', () => {
  assert.equal(J.format({ b: 1, a: { d: 1, c: 2 } }, 2, true), '{\n  "a": {\n    "c": 2,\n    "d": 1\n  },\n  "b": 1\n}');
  assert.equal(J.format([1], 'tab'), '[\n\t1\n]');
  assert.equal(J.minify({ a: [1, 2] }), '{"a":[1,2]}');
});

test('rows round trip', () => {
  const data = [{ id: 1, name: 'Ali', addr: { city: 'Sohar' }, tags: ['a', 'b'] }, { id: 2, ok: true }];
  const rows = J.toRows(data);
  assert.deepEqual(rows[0], ['id', 'name', 'addr.city', 'tags', 'ok']);
  assert.deepEqual(rows[1], [1, 'Ali', 'Sohar', 'a; b', '']);
  const back = J.fromRows([['id', 'addr.city', 'ok', 'z'], ['7', 'Muscat', 'true', 'null']]);
  assert.deepEqual(back, [{ id: 7, addr: { city: 'Muscat' }, ok: true, z: null }]);
  assert.equal(J.fromRows([['phone'], ['0968']])[0].phone, '0968');
});

test('query and stats', () => {
  const v = { a: { b: [{ c: 5 }] }, 'x y': 1 };
  assert.equal(J.query(v, 'a.b[0].c').value, 5);
  assert.equal(J.query(v, "$['x y']").value, 1);
  assert.equal(J.query(v, 'a.z').ok, false);
  assert.deepEqual(J.stats(v), { objects: 3, arrays: 1, strings: 0, numbers: 2, booleans: 0, nulls: 0, depth: 4 });
});

test('scanner agrees with JSON.parse', () => {
  const good = ['{}', '[]', '"\\u00e9"', '-0.5e3', '{"a":[true,false,null,{"b":"c"}]}', ' 1 '];
  const bad = ['{a:1}', '[1,]', '01', '"x', '[1 2]', 'tru', '{"a":1}}', '-', ''];
  for (const g of good) assert.equal(J.errorOffset(g), -1, g);
  for (const b of bad) assert.ok(J.errorOffset(b) >= 0, b);
  assert.equal(J.errorOffset('[1,]'), 3);
});

test('wildcard query', () => {
  const v = { items: [{ p: 1 }, { p: 2 }, { q: 3 }] };
  assert.deepEqual(J.query(v, 'items[*].p').value, [1, 2]);
  assert.deepEqual(J.query(v, '$.items.*.q').value, [3]);
});

test('repair loose JSON', () => {
  const r = J.repair("{\n  // note\n  name: 'Ali', tags: ['a', 'b',], ok: True, gone: None, /* x */ q: \"it's\",\n}");
  assert.equal(r.ok, true);
  assert.deepEqual(JSON.parse(r.text), { name: 'Ali', tags: ['a', 'b'], ok: true, gone: null, q: "it's" });
  assert.deepEqual(r.fixes.sort(), ['Python words', 'comments', 'single quotes', 'trailing commas', 'unquoted keys']);
  assert.equal(J.repair('{"a": [1, 2').ok, false);
  assert.equal(JSON.parse(J.repair("{'a\"b': 'x'}").text)['a"b'], 'x');
});

test('diff two values', () => {
  const d = J.diff({ a: 1, b: { c: 2 }, l: [1, 2], 'x y': 1 }, { a: 1, b: { c: 3, d: 4 }, l: [1], n: null });
  assert.deepEqual(d, [
    { path: '$.b.c', kind: 'changed', from: 2, to: 3 }, { path: '$.b.d', kind: 'added', to: 4 },
    { path: '$.l[1]', kind: 'removed', from: 2 }, { path: "$['x y']", kind: 'removed', from: 1 }, { path: '$.n', kind: 'added', to: null }]);
  assert.deepEqual(J.diff([1], [1]), []);
});

test('TypeScript and YAML', () => {
  const ts = J.toTypeScript({ id: 1, items: [{ sku: 'a', price: 1 }, { sku: 'b', tag: null }], 'bad key': true }, 'order');
  assert.match(ts, /export interface Item \{\n  sku: string;\n  price\?: number;\n  tag\?: null;\n\}/);
  assert.match(ts, /export interface Order \{\n  id: number;\n  items: Item\[\];\n  "bad key": boolean;\n\}/);
  assert.match(J.toTypeScript([1, 'a']), /export type RootValue = \(string \| number\)\[\];/);
  assert.equal(J.toYaml({ a: 1, b: 'yes', c: [1, { d: 'x', e: [] }], f: {}, g: 'plain text', h: null }),
    'a: 1\nb: "yes"\nc:\n  - 1\n  - d: x\n    e: []\nf: {}\ng: plain text\nh: null\n');
  assert.equal(J.toYaml('12'), '"12"\n');
});
