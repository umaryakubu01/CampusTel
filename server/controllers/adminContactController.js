import mongoose from 'mongoose';
import DepartmentContact from '../models/DepartmentContact.js';
import Department from '../models/Department.js';
import { badRequest, listRecords, recordDetails } from '../utils/adminApi.js';
import { apiError, fields, validId } from '../services/adminManagementService.js';
import { audit } from '../services/adminAuditService.js';

function scope(req) {
  const result = { ...req.departmentScope };
  if (req.admin.role === 'super_admin' && req.query.departmentId !== undefined) {
    if (typeof req.query.departmentId !== 'string' || !mongoose.isValidObjectId(req.query.departmentId)) throw badRequest('Invalid departmentId.');
    result.departmentId = req.query.departmentId;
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
  const record = await DepartmentContact.findOne({ _id: req.params.id, ...req.departmentScope });
  if (!record) throw apiError(404, 'Contact not found.');
  return record;
}
export async function list(req, res) {
  const term = typeof req.query.search === 'string' && req.query.search.length <= 100 ? req.query.search.trim() : '';
  const ids = term && req.admin.role === 'super_admin' ? await Department.find({ $or: [
    { name: { $regex: term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
    { code: { $regex: term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
  ] }).distinct('_id') : [];
  return listRecords(req, res, DepartmentContact, {
    scope: scope(req), filters: { contactType: 'contactType', status: 'status' }, searchFields: ['name', 'officeLocation'],
    searchOr: ids.length ? [{ departmentId: { $in: ids } }] : [],
  });
}
export function details(req, res) { return recordDetails(req, res, DepartmentContact, req.departmentScope); }
export async function create(req, res) {
  const values = fields(req.body, ['departmentId', 'contactType', 'name', 'level', 'officialPhone', 'officeLocation', 'officeHours', 'isActive']);
  values.departmentId = ownership(req, values);
  if (!await Department.exists({ _id: values.departmentId, isActive: true })) throw badRequest('Choose an active department.');
  const data = await DepartmentContact.create({ ...values, createdBy: req.admin._id, updatedBy: req.admin._id });
  await audit(req.admin._id, 'contact.create', 'DepartmentContact', data._id);
  res.status(201).json({ success: true, data });
}
export async function update(req, res) {
  const values = fields(req.body, ['contactType', 'name', 'level', 'officialPhone', 'officeLocation', 'officeHours', 'isActive']);
  const record = await find(req);
  record.set({ ...values, updatedBy: req.admin._id });
  if (values.contactType && values.contactType !== 'Level Adviser') record.level = undefined;
  await record.save();
  await audit(req.admin._id, 'contact.update', 'DepartmentContact', record._id);
  res.json({ success: true, data: record });
}
export async function remove(req, res) {
  const record = await find(req);
  const result = await DepartmentContact.deleteOne({ _id: record._id, ...req.departmentScope, __v: record.__v });
  if (!result.deletedCount) throw apiError(409, 'This contact changed. Refresh it and try again.');
  await audit(req.admin._id, 'contact.delete', 'DepartmentContact', record._id);
  res.json({ success: true, message: 'Contact deleted.' });
}
export async function publication(req, res) {
  const values = fields(req.body, ['status']);
  if (!['approved', 'unpublished'].includes(values.status)) throw badRequest('Choose approved or unpublished.');
  const record = await find(req);
  record.status = values.status; record.updatedBy = req.admin._id;
  await record.save();
  await audit(req.admin._id, `contact.${values.status}`, 'DepartmentContact', record._id);
  res.json({ success: true, data: record });
}
