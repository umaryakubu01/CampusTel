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
  const token = jwt.sign({ adminId: String(admin._id), role: admin.role, ver: admin.tokenVersion || 0 }, secret, {
    ...options, algorithm: 'HS256',
  });
  admin.lastLogin = new Date();
  await admin.save();
  res.json({ success: true, token, admin: publicAdmin(admin) });
}

export function me(req, res) {
  res.json({ success: true, admin: publicAdmin(req.admin) });
}

export async function changePassword(req, res) {
  const { currentPassword, newPassword, confirmPassword } = req.body || {};
  if (!req.admin.mustChangePassword) return res.status(409).json({ success: false, message: 'Password change is not required.' });
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || typeof confirmPassword !== 'string'
    || newPassword !== confirmPassword || newPassword.length < 12 || Buffer.byteLength(newPassword, 'utf8') > 72
    || !/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/\d/.test(newPassword)
    || !/[^A-Za-z0-9]/.test(newPassword)) {
    return res.status(400).json({ success: false, message: 'Use 12–72 UTF-8 bytes with upper- and lowercase letters, a number and a symbol; confirmation must match.' });
  }
  const record = await Admin.findById(req.admin._id).select('+password');
  if (!record || !await record.comparePassword(currentPassword)) {
    return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
  }
  if (await record.comparePassword(newPassword)) {
    return res.status(400).json({ success: false, message: 'Choose a password different from your temporary password.' });
  }
  const password = await bcrypt.hash(newPassword, 12);
  const result = await Admin.updateOne({ _id: record._id, password: record.password,
    tokenVersion: record.tokenVersion || 0, mustChangePassword: true },
  { $set: { password, mustChangePassword: false }, $inc: { tokenVersion: 1 } });
  if (!result.modifiedCount) return res.status(409).json({ success: false, message: 'Account changed. Sign in again.' });
  const { secret, ...options } = jwtSettings();
  const token = jwt.sign({ adminId: String(record._id), role: record.role, ver: (record.tokenVersion || 0) + 1 }, secret,
    { ...options, algorithm: 'HS256' });
  res.json({ success: true, token, admin: publicAdmin({ ...record.toObject(), mustChangePassword: false }) });
}
