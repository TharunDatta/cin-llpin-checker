import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeIdentifier, checkBatch, splitLines, toCsv, filterResults, entityLabel, importList, MAX_ENTRIES, MAX_INPUT_LENGTH, MAX_CSV_FILE_BYTES } from '../src/identifier.js';
import { STATES, TYPES } from '../src/codes.js';

const currentYear = 2026;
const decode = input => decodeIdentifier(input, { currentYear });
const good = 'L17110MH1973PLC019786';
test('decodes all six CIN segments', () => {
  const r = decode(good);
  assert.equal(r.valid, true);
  assert.deepEqual([r.entity, r.listing, r.industry, r.state, r.year, r.companyType, r.registration], ['Company','Listed','17110','Maharashtra',1973,'Public limited company','019786']);
});
test('unlisted provider CIN and lowercase, outer whitespace', () => {
  const r = decode('  u62013mh2023ptc411571  ');
  assert.equal(r.valid, true);
  assert.equal(r.id, 'U62013MH2023PTC411571');
  assert.equal(r.listing, 'Unlisted');
  assert.equal(r.companyType, 'Private limited company');
});
test('every supported type code produces its mapped label', () => {
  for (const [code,label] of Object.entries(TYPES)) {
    const r = decode('U12345DL2020' + code + '123456');
    assert.equal(r.valid,true,code);
    assert.equal(r.companyType,label,code);
  }
});
test('every supported state code produces its mapped label', () => {
  for (const [code,label] of Object.entries(STATES)) {
    const r = decode('U12345' + code + '2020PTC123456');
    assert.equal(r.valid,true,code);
    assert.equal(r.state,label,code);
  }
});
test('actual historic CIN from MCA list, including pre-1900 year', () => {
  assert.equal(decode('U74999RJ1857PLC000649').valid, true);
  assert.equal(decode('U22211PN1872PTC000006').state, 'Maharashtra');
});
test('legacy state aliases', () => {
  for (const [code,state] of [['OR','Odisha'],['OD','Odisha'],['TG','Telangana'],['TS','Telangana'],['UR','Uttarakhand'],['UK','Uttarakhand']]) {
    assert.equal(decode('U12345'+code+'2020PTC123456').state,state);
  }
});
test('LLPIN contains no CIN-derived fields', () => {
  const r = decode('aaa-1234');
  assert.equal(r.valid,true);
  assert.equal(r.entity, 'LLP');
  assert.equal(r.companyType, 'Limited liability partnership');
  assert.equal(r.year,null); assert.equal(r.state,null); assert.equal(r.listing,null);
});
test('missing LLP hyphen is diagnosed with correction', () => {
  const r = decode('AAA1234');
  assert.equal(r.valid,false);
  assert.match(r.errors[0].message,/AAA-1234/);
});
test('LLPIN validates letter series, separator and serial independently', () => {
  const r = decode('A11_12X4');
  assert.equal(r.valid,false);
  assert.deepEqual(r.errors.map(e=>e.field),['Letter series','Separator','Serial number']);
});
test('wrong length, extra characters and internal spaces fail', () => {
  for (const i of [good.slice(0,-1), good+'0', 'L17110 MH1973PLC019786', 'AAA-12345', 'AAA–1234']) assert.equal(decode(i).valid,false,i);
});
test('every CIN position reports an exact failure without suppressing other errors', () => {
  const r = decode('X12A45ZZ2099XYZ0000A1');
  assert.equal(r.valid,false);
  assert.deepEqual(r.errors.map(e=>e.field),['Listing status','Industry code','State code','Year','Company type','Registration number']);
});
test('future and implausibly old year fail; current year passes', () => {
  for (const year of ['2027','0000','1200']) assert.equal(decode('U12345MH'+year+'PTC123456').valid,false);
  assert.equal(decode('U12345MH2026PTC123456').valid,true);
});
test('preserves all leading zeros; no unsupported NIC existence claim', () => {
  const r=decode('U00000DL2020PTC000001');
  assert.equal(r.valid,true); assert.equal(r.industry,'00000'); assert.equal(r.registration,'000001');
});
test('rejects non-ASCII lookalike letters and digits', () => {
  for (const i of ['Ｌ17110MH1973PLC019786','U１２３４５MH2020PTC123456','ＡAA-1234','ßAA-1234']) assert.equal(decode(i).valid,false,i);
});
test('CRLF and blank lines preserve line positions and duplicates', () => {
  const r = checkBatch(good+'\r\n \r\nAAA-1234\r'+good+'\n', {currentYear});
  assert.deepEqual(r.results.map(r=>r.line),[1,3,4]);
  assert.deepEqual(r.summary,{total:3,unique:2,duplicates:1,valid:3,invalid:0,company:2,llp:1});
  assert.equal(splitLines('   \n\t').length,0);
});
test('empty and whitespace-only batch rejected', () => {
  for (const x of ['', '  \n  ']) assert.ok(checkBatch(x).error);
});
test('mixed batch validates independently', () => {
  const r=checkBatch(good+'\nAAA-1234\nBAD\nU12345XX2020PTC123456',{currentYear});
  assert.deepEqual(r.summary,{total:4,unique:4,duplicates:0,valid:2,invalid:2,company:1,llp:1});
});
test('10,000 entries accepted and limit overflow rejected without truncation', () => {
  const r=checkBatch(Array(MAX_ENTRIES).fill(good).join('\n'),{currentYear});
  assert.equal(r.results.length,10000); assert.equal(r.summary.valid,10000);
  assert.ok(checkBatch(Array(MAX_ENTRIES+1).fill(good).join('\n')).error);
  assert.ok(checkBatch('A'.repeat(MAX_INPUT_LENGTH+1)).error);
});
test('CSV contains results, errors and notes, escapes quotes and formula starters', () => {
  const rows=checkBatch(good+'\nAAA-1234\n=1+1\n"CIN"', {currentYear}).results;
  const csv=toCsv(rows);
  assert.match(csv,/"Valid format"/);
  assert.match(csv,/"Not applicable"/);
  assert.match(csv,/"'=1\+1"/);
  assert.match(csv,/"""CIN"""/);
  assert.match(csv,/Not a recognised CIN or LLPIN/);
});
test('FLC ambiguity and JK geographic limitation are exposed as notes', () => {
  assert.match(decode('U12345JK2020FLC123456').notes.join(' '),/FLC.*Ladakh/);
});

test('new ROC codes and Ladakh resolve to registration state', () => {
  for (const [code,state] of Object.entries({TZ:'Tamil Nadu', LH:'Ladakh', DC:'Delhi', UW:'Uttar Pradesh', MR:'Maharashtra', ME:'Maharashtra', WR:'West Bengal', UK:'Uttarakhand'})) {
    const r = decode('U12345'+code+'2010PTC123456');
    assert.equal(r.valid, true, code);
    assert.equal(r.state, state, code);
  }
});
test('real pre-2014 OPC can be converted; listed OPC is inconsistent', () => {
  const converted = decode('U72300MH2012OPC235010');
  assert.equal(converted.valid, true);
  assert.match(converted.notes.join(' '), /convert/);
  const listed = decode('L72300MH2020OPC235010');
  assert.equal(listed.valid, false);
  assert.match(listed.errors[0].message, /conflicts/);
  assert.deepEqual(listed.segments.filter(s=>s.invalid).map(s=>s.field), ['Listing status','Company type']);
});
test('all-zero serials are rejected by the documented plausibility policy', () => {
  assert.equal(decode('U12345DL2020PTC000000').valid,false);
  assert.equal(decode('AAA-0000').valid,false);
  assert.equal(decode('AAA-0001').valid,true);
});
test('unrelated short and long strings have no guessed entity', () => {
  for (const id of ['ABCDEFG','ABCDEFGH','12345678','L1','U0','2026-12-29T12:34:56Z','abcdefghijklmn2026','<img src=x onerror=alert(1)>','AAAAAAAAAAAAAAAAAAAAA']) {
    const r = decode(id);
    assert.equal(r.valid,false,id);
    assert.equal(r.entity,null,id);
    assert.deepEqual(r.normalization,[],id);
  }
});
test('adjacent identifier shapes are identified without validating them', () => {
  // Deliberately synthetic, non-issued placeholder shapes; never real tax or director IDs.
  for (const [id,type] of [['00ZZZZZ0000Z1ZZ','GSTIN'],['ZZZZZ0000Z','PAN'],['F00000','FCRN'],['00000000','DIN']]) {
    const r = decode(id);
    assert.equal(r.valid,false);
    assert.equal(r.entity,null);
    assert.match(r.detectedType,new RegExp(type));
    assert.match(r.errors[0].message,new RegExp(type));
  }
});
test('malformed LLPINs report the actual separator and full serial length', () => {
  const spaced = decode('AAA - 1234');
  assert.deepEqual(spaced.errors.map(e=>e.field),['Length','Separator']);
  const long = decode('AAA-12345');
  assert.deepEqual(long.errors.map(e=>e.field),['Length','Serial number']);
  assert.match(long.errors[1].message, /12345.*5 characters/);
  assert.doesNotMatch(long.errors[1].message, /Positions 5–8/);
  const huge = decode('AAA-'+'1'.repeat(10000));
  assert.ok(huge.errors[1].message.length < 200);
});
test('common invisible copy-paste marks are stripped but ordinary internal spaces are not', () => {
  const r = decode('l17110\u200BMH1973PLC019786\u2060');
  assert.equal(r.valid,true);
  assert.equal(r.id,good);
  assert.deepEqual(r.normalization,['Uppercased','Invisible characters removed']);
  assert.equal(decode('L17110 MH1973PLC019786').valid,false);
  assert.equal(splitLines('\u200B\n\uFEFF\n'+good).length,1);
});
test('aligned CIN error segments correspond exactly to the decoder errors', () => {
  const r = decode('U12345XX2020PTC123456');
  assert.equal(r.segments.map(s=>s.text).join(''),r.id);
  assert.deepEqual(r.segments.filter(s=>s.invalid).map(s=>s.field),['State code']);
  assert.deepEqual(decode(good+'1').segments,[]);
});
test('duplicates preserve original line numbers and normalized IDs', () => {
  const r = checkBatch(good+'\n\n '+good.toLowerCase()+'\u200B\nAAA-1234\nAAA-1234');
  assert.deepEqual(r.results.map(x=>x.duplicateOf),[null,1,null,4]);
  assert.equal(r.summary.duplicates,2);
  assert.equal(r.summary.unique,2);
  assert.equal(filterResults(r.results,{filter:'duplicates'}).length,2);
});
test('search disambiguates listed from unlisted, line numbers and errors', () => {
  const rows = checkBatch(good+'\nU62013MH2023PTC411571\nBAD\n\nU12345XX2020PTC123456').results;
  assert.deepEqual(filterResults(rows,{query:'listed'}).map(r=>r.line),[1]);
  assert.deepEqual(filterResults(rows,{query:'unlisted'}).map(r=>r.line),[2,5]);
  assert.deepEqual(filterResults(rows,{query:'Line 5'}).map(r=>r.line),[5]);
  assert.deepEqual(filterResults(rows,{filter:'invalid',query:'unknown state'}).map(r=>r.line),[5]);
  const csv = toCsv(filterResults(rows,{filter:'invalid',query:'unknown state'}));
  assert.match(csv,/Company \(likely\)/);
  assert.doesNotMatch(csv,/L17110MH1973PLC019786/);
});
test('CSV entity column matches UI and does not promote guessed entities', () => {
  const rows = checkBatch('00ZZZZZ0000Z1ZZ\nAB1-1234\nU12345XX2020PTC123456\n'+good).results;
  assert.deepEqual(rows.map(entityLabel),['Not identified','LLP (likely)','Company (likely)','Company']);
  const csv = toCsv(rows);
  assert.match(csv,/"Not identified"/);
  assert.match(csv,/"LLP \(likely\)"/);
  assert.match(csv,/"Company \(likely\)"/);
  assert.match(toCsv(checkBatch('\u200B=1+1').results),/"'\u200B=1\+1"/);
});
test('file imports plain text, BOM, headers and quoted CSV columns', () => {
  assert.equal(importList('\uFEFF'+good+'\r\nAAA-1234','a.txt'),good+'\r\nAAA-1234');
  assert.equal(importList('CIN,Name\r\n"'+good+'","Example, Ltd"\r\nAAA-1234,"A ""name"""','a.csv'),good+'\nAAA-1234');
  assert.equal(importList('Identifier\n'+good+'\nAAA-1234','a.csv'),good+'\nAAA-1234');
  assert.equal(importList('"'+good+'"\n"AAA-1234"','a.csv'),good+'\nAAA-1234');
});
test('ambiguous, malformed, oversized and unsupported imports fail explicitly', () => {
  for (const [text,file] of [['NAME,VALUE\nA,B','x.csv'],['CIN,LLPIN\nA,B','x.csv'],['"unclosed','x.csv'],['CIN\n"two\nlines"','x.csv'],[' ','x.txt'],[good,'x.xlsx'],[Array(MAX_ENTRIES+1).fill(good).join('\n'),'x.txt'],['X'.repeat(MAX_INPUT_LENGTH+1),'x.txt']]) {
    assert.throws(()=>importList(text,file));
  }
});

test('internal separators preserve CIN diagnostics without silently correcting input', () => {
  for (const input of [
    'L17110 MH1973PLC019786',
    'L99999 MH1964 PLC 013018',
    'L17-110MH1973PLC019786',
    'L17110\tMH1973PLC019786',
    'L17110-MH-1973-PLC-019786',
    'L17110\u00A0MH1973PLC019786'
  ]) {
    const r = decode(input);
    assert.equal(r.valid, false, input);
    assert.equal(r.entity, 'Company', input);
    assert.equal(r.id, input, 'Internal separators must remain in the identifier');
    assert.deepEqual(r.errors.map(e => e.field), ['Length', 'Characters'], input);
    assert.match(r.errors[1].message, /internal spaces or punctuation/);
    assert.deepEqual(r.segments, [], 'Do not highlight shifted positions');
  }
});

test('every CIN boundary diagnoses an inserted space or separator', () => {
  for (const separator of [' ', '\t', '\u00A0', '-', '_', '–', '—']) {
    for (let position = 1; position < good.length; position++) {
      const input = good.slice(0, position) + separator + good.slice(position);
      const result = decode(input);
      assert.equal(result.valid, false, input);
      assert.equal(result.entity, 'Company', input);
      assert.equal(result.id, input);
      assert.deepEqual(result.errors.map(e => e.field), ['Length', 'Characters'], input);
    }
  }
});

test('LLPIN guessing requires a plausible letter series and one serial part', () => {
  for (const input of ['123-456-7890', 'ABC-DEF-GHI-JKL', 'PRE_FIX_TEST', '123-4567', 'ABCDEFGH', 'ABC-DEF', 'ABC-1-2', 'PRE_FIX9999_TEST']) {
    const r = decode(input);
    assert.equal(r.valid, false, input);
    assert.equal(r.entity, null, input);
    assert.deepEqual(r.errors.map(e => e.field), ['Format'], input);
  }
  for (const input of ['AAA-12345', 'AAA - 1234', 'A11_12X4', 'AB-1234', 'ABCD-1234', 'AAA-', 'AAA-12!4', 'AAA-12 34']) {
    const r = decode(input);
    assert.equal(r.valid, false, input);
    assert.equal(r.entity, 'LLP', input);
    assert.notEqual(r.errors[0].field, 'Format', input);
  }
  assert.equal(decode('AAA-1234').valid, true);
  assert.equal(decode('L17110MH1973PLC019786').valid, true);
});

test('large multi-column CSV uses extracted identifier limits, not the whole CSV text', () => {
  const ids = Array.from({length:5000}, (_, i) => 'U12345MH2020PTC' + String(i+1).padStart(6, '0'));
  const csv = 'Company name,CIN,Address,Notes\r\n' + ids.map((id, i) => '"Example, Ltd",'+id+',"Building '+i+'\n'+ 'x'.repeat(900)+'","Quoted ""note"""').join('\r\n');
  assert.ok(csv.length > MAX_INPUT_LENGTH * 4);
  assert.equal(importList(csv, 'registry.csv'), ids.join('\n'));
  const checked = checkBatch(importList(csv,'registry.csv'),{currentYear});
  assert.equal(checked.summary.valid,5000);
  assert.equal(checked.summary.unique,5000);
});

test('CSV still rejects an extracted identifier list exceeding the checker limits', () => {
  assert.throws(() => importList('X'.repeat(MAX_CSV_FILE_BYTES+1),'oversized.csv'), /20 MiB/);
  assert.throws(() => importList('CIN,Name\n'+ 'X'.repeat(MAX_INPUT_LENGTH+1)+',Company', 'large.csv'), /identifier.*1,000,000/i);
  assert.throws(() => importList('CIN,Name\n'+Array(MAX_ENTRIES+1).fill(good+',Company').join('\n'),'many.csv'), /10,000/);
});

test('line-number search accepts compact and spaced forms', () => {
  const rows = checkBatch(Array(6).fill(good).join('\n')).results;
  for(const query of ['line5', 'LINE 5', 'Line   5', 'line\t5', '5']) {
    assert.deepEqual(filterResults(rows,{query}).map(r=>r.line),[5],query);
  }
  assert.deepEqual(filterResults(rows,{query:'line50'}),[]);
});

test('21-character CIN candidates with an internal separator are not sliced into shifted fields', () => {
  const shortened = good.slice(0, -1);
  const separatorVariations = [' ', '\t', '\u00A0', '-', '_', '–', '—'].flatMap(separator =>
    Array.from({ length: shortened.length - 1 }, (_, index) => {
      const position = index + 1;
      return shortened.slice(0, position) + separator + shortened.slice(position);
    })
  );
  for (const input of [
    ...separatorVariations,
    'L17110 MH1973PLC01978',
    'L17-110MH1973PLC01978',
    'L17110MH1973 PLC01978',
    'L17110MH1973PLC0197_8',
    'L17110\tMH1973PLC01978'
  ]) {
    assert.equal(input.length, 21, input);
    const r = decode(input);
    assert.equal(r.entity, 'Company', input);
    assert.equal(r.valid, false, input);
    assert.deepEqual(r.errors.map(e => e.field), ['Length', 'Characters'], input);
    assert.match(r.errors[0].message, /20.*21 total/, input);
    assert.match(r.errors[1].message, /internal spaces or punctuation/, input);
    assert.deepEqual(r.segments, [], input);
    assert.equal(r.state, null, input);
    assert.equal(r.year, null, input);
    assert.equal(r.companyType, null, input);
    assert.equal(r.id, input, 'Do not repair input');
  }
});

test('CIN-shaped prefixes alone do not identify unrelated invoice and reference strings', () => {
  for (const input of [
    'A12345BC2026-INVOICE-XYZ',
    'A12345BC2026INVOICE',
    'A12345BC2026-INVOICE',
    'L12345MH2026-INVOICE-XYZ',
    'L12345MH2026-INVOICE-123',
    'L12345MH2026-PURCHASE-4567',
    'A12345BC2026-' + 'X'.repeat(1000),
    'A123BC123DEF1'
  ]) {
    const r = decode(input);
    assert.equal(r.entity, null, input);
    assert.equal(r.valid, false, input);
    assert.deepEqual(r.errors.map(e => e.field), ['Format'], input);
  }
});

test('tightened CIN recognition retains truncated and structurally damaged CINs', () => {
  for (const input of [
    'L17110MH1973',
    'L17110MH1973P',
    'L17110MH1973PLC',
    'L17110MH1973PLC0',
    'L17110MH1973PLC01978',
    'L17110MH1973PLC019786ABC'
  ]) {
    const r = decode(input);
    assert.equal(r.entity, 'Company', input);
    assert.equal(r.valid, false, input);
    assert.deepEqual(r.errors.map(e => e.field), ['Length'], input);
  }
  const badSerial = decode('L17110MH1973PLCABCDEF');
  assert.equal(badSerial.entity, 'Company');
  assert.deepEqual(badSerial.errors.map(e => e.field), ['Registration number']);
  assert.equal(decode(good).valid, true);
  assert.equal(decode('AAA-1234').valid, true);
});
