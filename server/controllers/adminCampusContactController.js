import CampusContact from '../models/CampusContact.js';
import { badRequest, listRecords, recordDetails } from '../utils/adminApi.js';
import { apiError, fields, validId } from '../services/adminManagementService.js';
import { audit } from '../services/adminAuditService.js';

const allowed = ['category', 'name', 'officialPhone', 'location', 'hours', 'description', 'isActive'];
const domain = req => req.baseUrl.endsWith('/security-contacts') ? 'security'
  : req.baseUrl.endsWith('/medical-contacts') ? 'medical' : 'support';
async function find(req) {
  validId(req.params.id);
  const record = await CampusContact.findOne({ _id: req.params.id, domain: domain(req) });
  if (!record) throw apiError(404, 'Contact not found.');
  return record;
}
export function list(req, res) {
  return listRecords(req, res, CampusContact, { scope: { domain: domain(req) },
    filters: { category: 'category', status: 'status' }, searchFields: ['name', 'location', 'description'] });
}
export function details(req, res) { return recordDetails(req, res, CampusContact, { domain: domain(req) }); }
export async function create(req, res) {
  const values = fields(req.body, allowed);
  if (domain(req) === 'security' && values.category === 'Medical Emergency') throw badRequest('Medical Emergency contacts belong to the clinic.');
  const data = await CampusContact.create({ ...values, domain: domain(req), createdBy: req.admin._id, updatedBy: req.admin._id });
  await audit(req.admin._id, 'contact.create', 'CampusContact', data._id);
  res.status(201).json({ success: true, data });
}
export async function update(req, res) {
  const values = fields(req.body, allowed);
  if (domain(req) === 'security' && values.category === 'Medical Emergency') throw badRequest('Medical Emergency contacts belong to the clinic.');
  const record = await find(req);
  record.set({ ...values, updatedBy: req.admin._id });
  await record.save();
  await audit(req.admin._id, 'contact.update', 'CampusContact', record._id);
  res.json({ success: true, data: record });
}
export async function publication(req, res) {
  const values = fields(req.body, ['status']);
  if (!['published', 'unpublished'].includes(values.status)) throw badRequest('Choose published or unpublished.');
  const record = await find(req);
  record.status = values.status; record.updatedBy = req.admin._id;
  await record.save();
  await audit(req.admin._id, `contact.${values.status}`, 'CampusContact', record._id);
  res.json({ success: true, data: record });
}
