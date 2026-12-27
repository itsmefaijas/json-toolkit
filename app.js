(function () {
  'use strict';
  var J = window.JT, CSV = window.CSV, $ = function (id) { return document.getElementById(id); }, outName = 'output.json';
  function msg(text, ok) { $('msg').textContent = text; $('msg').className = ok ? 'ok' : 'error'; }
  function parsed() {
    var r = J.parse($('input').value);
    if (!r.ok) msg('Invalid JSON' + (r.line ? ' at line ' + r.line + ', column ' + r.column : '') + ': ' + r.message, false);
    return r;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function childPath(base, key, isArr) { return isArr ? base + '[' + key + ']' : /^[A-Za-z_$][\w$]*$/.test(key) ? (base ? base + '.' : '') + key : (base || '$') + "['" + key + "']"; }
  function keySpan(label, path) { var k = el('span', 'k', label); if (path) { k.dataset.path = path; k.title = path; k.tabIndex = 0; } return k; }
  function node(key, v, depth, path) {
    path = path || '';
    var label = key == null ? '' : key + ': ';
    if (v && typeof v === 'object') {
      var d = el('details'), s = el('summary'), isArr = Array.isArray(v), keys = Object.keys(v);
      if (depth < 2) d.open = true;
      s.appendChild(keySpan(label, path)); s.appendChild(document.createTextNode(isArr ? 'Array(' + v.length + ')' : 'Object{' + keys.length + '}'));
      d.appendChild(s);
      var limit = Math.min(keys.length, 500);
      for (var i = 0; i < limit; i++) d.appendChild(node(isArr ? '[' + keys[i] + ']' : keys[i], v[keys[i]], depth + 1, childPath(path, keys[i], isArr)));
      if (keys.length > limit) d.appendChild(el('div', 'leaf z', '… ' + (keys.length - limit) + ' more'));
      return d;
    }
    var leaf = el('div', 'leaf'); leaf.appendChild(keySpan(label, path));
    var cls = typeof v === 'string' ? 's' : typeof v === 'number' ? 'n' : typeof v === 'boolean' ? 'b' : 'z';
    leaf.appendChild(el('span', cls, JSON.stringify(v))); return leaf;
  }
  function explore(r) {
    var t = $('tree'); t.textContent = '';
    if (!r || !r.ok) { $('stats').textContent = ''; $('qres').textContent = ''; return; }
    t.appendChild(node(null, r.value, 0));
    var s = J.stats(r.value);
    $('stats').textContent = s.objects + ' objects, ' + s.arrays + ' arrays, ' + s.strings + ' strings, ' + s.numbers + ' numbers, ' + s.booleans + ' booleans, ' + s.nulls + ' nulls · depth ' + s.depth;
    query(r);
  }
  function query(r) {
    r = r || J.parse($('input').value); if (!r.ok || !$('path').value.trim()) { $('qres').textContent = ''; return; }
    var q = J.query(r.value, $('path').value); $('qres').textContent = q.ok ? JSON.stringify(q.value, null, 2) : q.message;
  }
  function done(out, name, note) { $('output').value = out; outName = name; msg(note, true); }
  $('fmt').addEventListener('click', function () { var r = parsed(); if (r.ok) { done(J.format(r.value, $('indent').value, $('sort').checked), 'formatted.json', 'Valid JSON · formatted'); explore(r); } });
  $('min').addEventListener('click', function () { var r = parsed(); if (r.ok) { var m = J.minify(r.value); done(m, 'minified.json', 'Valid JSON · ' + m.length + ' characters (was ' + $('input').value.length + ')'); explore(r); } });
  $('toCsv').addEventListener('click', function () { var r = parsed(); if (r.ok) { var src = r.value, q = $('path').value.trim() ? J.query(r.value, $('path').value) : null; if (q && q.ok) src = q.value; var rows = J.toRows(src); done(CSV.stringify(rows), 'data.csv', (rows.length - 1) + ' rows × ' + rows[0].length + ' columns'); explore(r); } });
  $('fromCsv').addEventListener('click', function () {
    var rows = CSV.parse($('input').value); if (rows.length < 2) { msg('Paste CSV with a header row and at least one data row.', false); return; }
    var v = J.fromRows(rows); done(J.format(v, $('indent').value, $('sort').checked), 'data.json', v.length + ' records'); explore({ ok: true, value: v });
  });
  $('repair').addEventListener('click', function () {
    var r = J.repair($('input').value);
    if (!r.ok) { msg('Could not repair it' + (r.error && r.error.line ? ': still invalid at line ' + r.error.line + ', column ' + r.error.column : '') + '.', false); return; }
    $('input').value = r.text; done(r.text, 'repaired.json', r.fixes.length ? 'Repaired: ' + r.fixes.join(', ') + '.' : 'Nothing to repair; the JSON was already valid.'); explore(J.parse(r.text));
  });
  $('toYaml').addEventListener('click', function () { var r = parsed(); if (r.ok) { done(J.toYaml(r.value), 'data.yaml', 'Converted to YAML'); explore(r); } });
  $('toTs').addEventListener('click', function () { var r = parsed(); if (r.ok) { done(J.toTypeScript(r.value, 'Root'), 'types.ts', 'TypeScript types from this sample. Keys missing in some items are marked optional.'); explore(r); } });
  $('compare').addEventListener('click', function () {
    var a = J.parse($('input').value), b = J.parse($('other').value), ul = $('diff'); ul.textContent = '';
    if (!a.ok || !b.ok) { $('cmpMsg').textContent = (!a.ok ? 'The first' : 'The second') + ' document is not valid JSON.'; $('cmpMsg').className = 'error'; return; }
    var d = J.diff(a.value, b.value); $('cmpMsg').className = 'ok';
    $('cmpMsg').textContent = d.length ? d.length + ' difference(s): ' + ['added', 'removed', 'changed'].map(function (k) { return d.filter(function (x) { return x.kind === k; }).length + ' ' + k; }).join(', ') + '.' : 'The two documents are the same.';
    d.slice(0, 500).forEach(function (x) {
      var li = el('li', x.kind); li.appendChild(el('code', null, x.path)); li.appendChild(document.createTextNode(' ' + x.kind + ': '));
      li.appendChild(document.createTextNode(x.kind === 'changed' ? JSON.stringify(x.from) + ' → ' + JSON.stringify(x.to) : JSON.stringify(x.kind === 'added' ? x.to : x.from)));
      ul.appendChild(li);
    });
  });
  function pick(e) { var t = e.target; if (t.dataset && t.dataset.path) { e.preventDefault(); $('path').value = t.dataset.path; query(); } }
  $('tree').addEventListener('click', pick);
  $('tree').addEventListener('keydown', function (e) { if (e.key === 'Enter') pick(e); });
  $('find').addEventListener('input', function () {
    var q = $('find').value.trim().toLowerCase(), hits = 0;
    $('tree').querySelectorAll('.hit').forEach(function (x) { x.classList.remove('hit'); });
    if (!q) { $('stats').dataset.find = ''; return; }
    $('tree').querySelectorAll('.k, .s, .n, .b, .z').forEach(function (x) {
      if (x.textContent.toLowerCase().indexOf(q) >= 0) { hits++; x.classList.add('hit'); for (var p = x.parentNode; p && p.id !== 'tree'; p = p.parentNode) if (p.tagName === 'DETAILS') p.open = true; }
    });
    msg(hits + ' match(es) in the tree', true);
  });
  $('sample').addEventListener('click', function () {
    $('input').value = JSON.stringify({ shop: 'Sample Garage', city: 'Sohar', open: true, items: [{ sku: 'OIL-5W30', price: 12.5, tags: ['engine', 'oil'] }, { sku: 'WIPER-22', price: 3.75, tags: ['wiper'] }], manager: null });
    $('fmt').click();
  });
  $('path').addEventListener('input', function () { query(); });
  $('input').addEventListener('input', function () { var r = J.parse($('input').value); if (r.ok) { msg('Valid JSON', true); explore(r); } });
  $('copy').addEventListener('click', function () { if (navigator.clipboard) navigator.clipboard.writeText($('output').value); msg('Copied', true); });
  $('dl').addEventListener('click', function () { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('output').value], { type: /\.csv$/.test(outName) ? 'text/csv' : 'application/json' })); a.download = outName; a.click(); });
  $('file').addEventListener('change', function () { var f = $('file').files[0]; if (f) f.text().then(function (t) { $('input').value = t; if (/\.csv$/i.test(f.name)) $('fromCsv').click(); else $('fmt').click(); }); });
})();
