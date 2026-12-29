import { STATES, TYPES } from './codes.js';

export const MAX_ENTRIES = 10000;
export const MAX_INPUT_LENGTH = 1000000;
// Independent source-file limit: CSVs may contain much more than their identifier column.
export const MAX_CSV_FILE_BYTES = 20 * 1024 * 1024;
export const MIN_YEAR = 1850;
export const EXAMPLES = [
  'L17110MH1973PLC019786',
  'U62013MH2023PTC411571',
  'U74140TG2020OPC123456',
  'AAA-1234',
  'U12345XX2025PTC123456',
  'AB1-1234'
].join('\n');

const invisibles = /[\u200B-\u200D\u2060\uFEFF]/g;
const clean = value => value.replace(invisibles, '').trim();
const normalize = value => clean(value).replace(/[a-z]/g, c => c.toUpperCase());
const issue = (field, message) => ({ field, message });
const token = value => value === '' ? '(empty)' : '"' + (value.length > 35 ? value.slice(0, 30) + '…' : value) + '"';
const known = (map, key) => Object.hasOwn(map, key);

export function splitLines(text) {
  return text.split(/\r\n|\n|\r/).flatMap((raw, index) =>
    clean(raw) ? [{ raw, line: index + 1 }] : []);
}

// A shape match is not identity verification for any of these other identifiers.
function adjacentId(id) {
  if (/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(id)) return 'GSTIN';
  if (/^[A-Z]{5}\d{4}[A-Z]$/.test(id)) return 'PAN';
  if (/^F\d{5}$/.test(id)) return 'FCRN';
  if (/^\d{8}$/.test(id)) return 'DIN (or another eight-digit number)';
  return null;
}

const cinFields = [
  ['Listing status', 0, 1, /^[LU]$/],
  ['Industry code', 1, 6, /^\d{5}$/],
  ['State code', 6, 8, /^[A-Z]{2}$/],
  ['Year', 8, 12, /^\d{4}$/],
  ['Company type', 12, 15, /^[A-Z]{3}$/],
  ['Registration number', 15, 21, /^\d{6}$/]
];

// Candidate recognition is separate from validation. Removing layout punctuation
// for recognition does NOT change the identifier or make invalid input valid.
function looksLikeCinShape(id) {
  if (id.length < 12) return false;
  // Recognize a clearly truncated CIN, but never accept an arbitrary suffix
  // just because its first twelve characters resemble a CIN.
  if (/^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{0,3}$/.test(id)) return true;
  if (/^[A-Z]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{1,2}$/.test(id)) return true;
  if (/^[A-Z]\d{3,7}[A-Z]{1,3}\d{3,5}[A-Z]{2,4}\d{3,8}$/.test(id)) return true;
  if (id.length < 19 || id.length > 24) return false;
  const score = cinFields.filter(([, start, end, pattern]) => pattern.test(id.slice(start, end))).length;
  // A prefix alone can already score three or four fields. Require evidence
  // from the type/registration end too, so invoice/reference suffixes do not
  // inherit the company classification. Known types at the correct length
  // still get specific diagnostics even when the entire serial is damaged.
  const serial = id.slice(15);
  const digits = (serial.match(/\d/g) ?? []).length;
  const hasSerialEvidence = /^\d{4}/.test(serial) ||
    (serial.length <= 8 && digits >= 4 && digits > serial.length / 2);
  const hasKnownType = id.length === 21 && known(TYPES, id.slice(12, 15));
  return score >= 3 && (hasSerialEvidence || hasKnownType) && /[A-Z]/.test(id) && /\d/.test(id);
}
function looksLikeCin(id) {
  if (looksLikeCinShape(id)) return true;
  const compact = id.replace(/[\s\-–—_]/g, '');
  return compact !== id && looksLikeCinShape(compact);
}
const llpParts = id => /^([A-Z0-9]{2,4})(\s*[-–—_]\s*)([\s\S]*)$/.exec(id);
function looksLikeLlp(id) {
  if (/^[A-Z]{3}\d{3,5}$/.test(id)) return true;
  const parts = llpParts(id);
  if (!parts) return false;
  const [, letters, , serial] = parts;
  if (!/[A-Z]/.test(letters)) return false;
  // A single numeric serial is strong evidence even when too long. A damaged
  // serial needs digits and must be close to the expected four characters.
  if (/^\d+$/.test(serial)) return true;
  if (serial === '') return /^[A-Z]{3}$/.test(letters);
  return serial.length <= 6 && /\d/.test(serial) && !/[-–—_]/.test(serial);
}

export function decodeIdentifier(raw, { line = 1, currentYear = new Date().getFullYear() } = {}) {
  const id = normalize(raw);
  const errors = [];
  const result = {
    raw, id, line, valid: false, entity: null, listing: null, state: null,
    stateCode: null, year: null, companyType: null, typeCode: null,
    industry: null, registration: null, errors, notes: [], segments: [],
    detectedType: null, duplicateOf: null, normalization: []
  };
  if (!id) {
    errors.push(issue('Identifier', 'Enter a CIN or LLPIN.'));
    return result;
  }

  const adjacent = adjacentId(id);
  if (adjacent) {
    result.detectedType = adjacent;
    errors.push(issue('Format', 'Looks like a ' + adjacent + ', not a CIN or LLPIN. Paste the company CIN or LLPIN instead.'));
    return result;
  }

  const cinLike = looksLikeCin(id);
  const llpLike = !cinLike && looksLikeLlp(id);

  if (cinLike) {
    result.entity = 'Company';
    const invalidCharacters = /[^A-Z0-9]/.test(id);
    if (id.length !== 21 || invalidCharacters) {
      if (id.length !== 21) {
        errors.push(issue('Length', 'CIN must contain exactly 21 characters; found ' + id.length + '.'));
      } else {
        const alphanumericCount = id.replace(/[^A-Z0-9]/g, '').length;
        errors.push(issue('Length', 'CIN must contain 21 ASCII letters or digits; found ' + alphanumericCount + ' (' + id.length + ' total characters).'));
      }
      if (invalidCharacters) errors.push(issue('Characters', 'CIN can contain only letters A–Z and digits 0–9, without internal spaces or punctuation.'));
    } else {
      const [listing, industry, state, year, type, reg] = cinFields.map(([, a, b]) => id.slice(a, b));
      if (listing === 'L' || listing === 'U') result.listing = listing === 'L' ? 'Listed' : 'Unlisted';
      else errors.push(issue('Listing status', 'Position 1 must be L (listed) or U (unlisted); found ' + token(listing) + '.'));

      if (/^[0-9]{5}$/.test(industry)) result.industry = industry;
      else errors.push(issue('Industry code', 'Positions 2–6 must be five digits; found ' + token(industry) + '.'));

      if (!/^[A-Z]{2}$/.test(state)) errors.push(issue('State code', 'Positions 7–8 must be two letters; found ' + token(state) + '.'));
      else if (!known(STATES, state)) errors.push(issue('State code', 'Unknown state code ' + token(state) + ' at positions 7–8.'));
      else { result.state = STATES[state]; result.stateCode = state; }

      if (!/^[0-9]{4}$/.test(year)) errors.push(issue('Year', 'Positions 9–12 must be a four-digit incorporation year; found ' + token(year) + '.'));
      else if (+year < MIN_YEAR || +year > currentYear) {
        errors.push(issue('Year', 'Incorporation year ' + year + ' is outside the supported range ' + MIN_YEAR + '–' + currentYear + '.'));
      } else result.year = +year;

      if (!/^[A-Z]{3}$/.test(type)) errors.push(issue('Company type', 'Positions 13–15 must be three letters; found ' + token(type) + '.'));
      else if (!known(TYPES, type)) errors.push(issue('Company type', 'Unknown company type code ' + token(type) + ' at positions 13–15.'));
      else { result.companyType = TYPES[type]; result.typeCode = type; }

      if (!/^[0-9]{6}$/.test(reg)) errors.push(issue('Registration number', 'Positions 16–21 must be six digits; found ' + token(reg) + '.'));
      else if (reg === '000000') errors.push(issue('Registration number', 'An all-zero ROC registration number is not a plausible serial number.'));
      else result.registration = reg;

      if (listing === 'L' && type === 'OPC') {
        errors.push(issue('Listing status', 'Listed (L) conflicts with the private-company classification of an OPC. Verify the CIN or its MCA status.'));
      }
      if (type === 'OPC' && result.year !== null && result.year < 2014) result.notes.push('An existing company can convert to an OPC; its original incorporation year may predate 2014.');
      if (type === 'FLC') result.notes.push('Published references disagree on the expansion of FLC; verify the exact classification in MCA records.');
      if (state === 'JK') result.notes.push('The JK registration code is also found on Ladakh registrations; it cannot uniquely identify the current territory.');
      result.segments = cinFields.map(([field, start, end]) => ({
        field, text: id.slice(start, end),
        invalid: errors.some(e => e.field === field || (listing === 'L' && type === 'OPC' && field === 'Company type' && e.field === 'Listing status'))
      }));
    }
  } else if (llpLike) {
    result.entity = 'LLP';
    if (/^[A-Z]{3}\d{4}$/.test(id)) {
      errors.push(issue('Separator', 'Missing hyphen after the three letters. Expected ' + id.slice(0, 3) + '-' + id.slice(3) + '.'));
    } else {
      const separated = llpParts(id);
      if (id.length !== 8) errors.push(issue('Length', 'LLPIN must contain 8 characters including a hyphen; found ' + id.length + '.'));
      const letters = separated?.[1] ?? id.slice(0, 3);
      if (!/^[A-Z]{3}$/.test(letters)) errors.push(issue('Letter series', 'Positions 1–3 must be three letters A–Z; found ' + token(letters) + '.'));
      const separator = separated?.[2] ?? id[3];
      if (separator !== '-') errors.push(issue('Separator', 'Use a single hyphen immediately after the three letters, with no surrounding spaces.'));
      const serial = separated?.[3] ?? id.slice(separator && /\d/.test(separator) ? 3 : 4);
      if (!/^\d{4}$/.test(serial)) errors.push(issue('Serial number', 'The serial after the letter series and hyphen must be exactly four digits; found ' + token(serial) + ' (' + serial.length + ' characters).'));
      else if (serial === '0000') errors.push(issue('Serial number', 'An all-zero LLPIN serial is not a plausible serial number.'));
      else if (!errors.length) {
        result.companyType = 'Limited liability partnership';
        result.registration = serial;
        result.notes.push('LLPIN is a serial identifier. State and incorporation year are not encoded; company listing status does not apply.');
      }
    }
  } else {
    errors.push(issue('Format', 'Not a recognised CIN or LLPIN. Use a 21-character CIN or an LLPIN in the form AAA-1234.'));
  }

  result.valid = errors.length === 0;
  if (result.entity) {
    if (clean(raw) !== id) result.normalization.push('Uppercased');
    if (raw.replace(invisibles, '') !== raw) result.normalization.push('Invisible characters removed');
  }
  return result;
}

export function checkBatch(text, options = {}) {
  if (text.length > MAX_INPUT_LENGTH) return { results: [], error: 'Input exceeds 1,000,000 characters. Split your list into smaller batches.' };
  const lines = splitLines(text);
  if (!lines.length) return { results: [], error: 'Paste at least one CIN or LLPIN to check.' };
  if (lines.length > MAX_ENTRIES) return { results: [], error: 'This batch has ' + lines.length.toLocaleString('en-IN') + ' entries. Check up to 10,000 at once; split your list.' };
  const seen = new Map();
  const results = lines.map(({ raw, line }) => {
    const result = decodeIdentifier(raw, { ...options, line });
    if (seen.has(result.id)) result.duplicateOf = seen.get(result.id);
    else seen.set(result.id, line);
    return result;
  });
  return { results, error: null, summary: {
    total: results.length,
    unique: seen.size,
    duplicates: results.length - seen.size,
    valid: results.filter(r => r.valid).length,
    invalid: results.filter(r => !r.valid).length,
    company: results.filter(r => r.valid && r.entity === 'Company').length,
    llp: results.filter(r => r.valid && r.entity === 'LLP').length
  }};
}

export const entityLabel = r => r.entity ? r.entity + (r.valid ? '' : ' (likely)') : 'Not identified';

export function filterResults(results, { filter = 'all', query = '' } = {}) {
  const term = normalize(query);
  return results.filter(r => {
    if (filter === 'valid' && !r.valid || filter === 'invalid' && r.valid) return false;
    if (filter === 'duplicates' && r.duplicateOf === null) return false;
    if (!term) return true;
    const line = /^LINE\s*(\d+)$/.exec(term);
    if (line) return r.line === Number(line[1]);
    if (term === 'LISTED' || term === 'UNLISTED') return r.listing?.toUpperCase() === term;
    return r.id.includes(term) || String(r.line) === term ||
      [r.raw, r.state, r.stateCode, r.companyType, r.typeCode, entityLabel(r), r.listing, r.detectedType,
        ...r.errors.map(e => e.message), ...r.notes, ...r.normalization,
        r.duplicateOf !== null ? 'Duplicate of line ' + r.duplicateOf : null]
        .some(value => value?.toUpperCase().includes(term));
  });
}

// CSV cells are always quoted; neutralise spreadsheet formula injection for user-controlled text.
const csvCell = value => {
  let str = String(value ?? '');
  if (/^[\s\u0000-\u001f\u200B-\u200D\u2060\uFEFF]*[=+@-]/.test(str)) str = "'" + str;
  return '"' + str.replaceAll('"', '""') + '"';
};

export function toCsv(results) {
  const fields = ['Line', 'Identifier', 'Format status', 'Entity', 'Listing', 'State', 'State code', 'Incorporation year', 'Company type', 'Type code', 'Industry code', 'Registration number', 'Errors', 'Notes', 'Duplicate of line', 'Raw input', 'Normalization'];
  return [fields, ...results.map(r => [
    r.line, r.id, r.valid ? 'Valid format' : 'Invalid', entityLabel(r),
    r.valid && r.entity === 'LLP' ? 'Not applicable' : r.listing,
    r.state, r.stateCode, r.year, r.companyType, r.typeCode, r.industry, r.registration,
    r.errors.map(e => e.message).join('; '), r.notes.join('; '), r.duplicateOf, r.raw, r.normalization.join('; ')
  ])].map(row => row.map(csvCell).join(',')).join('\r\n');
}

// Import a plain text list or CSV with a single identifier column.
// Quoted fields, escaped quotes, newlines and UTF-8 BOM are supported.
// The source limit protects the browser; the checker limit applies to extracted data.
export function importList(text, filename) {
  const csv = /\.csv$/i.test(filename);
  if (!csv && !/\.txt$/i.test(filename)) throw new Error('Choose a .csv or .txt file.');
  if (csv && text.length > MAX_CSV_FILE_BYTES) throw new Error('CSV source exceeds the 20 MiB file limit. Split it into smaller files.');
  const payload = text.replace(/^\uFEFF/, '');
  if (!csv && payload.length > MAX_INPUT_LENGTH) throw new Error('Text list exceeds 1,000,000 characters. Split it into smaller files.');
  let output = payload;
  if (csv) {
    const identifiers = [];
    let row = [], value = '', quoted = false, closed = false;
    let firstRow = true, header = false, column = 0, length = 0, count = 0;
    const field = () => { row.push(value); value = ''; closed = false; };
    const endRow = () => {
      field();
      const cells = row;
      row = [];
      if (!cells.some(v => v.trim())) return;
      if (firstRow) {
        firstRow = false;
        const headers = cells.map(v => normalize(v).replace(/[\s_-]/g, ''));
        const columns = headers.flatMap((h, i) => /^(CIN|LLPIN|CIN\/LLPIN|IDENTIFIER|IDENTIFIERS|CORPORATEIDENTITYNUMBER|LLPIDENTIFICATIONNUMBER)$/.test(h) ? [i] : []);
        if (columns.length > 1 || (cells.length > 1 && columns.length !== 1)) {
          throw new Error('CSV must have one identifier column named CIN, LLPIN or Identifier.');
        }
        if (columns.length === 1) {
          header = true;
          column = columns[0];
          return;
        }
      }
      if (!header && cells.length > 1) throw new Error('CSV must have one identifier column named CIN, LLPIN or Identifier.');
      const identifier = cells[column];
      if (identifier === undefined || /[\r\n]/.test(identifier)) throw new Error('CSV contains a missing identifier column or a multi-line identifier.');
      length += identifier.length + (identifiers.length ? 1 : 0);
      if (length > MAX_INPUT_LENGTH) throw new Error('Extracted identifier list exceeds 1,000,000 characters. Split it into smaller files.');
      if (clean(identifier) && ++count > MAX_ENTRIES) throw new Error('The file contains more than 10,000 entries. Split it into smaller files.');
      identifiers.push(identifier);
    };
    for (let i = 0; i < payload.length; i++) {
      const c = payload[i];
      if (quoted) {
        if (c === '"' && payload[i + 1] === '"') { value += '"'; i++; }
        else if (c === '"') { quoted = false; closed = true; }
        else value += c;
      } else if (c === ',') field();
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && payload[i + 1] === '\n') i++;
        endRow();
      } else if (c === '"' && !value && !closed) quoted = true;
      else if (c === '"' || closed) throw new Error('Malformed CSV: check quoted fields and separators.');
      else value += c;
    }
    if (quoted) throw new Error('Malformed CSV: unclosed quoted field.');
    endRow();
    output = identifiers.join('\n');
  }
  const count = splitLines(output).length;
  if (!count) throw new Error('The file does not contain identifiers.');
  if (count > MAX_ENTRIES) throw new Error('The file contains more than 10,000 entries. Split it into smaller files.');
  return output;
}
