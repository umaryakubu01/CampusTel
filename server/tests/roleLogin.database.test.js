import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import app from '../app.js';
import Admin from '../models/Admin.js';
import Department from '../models/Department.js';

const uri = process.env.TEST_MONGODB_URI;
test('login permissions follow assigned roles; legacy and missing roles never gain dashboard access', { skip: !uri }, async t => {
  const target = new URL(uri);
  assert.equal(target.protocol, 'mongodb:');
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname));
  assert.match(target.pathname, /^\/campustel_test_[a-zA-Z0-9_-]+$/);
  target.pathname = '/campustel_test_rolelogin_' + process.pid;
  let server;
  t.after(async () => {
    try { if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); if (server) await new Promise(resolve => server.close(resolve)); }
  });
  await mongoose.connect(target.toString());
  const department = await Department.create({ name: 'Test', code: 'TST' });
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const password = 'Isolated role login password';
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}/api/admin`;
  const get = (path, token) => fetch(base + path, { headers: { Authorization: `Bearer ${token}` } });
  for (const role of ['super_admin', 'department_admin', 'security_admin', 'support_admin', 'admin', 'missing']) {
    const admin = await Admin.create({ name: 'Role Test', email: role + '@example.test', password,
      role: role === 'missing' ? 'admin' : role, ...(role === 'department_admin' ? { departmentId: department._id } : {}) });
    if (role === 'missing') await Admin.collection.updateOne({ _id: admin._id }, { $unset: { role: '' } });
    const response = await fetch(base + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: admin.email, password }) });
    assert.equal(response.status, 200);
    const { token, admin: identity } = await response.json();
    assert.equal(identity.role, role === 'missing' ? 'admin' : role);
    assert.equal((await get('/dashboard', token)).status, role === 'super_admin' ? 200 : 403);
    if (role === 'department_admin') {
      assert.equal((await get('/administrators', token)).status, 403);
      assert.equal((await get('/departments', token)).status, 200);
    }
    if (role === 'security_admin') {
      assert.equal((await get('/incidents', token)).status, 200);
      assert.equal((await get('/departments', token)).status, 403);
    }
    if (role === 'support_admin') {
      assert.equal((await get('/support', token)).status, 200);
      assert.equal((await get('/incidents', token)).status, 403);
    }
    if (role === 'super_admin') {
      const expired = jwt.sign({ adminId: String(admin._id), role }, process.env.JWT_SECRET,
        { issuer: 'campustel-admin', audience: 'campustel-dashboard', expiresIn: -1 });
      assert.equal((await get('/dashboard', expired)).status, 401);
      assert.equal((await get('/dashboard', 'invalid')).status, 401);
      await Admin.updateOne({ _id: admin._id }, { role: 'support_admin' });
      assert.equal((await get('/dashboard', token)).status, 403);
      assert.equal((await get('/support', token)).status, 200);
      await Admin.updateOne({ _id: admin._id }, { isActive: false });
      assert.equal((await get('/support', token)).status, 403);
    }
  }
});
