import { checkBatch, splitLines, toCsv, entityLabel, filterResults, importList, EXAMPLES, MAX_ENTRIES, MAX_INPUT_LENGTH, MAX_CSV_FILE_BYTES } from './identifier.js';

const $ = id => document.getElementById(id);
const input = $('identifiers');
const form = $('checker-form');
const resultBody = $('result-body');
const search = $('result-search');
const pageSize = $('page-size');
let results = [];
let checkedText = null;
let filter = 'all';
let page = 1;

const el = (tag, text, classes) => {
  const node = document.createElement(tag);
  if (classes) node.className = classes;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
};
const number = n => n.toLocaleString('en-IN');
const plural = (n, singular, multiple = singular + 's') => n === 1 ? singular : multiple;
const shortId = id => id.length <= 28 ? id : id.slice(0, 21) + '…' + id.slice(-6);
const fileInput = $('file-input');
const gutter = $('editor-gutter');
const presets = {
  'example-btn': EXAMPLES,
  'edge-btn': ['L17110 MH1973PLC019786', 'AAA1234', 'AAA-0000', 'U12345XX2025PTC123456', 'L12345MH2020OPC123456', '<b>not an identifier</b>', '12345678'].join('\n'),
  'duplicate-btn': ['L17110MH1973PLC019786', 'AAA-1234', '  l17110mh1973plc019786  ', 'AAA-1234', 'U12345XX2025PTC123456', 'U12345XX2025PTC123456'].join('\n')
};

function syncGutterScroll() {
  gutter.scrollTop = input.scrollTop;
}

// The gutter follows physical line numbers, including blank lines. Status
// indicators are only painted for the exact list that was checked.
function renderGutter() {
  if (input.value.length > MAX_INPUT_LENGTH) {
    gutter.textContent = '—';
    return;
  }
  const count = input.value.split(/\r\n|\n|\r/).length;
  if (count > 12000) {
    gutter.textContent = '—';
    return;
  }
  const lineCount = Math.max(12, count);
  if (input.value !== checkedText) {
    gutter.textContent = Array.from({ length: lineCount }, (_, i) => String(i + 1) + '  ').join('\n');
  } else {
    const byLine = new Map(results.map(result => [result.line, result]));
    const fragment = document.createDocumentFragment();
    for (let i = 1; i <= lineCount; i++) {
      const result = byLine.get(i);
      const line = el('span', String(i), 'gutter-line');
      const state = result ? !result.valid ? 'invalid' : result.duplicateOf !== null ? 'duplicate' : 'valid' : '';
      line.append(el('span', result ? '●' : ' ', 'gutter-dot ' + state));
      fragment.append(line);
    }
    gutter.replaceChildren(fragment);
  }
  syncGutterScroll();
}
function updatePresetSelection() {
  for (const [id, text] of Object.entries(presets)) {
    const button = $(id);
    const active = input.value === text;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
}
function showTransformStatus(message) {
  $('transform-status').textContent = message;
  $('transform-status').hidden = false;
}
function transformText(kind) {
  clearFileFeedback();
  $('transform-status').hidden = true;
  if (!input.value.trim()) {
    showTransformStatus('Enter a list first.');
    input.focus();
    return;
  }
  if (input.value.length > MAX_INPUT_LENGTH) {
    showTransformStatus('Input is too large. Split it before transforming.');
    return;
  }
  const lines = input.value.split(/\r\n|\n|\r/);
  let next;
  let message;
  if (kind === 'trim') {
    next = lines.map(line => line.trim()).join('\n');
    message = 'Trimmed surrounding whitespace.';
  } else if (kind === 'uppercase') {
    next = input.value.replace(/[a-z]/g, char => char.toUpperCase());
    message = 'Converted ASCII letters to uppercase.';
  } else {
    const batch = checkBatch(input.value);
    if (batch.error) {
      showTransformStatus(batch.error);
      return;
    }
    const duplicates = new Set(batch.results.filter(result => result.duplicateOf !== null).map(result => result.line));
    if (!duplicates.size) {
      showTransformStatus('No duplicate entries to remove.');
      return;
    }
    next = lines.filter((_, index) => !duplicates.has(index + 1)).join('\n');
    message = 'Removed ' + number(duplicates.size) + ' repeated ' + plural(duplicates.size, 'row') + '; kept the first occurrence.';
  }
  if (next === input.value) {
    showTransformStatus('No changes needed.');
    return;
  }
  input.value = next;
  updateCount();
  showTransformStatus(message + ' Check again to update results.');
}

function clearFileFeedback() {
  $('file-status').hidden = true;
  $('file-error').hidden = true;
  fileInput.removeAttribute('aria-invalid');
}

function showFileError(message) {
  clearFileFeedback();
  $('file-error').textContent = message;
  $('file-error').hidden = false;
  fileInput.setAttribute('aria-invalid', 'true');
}
function setExportAvailability(rows = matches()) {
  const disabled = input.value !== checkedText || rows.length === 0;
  $('download-btn').disabled = disabled;
  $('copy-btn').disabled = disabled;
  $('json-btn').disabled = disabled;
}

function updateCount() {
  const oversized = input.value.length > MAX_INPUT_LENGTH;
  const count = oversized ? null : splitLines(input.value).length;
  $('entry-count').textContent = oversized ? 'Input too large' : number(count) + ' ' + plural(count, 'entry', 'entries');
  $('entry-count').classList.toggle('over-limit', oversized || count > MAX_ENTRIES);
  if (checkedText !== null) {
    const changed = input.value !== checkedText;
    $('stale-notice').hidden = !changed;
    setExportAvailability();
  }
  $('input-error').hidden = true;
  input.removeAttribute('aria-invalid');
  $('check-status').hidden = input.value !== checkedText || !results.length;
  renderGutter();
  updatePresetSelection();
}

function resetFilters() {
  filter = 'all';
  search.value = '';
  page = 1;
  document.querySelectorAll('[data-filter]').forEach(button => {
    const selected = button.dataset.filter === filter;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}

function resetResults() {
  results = [];
  checkedText = null;
  resetFilters();
  $('results-content').hidden = true;
  $('empty-state').hidden = false;
  $('stale-notice').hidden = true;
  setExportAvailability([]);
  $('results-subtitle').textContent = 'Your decoded identifiers will appear here.';
  resultBody.replaceChildren();
  $('announcement').textContent = '';
  $('check-status').hidden = true;
  renderGutter();
}

function setSummary(summary) {
  $('stat-total').textContent = number(summary.total);
  $('stat-valid').textContent = number(summary.valid);
  $('stat-invalid').textContent = number(summary.invalid);
  $('stat-duplicates').textContent = number(summary.duplicates);
  $('stat-cin').textContent = number(summary.company);
  $('stat-llpin').textContent = number(summary.llp);
  $('validity-bar').max = summary.total;
  $('validity-bar').value = summary.valid;
  $('validity-bar').setAttribute('aria-label', number(summary.valid) + ' valid out of ' + number(summary.total) + ' rows');
  $('check-status').textContent = '✓ ' + number(summary.total) + ' checked';
  $('check-status').hidden = false;
  const counts = { all: ['All', summary.total], valid: ['Valid', summary.valid], invalid: ['Invalid', summary.invalid], duplicates: ['Duplicates', summary.duplicates] };
  document.querySelectorAll('[data-filter]').forEach(button => {
    const [label, count] = counts[button.dataset.filter];
    button.textContent = label + ' (' + number(count) + ')';
  });
  $('results-subtitle').textContent = number(summary.total) + ' ' + plural(summary.total, 'row') + ' checked. Format only; registration not verified.';
  $('duplicate-summary').textContent = number(summary.unique) + ' unique ' + plural(summary.unique, 'entry', 'entries') + ' · ' + number(summary.duplicates) + ' repeated ' + plural(summary.duplicates, 'row') + ' (retained in results)';
  $('announcement').textContent = number(summary.total) + ' checked. ' + number(summary.valid) + ' valid formats, ' + number(summary.invalid) + ' invalid formats.';
}

function runCheck() {
  clearFileFeedback();
  $('transform-status').hidden = true;
  const batch = checkBatch(input.value);
  if (batch.error) {
    resetResults();
    $('input-error').textContent = batch.error;
    $('input-error').hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  $('input-error').hidden = true;
  input.removeAttribute('aria-invalid');
  checkedText = input.value;
  results = batch.results;
  resetFilters();
  setSummary(batch.summary);
  $('empty-state').hidden = true;
  $('results-content').hidden = false;
  $('stale-notice').hidden = true;
  renderRows();
  renderGutter();
  const heading = $('results-title');
  heading.focus({ preventScroll: true });
  heading.scrollIntoView({ block: 'start', behavior: 'auto' });
}

function cell(label, value, code, missing = '—') {
  const td = el('td');
  td.dataset.label = label;
  td.append(el('span', value ?? missing, value == null ? 'cell-na' : ''));
  if (code) td.append(el('span', code, 'cell-code'));
  return td;
}

function renderResult(result) {
  const row = el('tr', null, 'data-row');
  const detail = result.errors.length > 0 || result.notes.length > 0;
  row.classList.toggle('has-detail', detail);
  const idCell = el('td');
  idCell.dataset.label = 'Identifier';
  const id = el('span', null, 'result-id');
  if (result.segments.length) {
    for (const [index, segment] of result.segments.entries()) {
      const part = el('span', segment.text, 'id-segment s' + (index + 1) + (segment.invalid ? ' segment-error' : ''));
      if (segment.invalid) part.title = segment.field + ': invalid';
      id.append(part);
    }
  } else id.textContent = shortId(result.id);
  if (result.id.length <= 256 && !result.segments.length) id.title = result.id;
  idCell.append(id, el('span', 'Line ' + result.line + (result.normalization.length ? ' · ' + result.normalization.join(' · ') : ''), 'line-number'));
  if (result.duplicateOf !== null) idCell.append(el('span', 'Duplicate of line ' + result.duplicateOf, 'duplicate-label'));
  if (result.valid && result.entity === 'Company') {
    idCell.append(el('span', 'NIC ' + result.industry + ' · ROC ' + result.registration, 'cell-code'));
  }
  const status = el('td');
  status.dataset.label = 'Format';
  status.append(el('span', result.valid ? 'Valid' : 'Invalid', 'status-pill ' + (result.valid ? 'valid' : 'invalid')));
  row.append(idCell, status, cell('Entity', result.entity ? entityLabel(result) : null, null, 'Not identified'),
    cell('Listing', result.listing, null, result.valid && result.entity === 'LLP' ? 'Not applicable' : '—'),
    cell('State', result.state, result.stateCode, result.valid && result.entity === 'LLP' ? 'Not encoded' : '—'),
    cell('Year', result.year, null, result.valid && result.entity === 'LLP' ? 'Not encoded' : '—'),
    cell('Company type', result.companyType, result.typeCode));
  if (!detail) return [row];

  const detailRow = el('tr', null, 'detail-row');
  const detailCell = el('td');
  detailCell.colSpan = 7;
  const box = el('div', null, 'detail-box' + (!result.errors.length ? ' notes-only' : ''));
  if (result.errors.length) {
    box.append(el('strong', plural(result.errors.length, 'Issue') + ' on line ' + result.line));
    const list = el('ul');
    result.errors.forEach(error => list.append(el('li', error.message)));
    box.append(list);
  }
  for (const note of result.notes) box.append(el('p', note, result.errors.length ? 'notes' : ''));
  detailCell.append(box);
  detailRow.append(detailCell);
  return [row, detailRow];
}

function matches() {
  return filterResults(results, { filter, query: search.value });
}

function renderRows() {
  const rows = matches();
  const size = Number(pageSize.value);
  const lastPage = Math.max(1, Math.ceil(rows.length / size));
  page = Math.min(lastPage, Math.max(1, page));
  const start = (page - 1) * size;
  const stop = Math.min(start + size, rows.length);
  const fragment = document.createDocumentFragment();
  rows.slice(start, stop).forEach(result => fragment.append(...renderResult(result)));
  resultBody.replaceChildren(fragment);
  $('result-range').textContent = rows.length
    ? 'Showing ' + number(start + 1) + '–' + number(stop) + ' of ' + number(rows.length)
    : '0 results';
  $('no-matches').hidden = rows.length !== 0;
  $('page-indicator').textContent = 'Page ' + number(page) + ' of ' + number(lastPage);
  $('prev-page').disabled = page === 1;
  $('next-page').disabled = page >= lastPage;
  setExportAvailability(rows);
  $('export-status').textContent = rows.length ? 'Copy, CSV and JSON include all ' + number(rows.length) + ' matching ' + plural(rows.length, 'row') + ', across pages.' : '';
}

form.addEventListener('submit', event => {
  event.preventDefault();
  runCheck();
});
input.addEventListener('input', () => { clearFileFeedback(); $('transform-status').hidden = true; updateCount(); });
input.addEventListener('scroll', syncGutterScroll);
input.addEventListener('keydown', event => {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
    event.preventDefault();
    runCheck();
  }
});
for (const [id, text] of Object.entries(presets)) {
  $(id).addEventListener('click', () => {
    if (input.value.trim() && input.value !== text && !Object.values(presets).includes(input.value) && !window.confirm('Replace your current list with this sample?')) return;
    clearFileFeedback();
    input.value = text;
    updateCount();
    runCheck();
  });
}
$('trim-btn').addEventListener('click', () => transformText('trim'));
$('uppercase-btn').addEventListener('click', () => transformText('uppercase'));
$('dedupe-btn').addEventListener('click', () => transformText('dedupe'));
$('clear-btn').addEventListener('click', () => {
  clearFileFeedback();
  input.value = '';
  $('transform-status').hidden = true;
  resetResults();
  updateCount();
  input.focus();
});
document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
  filter = button.dataset.filter;
  page = 1;
  document.querySelectorAll('[data-filter]').forEach(btn => {
    const active = btn === button;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  renderRows();
}));
search.addEventListener('input', () => { page = 1; renderRows(); });
pageSize.addEventListener('change', () => { page = 1; renderRows(); });
function changePage(delta) {
  page += delta;
  renderRows();
  $('results-toolbar').focus({ preventScroll: true });
  $('results-toolbar').scrollIntoView({ block: 'start', behavior: 'auto' });
}
$('prev-page').addEventListener('click', () => changePage(-1));
$('next-page').addEventListener('click', () => changePage(1));
function downloadResults(kind) {
  const rows = matches();
  if (!rows.length || input.value !== checkedText) return;
  const json = kind === 'json';
  const blob = json
    ? new Blob([JSON.stringify(rows.map(result => ({ ...result, entity: entityLabel(result) })), null, 2)], { type: 'application/json' })
    : new Blob(['\uFEFF', toCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const anchor = el('a');
  anchor.href = href;
  anchor.download = 'cin-check-results.' + kind;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
  $('export-status').textContent = kind.toUpperCase() + ' prepared for ' + number(rows.length) + ' matching rows.';
}
$('download-btn').addEventListener('click', () => downloadResults('csv'));
$('json-btn').addEventListener('click', () => downloadResults('json'));

$('copy-btn').addEventListener('click', async () => {
  const rows = matches();
  if (!rows.length || input.value !== checkedText) return;
  const text = toCsv(rows);
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(text);
    $('export-status').textContent = 'Copied ' + number(rows.length) + ' matching rows as CSV.';
  } catch {
    const temporary = el('textarea');
    temporary.className = 'clipboard-buffer';
    temporary.value = text;
    temporary.setAttribute('readonly', '');
    document.body.append(temporary);
    temporary.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch {}
    temporary.remove();
    $('copy-btn').focus({ preventScroll: true });
    $('export-status').textContent = copied ? 'Copied ' + number(rows.length) + ' matching rows as CSV.' : 'Clipboard unavailable. Use Export CSV instead.';
  }
});

async function loadFile(file) {
  if (!file) return;
  const initial = input.value;
  try {
    if (!/\.(csv|txt)$/i.test(file.name)) throw new Error('Choose a .csv or .txt file.');
    const csv = /\.csv$/i.test(file.name);
    if (csv && file.size > MAX_CSV_FILE_BYTES) throw new Error('CSV source exceeds the 20 MiB file limit. Split it into smaller files.');
    if (!csv && file.size > MAX_INPUT_LENGTH * 4) throw new Error('Text file is too large. Split the list into smaller files.');
    const list = importList(await file.text(), file.name);
    if (input.value !== initial) throw new Error('The input changed while reading the file. Import again to replace it.');
    if (input.value.trim() && !window.confirm('Replace your current list with the imported file?')) return;
    // The user has agreed to replace the list; previous results no longer apply.
    resetResults();
    clearFileFeedback();
    $('transform-status').hidden = true;
    input.value = list;
    updateCount();
    $('file-status').textContent = number(splitLines(list).length) + ' entries imported. Select Check identifiers to validate them.';
    $('file-status').hidden = false;
    input.focus();
  } catch (error) {
    showFileError(error.message || 'Unable to read that file.');
  }
}

$('import-btn').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  loadFile(fileInput.files[0]);
  fileInput.value = '';
});
const editor = $('editor');
for (const dropTarget of [editor, $('import-btn')]) {
dropTarget.addEventListener('dragover', event => {
  if (!Array.from(event.dataTransfer.types).includes('Files')) return;
  event.preventDefault();
  dropTarget.classList.add('drag-active');
});
dropTarget.addEventListener('dragleave', event => {
  if (!dropTarget.contains(event.relatedTarget)) dropTarget.classList.remove('drag-active');
});
dropTarget.addEventListener('drop', event => {
  dropTarget.classList.remove('drag-active');
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  if (event.dataTransfer.files.length !== 1) {
    showFileError('Import one file at a time.');
    return;
  }
  loadFile(event.dataTransfer.files[0]);
});
}

const tabs = [$('cin-tab'), $('llp-tab')];
function activateTab(tab) {
  tabs.forEach(item => {
    const selected = tab === item;
    item.classList.toggle('active', selected);
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    $(item.getAttribute('aria-controls')).hidden = !selected;
  });
}
tabs.forEach(tab => {
  tab.addEventListener('click', () => activateTab(tab));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const target = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs[1] : tabs.find(t => t !== tab);
    activateTab(target);
    target.focus();
  });
});

updateCount();
