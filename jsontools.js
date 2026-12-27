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
    var p = String(path || '').trim().replace(/^\$\.?/, ''), re = /(\[\*\]|\*)|([^.[\]]+)|\[(\d+)\]|\[['"]([^'"]+)['"]\]/g, m, steps = [];
    if (!p) return { ok: true, value: v };
    while ((m = re.exec(p))) steps.push(m[1] ? '*' : m[2] != null ? m[2] : m[3] != null ? Number(m[3]) : m[4]);
    var many = false, cur = [v];
    for (var i = 0; i < steps.length; i++) {
      var k = steps[i], next = [];
      if (k === '*') { many = true; cur.forEach(function (x) { if (x && typeof x === 'object') Object.keys(x).forEach(function (kk) { next.push(x[kk]); }); }); }
      else cur.forEach(function (x) { if (x != null && k in Object(x)) next.push(x[k]); });
      if (!many && !next.length) return { ok: false, message: 'No value at ' + path };
      cur = next;
    }
    return { ok: true, value: many ? cur : cur[0] };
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

  /** Fix common mistakes in hand-written JSON: comments, trailing commas, single quotes, unquoted keys, Python/JS words. */
  function repair(text) {
    var t = String(text), out = '', i = 0, n = t.length, fixes = [];
    function note(f) { if (fixes.indexOf(f) < 0) fixes.push(f); }
    while (i < n) {
      var c = t[i];
      if (c === '"' || c === "'") {
        var q = c, j = i + 1, body = '';
        while (j < n && t[j] !== q) { if (t[j] === '\\') { body += t[j] + (t[j + 1] || ''); j += 2; continue; } if (q === "'" && t[j] === '"') body += '\\"'; else if (t[j] === '\n') body += '\\n'; else body += t[j]; j++; }
        if (q === "'") { note('single quotes'); body = body.replace(/\\'/g, "'"); }
        out += '"' + body + '"'; i = j + 1; continue;
      }
      if (c === '/' && t[i + 1] === '/') { while (i < n && t[i] !== '\n') i++; note('comments'); continue; }
      if (c === '/' && t[i + 1] === '*') { var e = t.indexOf('*/', i + 2); i = e < 0 ? n : e + 2; note('comments'); continue; }
      if (c === ',') { var k = i + 1; while (k < n && /\s/.test(t[k])) k++; if (t[k] === '}' || t[k] === ']') { note('trailing commas'); i++; continue; } }
      if (/[A-Za-z_$]/.test(c)) {
        var w = /^[A-Za-z_$][\w$]*/.exec(t.slice(i))[0], after = t.slice(i + w.length).match(/^\s*(.)/);
        if (after && after[1] === ':') { out += '"' + w + '"'; note('unquoted keys'); }
        else if (w === 'True' || w === 'False') { out += w.toLowerCase(); note('Python words'); }
        else if (w === 'None' || w === 'undefined' || w === 'NaN') { out += 'null'; note(w === 'None' ? 'Python words' : 'undefined or NaN'); }
        else out += w;
        i += w.length; continue;
      }
      out += c; i++;
    }
    var r = parse(out);
    return { ok: r.ok, text: r.ok ? format(r.value, 2) : out, fixes: fixes, error: r.ok ? null : r };
  }

  function typeName(x) { return x === null ? 'null' : Array.isArray(x) ? 'array' : typeof x; }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  /** Differences between two values as a list of { path, kind: added|removed|changed, from, to }. */
  function diff(a, b, path, out) {
    out = out || []; path = path || '$';
    if (same(a, b)) return out;
    var ta = typeName(a), tb = typeName(b);
    if (ta === 'object' && tb === 'object') {
      Object.keys(a).forEach(function (k) { var p = path + keyPath(k); if (!(k in b)) out.push({ path: p, kind: 'removed', from: a[k] }); else diff(a[k], b[k], p, out); });
      Object.keys(b).forEach(function (k) { if (!(k in a)) out.push({ path: path + keyPath(k), kind: 'added', to: b[k] }); });
    } else if (ta === 'array' && tb === 'array') {
      for (var i = 0; i < Math.max(a.length, b.length); i++) {
        var p = path + '[' + i + ']';
        if (i >= b.length) out.push({ path: p, kind: 'removed', from: a[i] }); else if (i >= a.length) out.push({ path: p, kind: 'added', to: b[i] }); else diff(a[i], b[i], p, out);
      }
    } else out.push({ path: path, kind: 'changed', from: a, to: b });
    return out;
  }
  function keyPath(k) { return /^[A-Za-z_$][\w$]*$/.test(k) ? '.' + k : "['" + k.replace(/'/g, "\\'") + "']"; }

  function pascal(s) { var w = String(s).replace(/[^A-Za-z0-9]+/g, ' ').trim().split(' ').map(function (x) { return x.charAt(0).toUpperCase() + x.slice(1); }).join(''); return /^[0-9]/.test(w) ? 'T' + w : w || 'Item'; }
  /** TypeScript interfaces from a sample value. Keys missing from some array items become optional. */
  function toTypeScript(v, rootName) {
    var defs = [], names = {};
    function uniq(n) { var b = n, i = 2; while (names[n]) n = b + i++; names[n] = 1; return n; }
    function merge(list) {
      var keys = {}, order = [];
      list.forEach(function (o) { Object.keys(o).forEach(function (k) { if (!keys[k]) { keys[k] = []; order.push(k); } keys[k].push(o[k]); }); });
      return order.map(function (k) { return { key: k, values: keys[k], optional: keys[k].length < list.length }; });
    }
    function typeOf(values, hint) {
      var kinds = {}, objs = [], arrs = [];
      values.forEach(function (x) { var t = typeName(x); kinds[t] = 1; if (t === 'object') objs.push(x); if (t === 'array') arrs.push(x); });
      var parts = [];
      if (kinds.string) parts.push('string'); if (kinds.number) parts.push('number'); if (kinds.boolean) parts.push('boolean');
      if (objs.length) parts.push(iface(objs, hint));
      if (arrs.length) { var items = [].concat.apply([], arrs), it = items.length ? typeOf(items, hint.replace(/s$/, '') || hint) : 'unknown'; parts.push(/[ |]/.test(it) ? '(' + it + ')[]' : it + '[]'); }
      if (kinds['null']) parts.push('null');
      return parts.join(' | ') || 'unknown';
    }
    function iface(objs, hint) {
      var name = uniq(pascal(hint)), lines = merge(objs).map(function (f) {
        var key = /^[A-Za-z_$][\w$]*$/.test(f.key) ? f.key : JSON.stringify(f.key);
        return '  ' + key + (f.optional ? '?' : '') + ': ' + typeOf(f.values, f.key) + ';';
      });
      defs.push('export interface ' + name + ' {\n' + lines.join('\n') + (lines.length ? '\n' : '') + '}');
      return name;
    }
    var root = typeOf([v], rootName || 'Root');
    if (!/^[A-Z]/.test(root) || /[\[|]/.test(root)) defs.push('export type ' + pascal(rootName || 'Root') + 'Value = ' + root + ';');
    return defs.join('\n\n') + '\n';
  }

  function yamlStr(s) {
    if (s === '' || /^[\s]|[\s]$|^[-?:,\[\]{}#&*!|>'"%@`]|: | #|\n/.test(s) || /^(true|false|null|yes|no|on|off|~)$/i.test(s) || !isNaN(Number(s))) return JSON.stringify(s);
    return s;
  }
  /** JSON value as YAML text. */
  function toYaml(v, ind) {
    ind = ind || '';
    function scalar(x) { return x === null ? 'null' : typeof x === 'string' ? yamlStr(x) : String(x); }
    function empty(x) { return Array.isArray(x) ? '[]' : '{}'; }
    function block(x, pad) {
      if (Array.isArray(x)) return x.map(function (y) {
        if (y && typeof y === 'object' && Object.keys(y).length) { var b = block(y, pad + '  '); return pad + '- ' + b.slice(pad.length + 2); }
        return pad + '- ' + (y && typeof y === 'object' ? empty(y) : scalar(y));
      }).join('\n');
      return Object.keys(x).map(function (k) {
        var y = x[k], key = yamlStr(k);
        if (y && typeof y === 'object' && Object.keys(y).length) return pad + key + ':\n' + block(y, pad + '  ');
        return pad + key + ': ' + (y && typeof y === 'object' ? empty(y) : scalar(y));
      }).join('\n');
    }
    if (!v || typeof v !== 'object') return scalar(v) + '\n';
    if (!Object.keys(v).length) return empty(v) + '\n';
    return block(v, ind) + '\n';
  }

  return { repair: repair, diff: diff, toTypeScript: toTypeScript, toYaml: toYaml, parse: parse, errorOffset: errorOffset, lineCol: lineCol, sortKeys: sortKeys, format: format, minify: minify, flatten: flatten, toRows: toRows, fromRows: fromRows, query: query, stats: stats };
});
