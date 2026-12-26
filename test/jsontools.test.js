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
