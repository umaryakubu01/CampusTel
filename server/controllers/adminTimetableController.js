import mongoose from 'mongoose';
import ExamTimetable from '../models/ExamTimetable.js';
import Department from '../models/Department.js';
import AcademicSettings from '../models/AcademicSettings.js';
import { listRecords, recordDetails, badRequest } from '../utils/adminApi.js';
import { apiError, fields, validId } from '../services/adminManagementService.js';
import { readImport, csvTemplate, xlsxTemplate } from '../services/timetableImportService.js';
import { normalizeEntries, conflictErrors, validateEntriesForTimetable } from '../services/timetableValidationService.js';
import { audit } from '../services/adminAuditService.js';

function timetableFields(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length
    || Object.keys(body).some(key => !allowed.includes(key))) throw badRequest('Provide only supported timetable fields.');
  for (const [key, value] of Object.entries(body)) {
    if (key === 'entries' ? !Array.isArray(value) : typeof value !== 'string') throw badRequest(`Invalid ${key}.`);
  }
  return { ...body };
}
function scope(req) {
  const result = { ...req.departmentScope };
  if (req.admin.role === 'super_admin' && req.query.departmentId !== undefined) {
    if (typeof req.query.departmentId !== 'string' || !mongoose.isValidObjectId(req.query.departmentId)) throw badRequest('Invalid departmentId.');
    result.departmentId = req.query.departmentId;
  }
  if (req.query.level !== undefined) {
    if (typeof req.query.level !== 'string' || !/^[1-9]\d{1,3}$/.test(req.query.level)) throw badRequest('Invalid level.');
    result.level = req.query.level;
  }
  if (req.query.academicSession !== undefined) {
    if (typeof req.query.academicSession !== 'string' || !/^\d{4}\/\d{4}$/.test(req.query.academicSession)) throw badRequest('Invalid academic session.');
    result.academicSession = req.query.academicSession;
  }
  return result;
}
function ownership(req, values) {
  if (req.admin.role === 'department_admin') return req.admin.departmentId;
  if (!mongoose.isValidObjectId(values.departmentId)) throw badRequest('A valid departmentId is required.');
  return values.departmentId;
}
async function find(req) {
  validId(req.params.id);
  const record = await ExamTimetable.findOne({ _id: req.params.id, ...req.departmentScope });
  if (!record) throw apiError(404, 'Timetable not found.');
  return record;
}
export function list(req, res) {
  return listRecords(req, res, ExamTimetable, {
    scope: { ...scope(req), ...(req.admin.role === 'super_admin' ? { status: 'published' } : {}) }, filters: { status: 'status', semester: 'semester' },
    searchFields: ['entries.courseCode', 'entries.courseTitle'],
    transform: item => req.admin.role === 'super_admin' ? publicVersion(item) : item,
  });
}
function publicVersion({ draftRevision, previousVersions, ...record }) { return record; }
export function details(req, res) {
  return recordDetails(req, res, ExamTimetable,
    { ...req.departmentScope, ...(req.admin.role === 'super_admin' ? { status: 'published' } : {}) },
    item => req.admin.role === 'super_admin' ? publicVersion(item) : item);
}
export async function revision(req, res) {
  const record = await find(req);
  if (record.status !== 'published') throw apiError(409, 'Only published timetables can start a revision.');
  if (record.draftRevision?.startedAt) return res.json({ success: true, data: record });
  record.draftRevision = { entries: record.entries.map(entry => entry.toObject()), startedAt: new Date(), startedBy: req.admin._id };
  await record.save();
  await audit(req.admin._id, 'timetable.revision.start', 'ExamTimetable', record._id);
  res.status(201).json({ success: true, data: record });
}
export async function create(req, res) {
  const body = timetableFields(req.body, ['departmentId', 'level', 'academicSession', 'semester', 'entries']);
  const departmentId = ownership(req, body);
  if (!await Department.exists({ _id: departmentId, isActive: true })) throw badRequest('Choose an active department.');
  const settings = await AcademicSettings.findById('current').lean();
  const values = { departmentId, level: body.level,
    academicSession: body.academicSession ?? settings?.currentAcademicSession,
    semester: body.semester ?? settings?.currentSemester, createdBy: req.admin._id, updatedBy: req.admin._id,
    entries: [] };
  if (!values.academicSession || !values.semester) throw badRequest('Configure the academic session and semester first.');
  values.entries = await validateEntriesForTimetable(values, body.entries ?? []);
  const data = await ExamTimetable.create(values);
  res.status(201).json({ success: true, data });
}
export async function update(req, res) {
  const body = timetableFields(req.body, ['level', 'academicSession', 'semester', 'entries']);
  const record = await find(req);
  if (record.status === 'published') {
    if (!record.draftRevision?.startedAt || Object.keys(body).some(key => key !== 'entries'))
      throw apiError(409, 'Start a revision before editing published entries. Published metadata cannot change.');
    record.draftRevision.entries = await validateEntriesForTimetable(record.toObject(), body.entries);
    record.updatedBy = req.admin._id;
    await record.save();
    await audit(req.admin._id, 'timetable.revision.save', 'ExamTimetable', record._id);
    return res.json({ success: true, data: record });
  }
  if (body.entries !== undefined) body.entries = await validateEntriesForTimetable({ ...record.toObject(), ...body }, body.entries);
  record.set({ ...body, updatedBy: req.admin._id });
  await record.save();
  res.json({ success: true, data: record });
}
export async function remove(req, res) {
  const record = await find(req);
  if (record.status === 'published') throw apiError(409, 'Unpublish this timetable before deleting it.');
  const result = await ExamTimetable.deleteOne({ _id: record._id, ...req.departmentScope, status: { $ne: 'published' }, __v: record.__v });
  if (!result.deletedCount) throw apiError(409, 'This timetable changed. Refresh it and try again.');
  res.json({ success: true, message: 'Timetable deleted.' });
}
export async function publication(req, res) {
  const body = fields(req.body, ['status']);
  if (!['published', 'unpublished'].includes(body.status)) throw badRequest('Choose published or unpublished.');
  const record = await find(req);
  if (record.status === body.status && !record.draftRevision?.startedAt) return res.json({ success: true, data: record, changed: false });
  if (record.draftRevision?.startedAt && body.status === 'unpublished')
    throw apiError(409, 'Publish the draft revision before unpublishing this timetable.');
  if (record.status === 'published' && record.draftRevision?.startedAt && body.status === 'published') {
    const entries = record.draftRevision.entries;
    if (!entries.length) throw badRequest('Add examination entries before publishing.');
    await validateEntriesForTimetable(record.toObject(), entries.map(entry => Object.fromEntries(
      ['courseCode', 'courseTitle', 'examDate', 'startTime', 'endTime', 'venue'].map(field => [field, entry[field]]))));
    record.previousVersions.push({ entries: record.entries.map(entry => entry.toObject()), publishedAt: record.publishedAt, publishedBy: record.publishedBy });
    record.entries = entries.map(entry => entry.toObject());
    record.draftRevision = undefined;
    record.publishedAt = new Date(); record.publishedBy = req.admin._id; record.updatedBy = req.admin._id;
    await record.save();
    await audit(req.admin._id, 'timetable.revision.publish', 'ExamTimetable', record._id);
    return res.json({ success: true, data: record, changed: true });
  }
  if (body.status === 'published') {
    if (!record.entries.length) throw badRequest('Add examination entries before publishing.');
    await validateEntriesForTimetable(record.toObject(), record.entries.map(entry => Object.fromEntries(
      ['courseCode', 'courseTitle', 'examDate', 'startTime', 'endTime', 'venue'].map(field => [field, entry[field]]))));
    record.publishedAt = new Date(); record.publishedBy = req.admin._id;
  }
  record.status = body.status;
  record.updatedBy = req.admin._id;
  await record.save();
  await audit(req.admin._id, `timetable.${body.status}`, 'ExamTimetable', record._id);
  res.json({ success: true, data: record, changed: true });
}
export async function template(req, res) {
  const format = req.query.format ?? 'csv';
  if (!['csv', 'xlsx'].includes(format)) throw badRequest('Choose CSV or Excel template format.');
  res.set('Content-Type', format === 'csv' ? 'text/csv; charset=utf-8'
    : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', `attachment; filename="campustel-exams-template.${format}"`);
  res.send(format === 'csv' ? csvTemplate() : await xlsxTemplate());
}
export async function preview(req, res) {
  const { entries: imported, errors } = await readImport(req.body, req.query.filename);
  const departmentId = ownership(req, req.query);
  if (!await Department.exists({ _id: departmentId, isActive: true })) throw badRequest('Choose an active department.');
  const normalized = [];
  for (const item of imported) {
    try {
      const [entry] = normalizeEntries([item.entry]);
      const doc = new ExamTimetable({ departmentId,
        level: req.query.level || '100', academicSession: req.query.academicSession || '2026/2027',
        semester: req.query.semester || 'first', createdBy: req.admin._id, updatedBy: req.admin._id, entries: [entry] });
      await doc.validate();
      normalized.push({ row: item.row, entry });
    } catch (error) {
      errors.push({ row: item.row, message: error.name === 'ValidationError'
        ? Object.values(error.errors).map(e => e.message).join(' ') : error.publicMessage || 'Invalid examination entry.' });
    }
  }
  const conflicts = conflictErrors(normalized.map(item => item.entry));
  for (const error of conflicts) errors.push({ row: normalized[error.row - 1].row, message: error.message });
  res.json({ success: true, entries: normalized.map(item => item.entry), errors, valid: errors.length === 0 });
}
