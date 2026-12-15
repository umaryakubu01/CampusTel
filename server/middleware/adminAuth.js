import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';
import Department from '../models/Department.js';
import { roles } from './adminRoles.js';
import { jwtSettings } from '../utils/adminAuth.js';

export default async function adminAuth(req, res, next) {
  const header = req.get('Authorization');
  const match = typeof header === 'string' && /^Bearer ([^\s]+)$/i.exec(header);
  const unauthorized = () => res.status(401).json({
    success: false, message: 'Authentication required. Please log in.',
  });
  if (!match || match[1].length > 4096) return unauthorized();
  const { secret, issuer, audience } = jwtSettings();
  let payload;
  try {
    payload = jwt.verify(match[1], secret, { algorithms: ['HS256'], issuer, audience });
  } catch {
    return unauthorized();
  }
  if (!payload || typeof payload !== 'object'
    || typeof payload.adminId !== 'string' || !/^[a-f\d]{24}$/i.test(payload.adminId)
    || !['admin', ...roles].includes(payload.role) || typeof payload.exp !== 'number') return unauthorized();
  const admin = await Admin.findById(payload.adminId);
  if (!admin || !['admin', ...roles].includes(admin.role)) return unauthorized();
  if ((payload.ver ?? 0) !== (admin.tokenVersion || 0)) return unauthorized();
  if (!admin.isActive || admin.archivedAt) {
    return res.status(403).json({ success: false, message: 'Admin account is inactive.' });
  }
  if (admin.role === 'department_admin' && (!admin.departmentId
    || !await Department.exists({ _id: admin.departmentId, isActive: true }))) {
    return res.status(403).json({ success: false, message: 'Department access is inactive.' });
  }
  req.admin = admin;
  if (admin.mustChangePassword && !['/api/admin/auth/me', '/api/admin/auth/change-password'].includes(req.baseUrl + req.path)) {
    return res.status(403).json({ success: false, code: 'PASSWORD_CHANGE_REQUIRED', message: 'Change your temporary password before continuing.' });
  }
  next();
}
