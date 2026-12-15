import Announcement from '../models/Announcement.js';
import { listRecords, recordDetails, badRequest } from '../utils/adminApi.js';
import { apiError, validId } from '../services/adminManagementService.js';
import { audit } from '../services/adminAuditService.js';

const roleScopes = { super_admin: 'general', department_admin: 'department', security_admin: 'security',
  medical_admin: 'medical', support_admin: 'support' };
const legacyGeneral = { scope: { $exists: false }, publicationStatus: { $exists: false } };
const publishedGeneral = { $or: [
  { scope: 'general', publicationStatus: 'published', isActive: true },
  { ...legacyGeneral, isActive: true },
] };
function own(req) {
  const scope = roleScopes[req.admin.role];
  return scope === 'department' ? { scope, departmentId: req.admin.departmentId } : { scope };
}
function readable(req) {
  if (req.admin.role === 'super_admin') return {};
  return { $or: [own(req), ...publishedGeneral.$or] };
}
function validate(body, partial = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length
    || Object.keys(body).some(key => !['title', 'category', 'message', 'isActive'].includes(key)))
    throw badRequest('Provide only supported announcement fields.');
  const values = {};
  for (const key of ['title', 'category', 'message']) {
    if (body[key] === undefined) { if (!partial) throw badRequest(`${key} is required.`); continue; }
    const path = Announcement.schema.path(key);
    if (typeof body[key] !== 'string' || !body[key].trim() || body[key].trim().length > (path.options.maxlength || 1000)
      || path.enumValues.length && !path.enumValues.includes(body[key])) throw badRequest(`Invalid ${key}.`);
    values[key] = body[key].trim();
  }
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') throw badRequest('Invalid isActive.');
    values.isActive = body.isActive;
  }
  return values;
}
async function owned(req) {
  validId(req.params.id);
  const record = await Announcement.findOne({ _id: req.params.id, ...own(req) });
  if (!record) throw apiError(403, 'This announcement is outside your publishing scope.');
  return record;
}

export function list(req, res) {
  if (req.query.view !== undefined && !['published', 'mine'].includes(req.query.view)) throw badRequest('Invalid announcement view.');
  const view = req.query.view;
  const scope = view === 'mine' ? own(req) : view === 'published'
    ? req.admin.role === 'super_admin' ? { isActive: true, $or: [{ publicationStatus: 'published' }, legacyGeneral] }
      : { isActive: true, $or: [...publishedGeneral.$or, { ...own(req), publicationStatus: 'published' }] }
    : readable(req);
  return listRecords(req, res, Announcement, {
    scope,
    filters: { category: 'category' },
    searchFields: ['title', 'message'],
  });
}

export async function create(req, res) {
  const values = validate(req.body);
  const scope = roleScopes[req.admin.role];
  const data = await Announcement.create({ ...values, ...own(req), scope, publicationStatus: 'draft',
    createdBy: req.admin._id, updatedBy: req.admin._id });
  await audit(req.admin._id, 'announcement.create', 'Announcement', data._id);
  res.status(201).json({ success: true, data });
}
export async function update(req, res) {
  const values = validate(req.body, true);
  const record = await owned(req);
  record.set({ ...values, updatedBy: req.admin._id });
  await record.save();
  await audit(req.admin._id, 'announcement.update', 'Announcement', record._id);
  res.json({ success: true, data: record });
}
export async function publication(req, res) {
  if (!['published', 'unpublished'].includes(req.body?.status) || Object.keys(req.body).length !== 1)
    throw badRequest('Choose published or unpublished.');
  const record = await owned(req);
  record.publicationStatus = req.body.status;
  record.updatedBy = req.admin._id;
  await record.save();
  await audit(req.admin._id, `announcement.${req.body.status}`, 'Announcement', record._id);
  res.json({ success: true, data: record });
}
export async function remove(req, res) {
  const record = await owned(req);
  record.isActive = false;
  record.publicationStatus = 'unpublished';
  record.updatedBy = req.admin._id;
  await record.save();
  await audit(req.admin._id, 'announcement.archive', 'Announcement', record._id);
  res.json({ success: true, message: 'Announcement archived.', data: record });
}

export function details(req, res) {
  return recordDetails(req, res, Announcement, readable(req));
}
