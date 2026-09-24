import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';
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
    || payload.role !== 'admin' || typeof payload.exp !== 'number') return unauthorized();
  const admin = await Admin.findById(payload.adminId);
  if (!admin || admin.role !== 'admin') return unauthorized();
  if (!admin.isActive) {
    return res.status(403).json({ success: false, message: 'Admin account is inactive.' });
  }
  req.admin = admin;
  next();
}
