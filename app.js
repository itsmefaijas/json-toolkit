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
  function node(key, v, depth) {
    var label = key == null ? '' : key + ': ';
    if (v && typeof v === 'object') {
      var d = el('details'), s = el('summary'), isArr = Array.isArray(v), keys = Object.keys(v);
      if (depth < 2) d.open = true;
      s.appendChild(el('span', 'k', label)); s.appendChild(document.createTextNode(isArr ? 'Array(' + v.length + ')' : 'Object{' + keys.length + '}'));
      d.appendChild(s);
      var limit = Math.min(keys.length, 500);
      for (var i = 0; i < limit; i++) d.appendChild(node(isArr ? '[' + keys[i] + ']' : keys[i], v[keys[i]], depth + 1));
      if (keys.length > limit) d.appendChild(el('div', 'leaf z', '… ' + (keys.length - limit) + ' more'));
      return d;
    }
    var leaf = el('div', 'leaf'); leaf.appendChild(el('span', 'k', label));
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
