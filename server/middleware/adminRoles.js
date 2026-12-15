import Department from '../models/Department.js';
export const roles = ['super_admin', 'department_admin', 'security_admin', 'medical_admin', 'support_admin'];
const deny = res => res.status(403).json({ success: false, message: 'Access denied.' });
export function requireRole(...allowed) {
  return (req, res, next) => allowed.includes(req.admin?.role) ? next() : deny(res);
}

// Use the returned filter in EVERY resource query (including reads and updates).
// A resource :id is not a department ID; it must be queried together with this filter.
export async function enforceDepartmentScope(req, res, next) {
  if (req.admin?.role === 'super_admin') { req.departmentScope = {}; return next(); }
  if (req.admin?.role !== 'department_admin' || !req.admin.departmentId) return deny(res);
  const id = String(req.admin.departmentId);
  if (!await Department.exists({ _id: id, isActive: true })) return deny(res);
  for (const source of [req.params, req.query, req.body]) {
    if (source?.departmentId !== undefined && source.departmentId !== id) return deny(res);
  }
  req.departmentScope = { departmentId: req.admin.departmentId };
  next();
}
