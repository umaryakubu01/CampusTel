import mongoose from 'mongoose';
import Admin from '../models/Admin.js';
import { badRequest } from '../utils/adminApi.js';
import { roles } from '../middleware/adminRoles.js';
import { audit } from './adminAuditService.js';

const lockSchema = new mongoose.Schema({ _id: String, revision: { type: Number, default: 0 } });
const ManagementLock = mongoose.model('AdminManagementLock', lockSchema);
export function apiError(status, message) {
  return Object.assign(new Error(message), { status, publicMessage: message });
}
export function fields(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length
    || Object.keys(body).some(key => !allowed.includes(key))) throw badRequest('Provide only supported fields.');
  for (const [key, value] of Object.entries(body)) {
    if (key === 'isActive' ? typeof value !== 'boolean'
      : key === 'departmentId' && value === null ? false : typeof value !== 'string') {
      throw badRequest(`Invalid ${key}.`);
    }
  }
  return { ...body };
}
export function validId(id) {
  if (typeof id !== 'string' || !/^[a-f\d]{24}$/i.test(id)) throw apiError(404, 'Record not found.');
  return id;
}

// All management writers touch the same document FIRST in a transaction.
// MongoDB retries write conflicts, preventing last-super-admin write skew.
export async function managementTransaction(actorId, operation) {
  try {
    await ManagementLock.updateOne({ _id: 'management' }, { $setOnInsert: { revision: 0 } }, { upsert: true });
  } catch (error) { if (error.code !== 11000) throw error; }
  return mongoose.connection.transaction(async session => {
    await ManagementLock.updateOne({ _id: 'management' }, { $inc: { revision: 1 } }, { session });
    if (actorId) {
      const actor = await Admin.findById(actorId).session(session);
      if (!actor?.isActive || actor.archivedAt || actor.role !== 'super_admin') throw apiError(403, 'Access denied.');
    }
    return operation(session);
  });
}

export async function protectLastSuperAdmin(record, values, session) {
  if (record.role === 'super_admin' && record.isActive
    && (values.role && values.role !== 'super_admin' || values.isActive === false)) {
    throw apiError(409, 'The sole Super Admin cannot be deactivated or demoted.');
  }
}

export async function manageAdmin(actorId, body, id) {
  const values = fields(body, id ? ['name', 'role', 'departmentId', 'isActive']
    : ['name', 'email', 'password', 'role', 'departmentId', 'isActive']);
  if ((!id || values.role !== undefined) && !roles.includes(values.role)) throw badRequest('Choose an authorized administrator role.');
  if (id) validId(id);
  return managementTransaction(actorId, async session => {
    const record = id ? await Admin.findById(id).session(session) : new Admin();
    if (!record) throw apiError(404, 'Administrator not found.');
    await protectLastSuperAdmin(record, values, session);
    if (values.role === 'super_admin' && record.role !== 'super_admin'
      && await Admin.exists({ role: 'super_admin' }).session(session)) {
      throw apiError(409, 'A designated Super Admin already exists.');
    }
    if (record.archivedAt) throw apiError(409, 'Archived administrators cannot be reactivated or edited.');
    if (id && values.isActive !== undefined && values.isActive !== record.isActive) record.tokenVersion = (record.tokenVersion || 0) + 1;
    record.set(values);
    if (!id) record.mustChangePassword = record.role !== 'super_admin';
    // Explicitly clear the old assignment on a role change away from department admin.
    if (record.role !== 'department_admin') {
      if (values.departmentId) throw badRequest('Only department administrators may have a department.');
      record.departmentId = undefined;
    }
    await record.save({ session });
    await audit(actorId, id ? values.isActive === false ? 'administrator.deactivate'
      : values.isActive === true ? 'administrator.activate' : 'administrator.update' : 'administrator.create', 'Admin', record._id, session);
    return record;
  });
}

export async function archiveAdmin(actorId, id) {
  validId(id);
  return managementTransaction(actorId, async session => {
    const record = await Admin.findById(id).session(session);
    if (!record) throw apiError(404, 'Administrator not found.');
    if (record.role === 'super_admin') throw apiError(409, 'The sole Super Admin cannot be archived.');
    if (record.archivedAt) return record;
    record.isActive = false;
    record.archivedAt = new Date();
    record.tokenVersion = (record.tokenVersion || 0) + 1;
    await record.save({ session });
    await audit(actorId, 'administrator.archive', 'Admin', record._id, session);
    return record;
  });
}

// Operator-only bootstrap: explicitly identifies one account; never scans/promotes legacy accounts.
export async function bootstrapSuperAdmin({ email, name, password, confirmed }) {
  if (confirmed !== 'BOOTSTRAP_SUPER_ADMIN' || typeof email !== 'string' || !email.trim()) {
    throw badRequest('Explicit bootstrap confirmation and ADMIN_EMAIL are required.');
  }
  return managementTransaction(null, async session => {
    if (await Admin.exists({ role: 'super_admin', isActive: true }).session(session)) {
      throw apiError(409, 'An active Super Admin already exists. Use administrator management.');
    }
    let admin = await Admin.findOne({ email: email.trim().toLowerCase() }).session(session);
    const designated = await Admin.findOne({ role: 'super_admin' }).session(session);
    if (designated && String(designated._id) !== String(admin?._id))
      throw apiError(409, 'A designated Super Admin already exists. Recover that account or use the controlled transfer procedure.');
    if (!admin) admin = new Admin({ email, name, password });
    admin.set({ role: 'super_admin', departmentId: undefined, isActive: true });
    await admin.save({ session });
    return admin;
  });
}

export async function transferSuperAdmin({ fromEmail, toEmail, confirmed }) {
  if (confirmed !== 'TRANSFER_SUPER_ADMIN' || typeof fromEmail !== 'string' || typeof toEmail !== 'string'
    || !fromEmail.trim() || !toEmail.trim() || fromEmail.trim().toLowerCase() === toEmail.trim().toLowerCase())
    throw badRequest('Explicit transfer confirmation and two different account emails are required.');
  return managementTransaction(null, async session => {
    const from = await Admin.findOne({ email: fromEmail.trim().toLowerCase() }).session(session);
    const to = await Admin.findOne({ email: toEmail.trim().toLowerCase() }).session(session);
    if (!from || from.role !== 'super_admin' || !to || !to.isActive || to.role === 'admin')
      throw apiError(409, 'Transfer requires the designated Super Admin and an existing active assigned administrator.');
    from.role = 'admin'; from.isActive = false;
    await from.save({ session });
    to.role = 'super_admin'; to.departmentId = undefined;
    await to.save({ session });
    return to;
  });
}
