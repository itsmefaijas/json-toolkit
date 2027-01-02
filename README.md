# JSON Toolkit

Format, validate, explore and convert JSON in your browser. Nothing is uploaded, so it is safe for API responses and config files.

**Live demo:** https://itsmefaijas.github.io/json-toolkit/

## Features

- Format with 2, 4 or tab indent, optional key sorting; minify
- Validation with the exact line and column of the first error (own strict scanner, so it works in every browser)
- Collapsible tree view and counts of objects, arrays and values
- Path query: `items[0].price`, `$.user.name`, `$['key with spaces']`
- JSON → CSV: nested objects become dot columns (`addr.city`), simple arrays are joined; pick a list with the path box
- CSV → JSON: numbers, `true`/`false` and `null` detected, dot columns rebuilt into objects, leading-zero values kept as text
- Repair loose JSON: comments, trailing commas, single quotes, unquoted keys, Python `True`/`None`
- Compare two documents: every added, removed and changed path
- JSON → YAML and TypeScript interfaces from a sample (keys missing in some items become optional)
- Wildcards in paths: `items[*].sku`; click a key in the tree to copy its path; find text in the tree
- Open a file, copy or download the result

## Use it in code

```js
const JT = require('./jsontools.js');
JT.parse('{"a":}');                  // { ok: false, line: 1, column: 6, ... }
JT.toRows([{ id: 1, addr: { city: 'Sohar' } }]); // [['id','addr.city'],[1,'Sohar']]
JT.query(data, 'items[0].price');
JT.repair("{a: 'x',}");              // { ok: true, text: '{\n  "a": "x"\n}', fixes: [...] }
JT.diff(a, b);                         // [{ path: '$.price', kind: 'changed', from: 1, to: 2 }]
```

## Run locally

Open `index.html`. Tests: `node --test` (Node 18+).

## License

MIT © Faijas · AutoTechServe
