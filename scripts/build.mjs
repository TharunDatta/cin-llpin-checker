// Creates a portable single-file build for static hosts and offline use.
// Modules remain the source of truth and are tested separately.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const [html, css, codes, decoder, ui] = await Promise.all([
  read('index.html'), read('styles.css'), read('src/codes.js'),
  read('src/identifier.js'), read('src/app.js')
]);
const stripModules = text => text.replace(/^import .*;\s*$/gm, '').replace(/^export /gm, '');
const script = '(function () {\n"use strict";\n' + [codes, decoder, ui].map(stripModules).join('\n') + '\n})();';
const hash = text => "'sha256-" + createHash('sha256').update(text).digest('base64') + "'";
const output = html
  .replace("script-src 'self'; style-src 'self'", 'script-src ' + hash(script) + '; style-src ' + hash(css))
  .replace('<link rel="stylesheet" href="./styles.css">', () => '<style>' + css + '</style>')
  .replace('<script type="module" src="./src/app.js"></script>', () => '<script>' + script + '</script>');
const dist = new URL('../dist/', import.meta.url);
await mkdir(dist, { recursive: true });
await writeFile(new URL('index.html', dist), output);
console.log('Built dist/index.html (' + Buffer.byteLength(output) + ' bytes)');
