/* JSON helpers. Browser: window.JT. Node: require('./jsontools.js'). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JT = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function lineCol(text, pos) {
    var line = 1, col = 1;
    for (var i = 0; i < pos && i < text.length; i++) { if (text[i] === '\n') { line++; col = 1; } else col++; }
    return { line: line, column: col };
  }
  /** find the offset of the first JSON syntax error (or -1) with a small strict scanner */
  function errorOffset(t) {
    var i = 0, n = t.length;
    function ws() { while (i < n && ' \t\n\r'.indexOf(t[i]) >= 0) i++; }
    function fail() { throw i; }
    function str() {
      i++;
      while (i < n) {
        var c = t[i];
        if (c === '"') { i++; return; }
        if (c === '\\') { i++; if (t[i] === 'u') { if (!/^[0-9a-fA-F]{4}$/.test(t.substr(i + 1, 4))) fail(); i += 5; } else if ('"\\/bfnrt'.indexOf(t[i]) >= 0) i++; else fail(); }
        else if (c < ' ') fail(); else i++;
      }
      fail();
    }
    function val() {
      ws(); var c = t[i];
      if (c === '{') { i++; ws(); if (t[i] === '}') { i++; return; } for (;;) { ws(); if (t[i] !== '"') fail(); str(); ws(); if (t[i] !== ':') fail(); i++; val(); ws(); if (t[i] === ',') { i++; continue; } if (t[i] === '}') { i++; return; } fail(); } }
      if (c === '[') { i++; ws(); if (t[i] === ']') { i++; return; } for (;;) { val(); ws(); if (t[i] === ',') { i++; continue; } if (t[i] === ']') { i++; return; } fail(); } }
      if (c === '"') return str();
      var m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(t.slice(i, i + 400));
      if (m && m[0] && m[0] !== '-') { i += m[0].length; return; }
      var words = ['true', 'false', 'null'];
      for (var k = 0; k < 3; k++) if (t.substr(i, words[k].length) === words[k]) { i += words[k].length; return; }
      fail();
    }
    try { val(); ws(); if (i < n) fail(); return -1; } catch (e) { if (typeof e === 'number') return e; throw e; }
  }
  /** {ok, value} or {ok:false, message, line, column} */
  function parse(text) {
    try { return { ok: true, value: JSON.parse(text) }; }
    catch (e) {
      var msg = String(e.message), m = /position (\d+)/.exec(msg), lc = /line (\d+) column (\d+)/.exec(msg), where;
      if (lc) where = { line: +lc[1], column: +lc[2] };
      else if (m) where = lineCol(text, +m[1]);
      else { var off = errorOffset(text); where = off >= 0 ? lineCol(text, off) : { line: null, column: null }; }
      return { ok: false, message: msg.replace(/^JSON\.parse: /, ''), line: where.line, column: where.column };
    }
  }
  function sortKeys(v) {
    if (Array.isArray(v)) return v.map(sortKeys);
    if (v && typeof v === 'object') { var o = {}; Object.keys(v).sort().forEach(function (k) { o[k] = sortKeys(v[k]); }); return o; }
    return v;
  }
  function format(v, indent, sorted) { return JSON.stringify(sorted ? sortKeys(v) : v, null, indent === 'tab' ? '\t' : Number(indent) || 2); }
  function minify(v) { return JSON.stringify(v); }
  /** flatten nested objects into dot keys; arrays of primitives joined with "; " */
  function flatten(obj, prefix, out) {
    out = out || {};
    Object.keys(obj || {}).forEach(function (k) {
      var key = prefix ? prefix + '.' + k : k, v = obj[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
      else if (Array.isArray(v)) out[key] = v.every(function (x) { return x === null || typeof x !== 'object'; }) ? v.join('; ') : JSON.stringify(v);
      else out[key] = v == null ? '' : v;
    });
    return out;
  }
  /** array of objects (or one object) -> rows with header */
  function toRows(v) {
    var list = Array.isArray(v) ? v : [v], flat = list.map(function (x) { return x && typeof x === 'object' ? flatten(x) : { value: x }; });
    var cols = []; flat.forEach(function (o) { Object.keys(o).forEach(function (k) { if (cols.indexOf(k) < 0) cols.push(k); }); });
    return [cols].concat(flat.map(function (o) { return cols.map(function (c) { return o[c] == null ? '' : o[c]; }); }));
  }
  /** rows with header -> array of objects; numbers/booleans/null detected; dot keys rebuilt */
  function fromRows(rows) {
    var h = rows[0] || [];
    return rows.slice(1).map(function (r) {
      var o = {};
      h.forEach(function (k, i) {
        var s = r[i] == null ? '' : r[i], v = s;
        if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(s)) v = Number(s); else if (s === 'true' || s === 'false') v = s === 'true'; else if (s === 'null') v = null;
        var parts = k.split('.'), cur = o;
        parts.forEach(function (p, j) { if (j === parts.length - 1) cur[p] = v; else { if (typeof cur[p] !== 'object' || cur[p] === null) cur[p] = {}; cur = cur[p]; } });
      });
      return o;
    });
  }
  /** simple path: a.b[0].c  or  $.a['x y'] */
  function query(v, path) {
    var p = String(path || '').trim().replace(/^\$\.?/, ''), cur = v, re = /([^.[\]]+)|\[(\d+)\]|\[['"]([^'"]+)['"]\]/g, m;
    if (!p) return { ok: true, value: v };
    while ((m = re.exec(p))) {
      var k = m[1] != null ? m[1] : m[2] != null ? Number(m[2]) : m[3];
      if (cur == null || !(k in Object(cur))) return { ok: false, message: 'No value at ' + path };
      cur = cur[k];
    }
    return { ok: true, value: cur };
  }
  function stats(v) {
    var s = { objects: 0, arrays: 0, strings: 0, numbers: 0, booleans: 0, nulls: 0, depth: 0 };
    (function walk(x, d) {
      s.depth = Math.max(s.depth, d);
      if (Array.isArray(x)) { s.arrays++; x.forEach(function (y) { walk(y, d + 1); }); }
      else if (x && typeof x === 'object') { s.objects++; Object.keys(x).forEach(function (k) { walk(x[k], d + 1); }); }
      else if (typeof x === 'string') s.strings++; else if (typeof x === 'number') s.numbers++; else if (typeof x === 'boolean') s.booleans++; else s.nulls++;
    })(v, 0);
    return s;
  }
  return { parse: parse, errorOffset: errorOffset, lineCol: lineCol, sortKeys: sortKeys, format: format, minify: minify, flatten: flatten, toRows: toRows, fromRows: fromRows, query: query, stats: stats };
});
