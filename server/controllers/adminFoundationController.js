import Admin from '../models/Admin.js';
import Department from '../models/Department.js';
import AcademicSettings from '../models/AcademicSettings.js';
import { apiError, fields, validId, manageAdmin, archiveAdmin, managementTransaction } from '../services/adminManagementService.js';

export async function listDepartments(req, res) {
  const filter = req.admin.role === 'department_admin' ? { _id: req.admin.departmentId, isActive: true } : {};
  res.json({ success: true, data: await Department.find(filter).sort({ name: 1 }).lean() });
}
export async function createDepartment(req, res) {
  const values = fields(req.body, ['name', 'code', 'faculty', 'description', 'isActive']);
  const data = await managementTransaction(req.admin._id, session => new Department(values).save({ session }));
  res.status(201).json({ success: true, data });
}
export async function updateDepartment(req, res) {
  const id = validId(req.params.id);
  const values = fields(req.body, ['name', 'code', 'faculty', 'description', 'isActive']);
  const data = await managementTransaction(req.admin._id, async session => {
    const department = await Department.findById(id).session(session);
    if (!department) throw apiError(404, 'Department not found.');
    department.set(values);
    return department.save({ session });
  });
  res.json({ success: true, data });
}
export async function listAdmins(req, res) {
  const filter = {};
  if (req.query.role !== undefined) {
    if (typeof req.query.role !== 'string' || !['super_admin', 'department_admin', 'security_admin', 'medical_admin', 'support_admin', 'admin'].includes(req.query.role)) throw apiError(400, 'Invalid role.');
    filter.role = req.query.role;
  }
  if (req.query.status !== undefined) {
    if (!['active', 'inactive', 'archived'].includes(req.query.status)) throw apiError(400, 'Invalid status.');
    if (req.query.status === 'archived') filter.archivedAt = { $ne: null };
    else { filter.archivedAt = null; filter.isActive = req.query.status === 'active'; }
  }
  if (req.query.departmentId !== undefined) {
    if (typeof req.query.departmentId !== 'string' || !/^[a-f\d]{24}$/i.test(req.query.departmentId)) throw apiError(400, 'Invalid department.');
    filter.departmentId = req.query.departmentId;
  }
  if (req.query.search !== undefined) {
    if (typeof req.query.search !== 'string' || req.query.search.length > 100) throw apiError(400, 'Invalid search.');
    const term = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ name: { $regex: term, $options: 'i' } }, { email: { $regex: term, $options: 'i' } }];
  }
  res.json({ success: true, data: await Admin.find(filter).select('-password').sort({ name: 1 }).lean() });
}
export async function createAdmin(req, res) {
  res.status(201).json({ success: true, data: await manageAdmin(req.admin._id, req.body) });
}
export async function updateAdmin(req, res) {
  res.json({ success: true, data: await manageAdmin(req.admin._id, req.body, req.params.id) });
}
export async function archiveAdministrator(req, res) {
  res.json({ success: true, data: await archiveAdmin(req.admin._id, req.params.id) });
}
export async function getSettings(_req, res) {
  res.json({ success: true, data: await AcademicSettings.findById('current').lean() });
}
export async function updateSettings(req, res) {
  const values = fields(req.body, ['currentAcademicSession', 'currentSemester']);
  const data = await managementTransaction(req.admin._id, async session => {
    const settings = await AcademicSettings.findById('current').session(session) || new AcademicSettings();
    settings.set({ ...values, updatedBy: req.admin._id });
    return settings.save({ session });
  });
  res.json({ success: true, data });
}
