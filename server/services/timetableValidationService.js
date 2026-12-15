import ExamTimetable from '../models/ExamTimetable.js';
import { badRequest } from '../utils/adminApi.js';
import { importColumns } from './timetableImportService.js';

export function normalizeEntries(entries) {
  if (!Array.isArray(entries) || entries.length > 1000) throw badRequest('Provide at most 1000 examination entries.');
  return entries.map((entry, index) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)
      || Object.keys(entry).some(field => !importColumns.includes(field))) throw badRequest(`Entry ${index + 1} has unsupported fields.`);
    const values = {};
    for (const field of importColumns) {
      if (typeof entry[field] !== 'string') throw badRequest(`Entry ${index + 1}: ${field} is required.`);
      values[field] = field === 'courseCode' ? entry[field].trim().toUpperCase() : entry[field].trim();
    }
    return values;
  });
}
export function conflictErrors(entries) {
  const errors = [];
  const seen = new Map();
  entries.forEach((entry, index) => {
    if (seen.has(entry.courseCode)) errors.push({ row: index + 1, message: `Duplicate course code ${entry.courseCode} (entry ${seen.get(entry.courseCode)}).` });
    else seen.set(entry.courseCode, index + 1);
    for (let previous = 0; previous < index; previous++) {
      const other = entries[previous];
      if (entry.examDate === other.examDate && entry.venue.toLowerCase() === other.venue.toLowerCase()
        && entry.startTime < other.endTime && other.startTime < entry.endTime) {
        errors.push({ row: index + 1, message: `Venue ${entry.venue} overlaps entry ${previous + 1}.` });
      }
    }
  });
  return errors;
}
export async function validateEntriesForTimetable(base, entries) {
  const values = normalizeEntries(entries);
  const errors = conflictErrors(values);
  if (errors.length) throw badRequest(errors[0].message);
  const candidate = new ExamTimetable({ ...base, entries: values });
  await candidate.validate();
  return values;
}
