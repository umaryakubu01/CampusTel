import { TextDecoder } from 'node:util';
import ExcelJS from 'exceljs';
import { badRequest } from '../utils/adminApi.js';

export const importColumns = ['courseCode', 'courseTitle', 'examDate', 'startTime', 'endTime', 'venue'];
const header = ['Course Code', 'Course Title', 'Exam Date (YYYY-MM-DD)', 'Start Time (HH:mm)', 'End Time (HH:mm)', 'Venue'];

// RFC 4180-style quoted fields, embedded commas, CRLF and escaped quotes.
export function parseCsv(source) {
  const rows = [];
  let row = [], cell = '', quoted = false, afterQuote = false;
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') { quoted = false; afterQuote = true; }
      else cell += ch;
    } else if (ch === '"' && !cell && !afterQuote) quoted = true;
    else if (ch === ',' || ch === '\n' || ch === '\r') {
      row.push(cell); cell = ''; afterQuote = false;
      if (ch !== ',') {
        rows.push(row);
        row = [];
        if (ch === '\r' && source[i + 1] === '\n') i++;
      }
    } else if (afterQuote && ch !== ' ' && ch !== '\t') throw badRequest(`Invalid CSV quoting near row ${rows.length + 1}.`);
    else if (!afterQuote) cell += ch;
  }
  if (quoted) throw badRequest('The CSV has an unclosed quoted field.');
  row.push(cell);
  if (row.some(value => value.trim())) rows.push(row);
  return rows;
}

function normalizeHeader(value) {
  return String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}
function validateHeader(values) {
  const expected = importColumns.map(normalizeHeader);
  // The downloadable labels and their compact property-name equivalents are accepted.
  const allowed = header.map(normalizeHeader);
  if (values.length !== 6 || values.some((value, index) => ![expected[index], allowed[index]].includes(normalizeHeader(value)))) {
    throw badRequest('Use the six columns in the downloadable timetable template, in order.');
  }
}
export async function readImport(buffer, filename) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length > 1024 * 1024) throw badRequest('Upload a file of at most 1 MB.');
  if (typeof filename !== 'string' || !/^[\w. -]{1,100}\.(csv|xlsx)$/i.test(filename)) throw badRequest('Upload a .csv or .xlsx file.');
  const isXlsx = /\.xlsx$/i.test(filename);
  let rows;
  if (isXlsx) {
    if (buffer.subarray(0, 4).toString('hex') !== '504b0304') throw badRequest('Invalid .xlsx file.');
    let workbook;
    try { workbook = await new ExcelJS.Workbook().xlsx.load(buffer); }
    catch { throw badRequest('The .xlsx file could not be read.'); }
    if (workbook.worksheets.length !== 1) throw badRequest('The workbook must have exactly one sheet.');
    const sheet = workbook.worksheets[0];
    if (sheet.rowCount > 501) throw badRequest('The file may contain at most 500 examination entries.');
    rows = [];
    for (let index = 1; index <= sheet.rowCount; index++) {
      const row = sheet.getRow(index);
      const cells = Array.from({ length: 6 }, (_, column) => {
        const value = row.getCell(column + 1).value;
        if (value instanceof Date) return value.toISOString().slice(0, 10);
        return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
      });
      if (cells.some(value => value.trim())) rows.push({ number: index, values: cells });
    }
  } else {
    if (buffer.includes(0)) throw badRequest('Invalid CSV file.');
    let source;
    try { source = new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^\uFEFF/, ''); }
    catch { throw badRequest('CSV files must be UTF-8 text.'); }
    const parsed = parseCsv(source);
    if (parsed.length > 501) throw badRequest('The file may contain at most 500 examination entries.');
    rows = parsed.map((values, index) => ({ number: index + 1, values }))
      .filter((row, index) => index === 0 || row.values.some(value => value.trim()));
  }
  if (!rows.length) throw badRequest('The file is empty.');
  validateHeader(rows[0].values);
  const errors = [], entries = [];
  for (const { number, values } of rows.slice(1)) {
    if (values.length !== 6 || values.some(value => !value.trim())) {
      errors.push({ row: number, message: 'All six columns are required.' });
      continue;
    }
    entries.push({ row: number, entry: Object.fromEntries(importColumns.map((field, index) => [field, values[index].trim()])) });
  }
  if (!entries.length && !errors.length) errors.push({ row: 2, message: 'Add at least one examination entry.' });
  return { entries, errors };
}
export function csvTemplate() { return Buffer.from(header.join(',') + '\r\n', 'utf8'); }
export async function xlsxTemplate() {
  const workbook = new ExcelJS.Workbook();
  workbook.addWorksheet('Examinations').addRow(header);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
