import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { Script, createContext } from 'node:vm';

const root = new URL('../', import.meta.url);
test('standalone build includes valid inline code and CSP hashes', async () => {
  execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, stdio: 'pipe' });
  const html = await readFile(new URL('dist/index.html', root), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  const hash = text => 'sha256-' + createHash('sha256').update(text).digest('base64');
  assert.ok(html.includes(hash(script)));
  assert.ok(html.includes(hash(css)));
  assert.doesNotMatch(html, /<script[^>]+src=|<script[^>]+type="module"|<link[^>]+rel="stylesheet"/);
  assert.doesNotThrow(() => new Script(script));
});

// A small DOM contract test exercises the actual bundled event handlers.
// This is not a visual browser/layout test.
test('bundled UI checks, filters, copies, exports and paginates matching rows', async () => {
  const html = await readFile(new URL('dist/index.html', root), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  class Element {
    constructor() {
      this.value = ''; this.textContent = ''; this.children = []; this.dataset = {};
      this.events = {}; this.attributes = {}; this.classList = { toggle() {}, add() {}, remove() {} };
    }
    addEventListener(name, handler) { this.events[name] = handler; }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    setAttribute(key, val) { this.attributes[key] = val; }
    removeAttribute(key) { delete this.attributes[key]; }
    getAttribute(key) { return this.attributes[key]; }
    focus() { this.focused = true; }
    scrollIntoView() { this.scrolled = true; }
    click() { this.events.click?.({}); }
    remove() {}
  }
  const nodes = Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(m => [m[1],new Element()]));
  const filters = ['all','valid','invalid','duplicates'].map(filter => {
    const node = new Element(); node.dataset.filter = filter; return node;
  });
  nodes['page-size'].value = '25';
  let clipboard = '', downloaded;
  const context = createContext({
    document: {
      getElementById: id => nodes[id],
      querySelectorAll: () => filters,
      createElement: () => new Element(),
      createDocumentFragment: () => new Element(),
      body: new Element()
    },
    navigator: { clipboard: { writeText: async text => { clipboard = text; } } },
    window: { confirm: () => true },
    Blob,
    URL: { createObjectURL: value => { downloaded = value; return 'blob:test'; }, revokeObjectURL() {} },
    setTimeout: () => {}
  });
  new Script(script).runInContext(context);
  const good = 'L17110MH1973PLC019786';
  const invalid = 'U12345XX2020PTC123456';
  nodes.identifiers.value = Array(26).fill(good).concat(invalid).join('\n');
  nodes['checker-form'].events.submit({ preventDefault() {} });
  assert.equal(nodes['stat-total'].textContent, '27');
  assert.equal(nodes['stat-duplicates'].textContent, '25');
  assert.equal(nodes['stat-cin'].textContent, '26');
  assert.equal(nodes['stat-llpin'].textContent, '0');
  assert.deepEqual(filters.map(button => button.textContent), ['All (27)', 'Valid (26)', 'Invalid (1)', 'Duplicates (25)']);
  assert.match(nodes['duplicate-summary'].textContent,/2 unique entries · 25 repeated rows/);
  assert.match(nodes['result-range'].textContent,/1–25 of 27/);
  nodes['next-page'].click();
  assert.match(nodes['result-range'].textContent,/26–27 of 27/);
  assert.equal(nodes['page-indicator'].textContent, 'Page 2 of 2');
  assert.equal(nodes['results-toolbar'].scrolled,true);
  filters[2].click();
  assert.match(nodes['result-range'].textContent,/1–1 of 1/);
  await nodes['copy-btn'].events.click();
  assert.match(clipboard,/U12345XX2020PTC123456/);
  assert.doesNotMatch(clipboard,/L17110MH1973PLC019786/);
  nodes['download-btn'].click();
  assert.equal((await downloaded.text()).replace(/^\uFEFF/, ''),clipboard);
  nodes['result-search'].value = 'not a match';
  nodes['result-search'].events.input();
  assert.equal(nodes['download-btn'].disabled,true);
  assert.equal(nodes['copy-btn'].disabled,true);
  // An invalid file must not invalidate a previously checked textarea or erase results.
  nodes['file-input'].files = [{ name:'batch.xlsx', size: 45, text: async () => '' }];
  nodes['file-input'].events.change();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(nodes['file-error'].hidden,false);
  assert.match(nodes['file-error'].textContent,/CSV|csv/);
  assert.equal(nodes['file-input'].attributes['aria-invalid'],'true');
  assert.equal(nodes.identifiers.attributes['aria-invalid'],undefined);
  assert.equal(nodes['results-content'].hidden,false);
  assert.equal(nodes['stat-total'].textContent,'27');
  // A CSV may exceed the old 4 MB source-file guard but its extracted ID list fits.
  const bigCsv = 'Identifier,Notes\nAAA-1234,"'+'x'.repeat(4_100_000)+'"';
  nodes['file-input'].files = [{ name:'batch.csv', size: bigCsv.length, text: async () => bigCsv }];
  nodes['file-input'].events.change();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(nodes.identifiers.value,'AAA-1234');
  assert.equal(nodes['stale-notice'].hidden,true);
  assert.equal(nodes['results-content'].hidden,true);
  assert.equal(nodes['empty-state'].hidden,false);
  assert.equal(nodes['file-status'].hidden,false);
  assert.equal(nodes['file-error'].hidden,true);
  assert.equal(nodes['file-input'].attributes['aria-invalid'],undefined);
  assert.equal(nodes['download-btn'].disabled,true);
  nodes['checker-form'].events.submit({ preventDefault() {} });
  assert.equal(nodes['stat-valid'].textContent,'1');
  assert.equal(nodes['copy-btn'].disabled,false);
  assert.equal(nodes['file-status'].hidden,true);
  // Source-file guard rejects large CSVs without reading or replacing the current list.
  let read = false;
  nodes['file-input'].files = [{ name:'oversized.csv', size: 20 * 1024 * 1024 + 1, text: async () => {read = true; return 'AAA-5678';} }];
  nodes['file-input'].events.change();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(read,false);
  assert.match(nodes['file-error'].textContent,/20 MiB/);
  assert.equal(nodes.identifiers.value,'AAA-1234');
  assert.equal(nodes['copy-btn'].disabled,false);

  // The new Stitch controls modify the real input and invalidate stale exports.
  nodes['duplicate-btn'].click();
  assert.equal(nodes['stat-total'].textContent,'6');
  assert.equal(nodes['stat-duplicates'].textContent,'3');
  assert.equal(nodes['validity-bar'].max,6);
  assert.equal(nodes['validity-bar'].value,4);
  assert.equal(nodes['check-status'].hidden,false);
  assert.equal(nodes['editor-gutter'].children.length,1);
  filters[2].click();
  nodes['json-btn'].click();
  const exported = JSON.parse(await downloaded.text());
  assert.equal(exported.length,2);
  assert.equal(exported[0].entity,'Company (likely)');
  assert.equal(exported[0].valid,false);
  assert.equal(exported[1].duplicateOf,5);
  nodes['dedupe-btn'].click();
  assert.equal(nodes['json-btn'].disabled,true);
  assert.equal(nodes['stale-notice'].hidden,false);
  assert.equal(nodes['check-status'].hidden,true);
  assert.equal(nodes.identifiers.value.split('\n').length,3);
  nodes['checker-form'].events.submit({ preventDefault() {} });
  assert.equal(nodes['stat-duplicates'].textContent,'0');

  nodes.identifiers.value = '  aaa-1234  \n u12345xx2025ptc123456 ';
  nodes['trim-btn'].click();
  assert.equal(nodes.identifiers.value,'aaa-1234\nu12345xx2025ptc123456');
  nodes['uppercase-btn'].click();
  assert.equal(nodes.identifiers.value,'AAA-1234\nU12345XX2025PTC123456');
  nodes['checker-form'].events.submit({ preventDefault() {} });
  assert.equal(nodes['stat-total'].textContent,'2');
  assert.equal(nodes['stat-valid'].textContent,'1');
  assert.equal(nodes['stat-invalid'].textContent,'1');
  nodes['edge-btn'].click();
  assert.equal(nodes['stat-invalid'].textContent,'7');
  nodes['clear-btn'].click();
  assert.equal(nodes.identifiers.value,'');
  assert.equal(nodes['empty-state'].hidden,false);
  assert.equal(nodes['json-btn'].disabled,true);
});
