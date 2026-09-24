import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';
import { jwtSettings, publicAdmin } from '../utils/adminAuth.js';

// Unknown emails still do bcrypt work, reducing account discovery by timing.
let dummyHash;

export async function login(req, res) {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || !email.trim() || email.length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    || typeof password !== 'string' || !password || Buffer.byteLength(password, 'utf8') > 72) {
    return res.status(400).json({ success: false, message: 'A valid email and password are required.' });
  }
  const { secret, ...options } = jwtSettings();
  const admin = await Admin.findOne({ email: email.trim().toLowerCase() }).select('+password');
  let matches;
  if (admin) {
    matches = await admin.comparePassword(password);
  } else {
    dummyHash ??= bcrypt.hash(randomBytes(32).toString('hex'), 12);
    await bcrypt.compare(password, await dummyHash);
    matches = false;
  }
  if (!matches) {
    return res.status(401).json({ success: false, message: 'Invalid email or password.' });
  }
  if (!admin.isActive) {
    return res.status(403).json({ success: false, message: 'Admin account is inactive.' });
  }
  const token = jwt.sign({ adminId: String(admin._id), role: admin.role }, secret, {
    ...options, algorithm: 'HS256',
  });
  admin.lastLogin = new Date();
  await admin.save();
  res.json({ success: true, token, admin: publicAdmin(admin) });
}

export function me(req, res) {
  res.json({ success: true, admin: publicAdmin(req.admin) });
}
