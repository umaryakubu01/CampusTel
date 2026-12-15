import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import app from '../app.js';
import Admin from '../models/Admin.js';
import Department from '../models/Department.js';
import AcademicSettings from '../models/AcademicSettings.js';
import ExamTimetable from '../models/ExamTimetable.js';
import { bootstrapSuperAdmin, manageAdmin } from '../services/adminManagementService.js';

const uri = process.env.TEST_MONGODB_URI;
test('Phase 1 database constraints, bootstrap, management, scoping and concurrent last-admin protection', { skip: !uri }, async t => {
  // Only explicitly configured, loopback, disposable test databases are accepted.
  const target = new URL(uri);
  assert.equal(target.protocol, 'mongodb:');
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname));
  assert.match(target.pathname, /^\/campustel_test_[a-zA-Z0-9_-]+$/);
  target.pathname = '/campustel_test_phase1_' + process.pid;
  let server;
  t.after(async () => {
    try { if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase(); }
    finally {
      await mongoose.disconnect();
      if (server) await new Promise(resolve => server.close(resolve));
    }
  });
  await mongoose.connect(target.toString());
  await Promise.all([Admin.init(), Department.init(), AcademicSettings.init(), ExamTimetable.init()]);
  const password = 'Isolated test password 42!';
  const legacy = await Admin.create({ name: 'Legacy', email: 'legacy@example.test', password });
  const hash = (await Admin.findById(legacy._id).select('+password')).password;
  assert.equal(legacy.role, 'admin');
  const bootstrap = { email: legacy.email, confirmed: 'BOOTSTRAP_SUPER_ADMIN' };
  const results = await Promise.allSettled([bootstrapSuperAdmin(bootstrap), bootstrapSuperAdmin(bootstrap)]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  const root = await Admin.findById(legacy._id);
  assert.equal(root.role, 'super_admin');
  assert.equal((await Admin.findById(root._id).select('+password')).password, hash);
  await assert.rejects(bootstrapSuperAdmin(bootstrap), { status: 409 });
  await assert.rejects(manageAdmin(root._id, { isActive: false }, String(root._id)), { status: 409 });
  const secondAttempts = await Promise.allSettled([
    manageAdmin(root._id, { name: 'Second', email: 'second@example.test', password, role: 'super_admin' }),
    manageAdmin(root._id, { name: 'Third', email: 'third@example.test', password, role: 'super_admin' }),
  ]);
  assert.equal(secondAttempts.filter(r => r.status === 'fulfilled').length, 0);
  await assert.rejects(manageAdmin(root._id, { role: 'security_admin' }, String(root._id)), { status: 409 });
  assert.equal(await Admin.countDocuments({ role: 'super_admin', isActive: true }), 1);
  const superAdmin = await Admin.findOne({ role: 'super_admin' });
  const department = await Department.create({ name: 'Test Department', code: 'TST' });
  await assert.rejects(Department.create({ name: 'Duplicate', code: 'tst' }), { code: 11000 });
  const other = await Department.create({ name: 'Other', code: 'OTH' });
  const deptAdmin = await manageAdmin(superAdmin._id, { name: 'Department', email: 'dept@example.test', password,
    role: 'department_admin', departmentId: String(department._id) });
  assert.equal(deptAdmin.mustChangePassword, true);
  await Admin.updateOne({ _id: deptAdmin._id }, { $set: { mustChangePassword: false } });
  const timetable = { departmentId: department._id, level: '100', academicSession: '2026/2027', semester: 'first',
    createdBy: superAdmin._id, updatedBy: superAdmin._id };
  await ExamTimetable.create(timetable);
  await assert.rejects(ExamTimetable.create(timetable), { code: 11000 });
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}/api/admin`;
  async function api(path, method = 'GET', body, token) {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: res.status, body: await res.json() };
  }
  const login = await api('/auth/login', 'POST', { email: superAdmin.email, password });
  assert.equal(login.status, 200);
  const token = login.body.token;
  const createdAccount = await api('/administrators', 'POST', { name: 'Security', email: 'security@example.test', password, role: 'security_admin' }, token);
  assert.equal(createdAccount.status, 201);
  assert.ok(!('password' in createdAccount.body.data));
  assert.equal((await api('/administrators', 'POST', { name: 'Invalid', email: 'invalid@example.test', password, role: 'admin' }, token)).status, 400);
  const loggedIn = await api('/auth/login', 'POST', { email: deptAdmin.email, password });
  assert.equal(loggedIn.status, 200);
  const deptToken = loggedIn.body.token;
  assert.equal((await api('/academic-settings', 'PATCH', { currentAcademicSession: '2026/2027', currentSemester: 'first' }, token)).status, 200);
  assert.equal((await api('/academic-settings', 'PATCH', { currentSemester: 'second' }, token)).status, 200);
  assert.equal(await AcademicSettings.countDocuments(), 1);
  assert.equal((await api('/academic-settings', 'PATCH', { currentSemester: 'first' }, deptToken)).status, 403);
  const listed = await api('/departments', 'GET', undefined, deptToken);
  assert.deepEqual(listed.body.data.map(d => d._id), [String(department._id)]);
  assert.equal((await api('/departments?departmentId=' + other._id, 'GET', undefined, deptToken)).status, 403);
  assert.equal((await api('/departments/' + other._id, 'PATCH', { name: 'Stolen' }, deptToken)).status, 403);
  assert.equal((await api('/administrators/' + deptAdmin._id, 'PATCH', { role: 'super_admin' }, deptToken)).status, 403);
  const accounts = await api('/administrators', 'GET', undefined, token);
  assert.ok(accounts.body.data.every(a => !('password' in a)));
  assert.equal((await api('/administrators/' + deptAdmin._id, 'PATCH', { departmentId: String(other._id) }, token)).status, 200);
  const reassigned = await api('/departments', 'GET', undefined, deptToken);
  assert.deepEqual(reassigned.body.data.map(d => d._id), [String(other._id)]);
  assert.equal((await api('/departments/' + other._id, 'PATCH', { isActive: false }, token)).status, 200);
  assert.equal((await api('/departments', 'GET', undefined, deptToken)).status, 403);
  assert.equal((await api('/administrators/' + deptAdmin._id, 'PATCH', { isActive: false }, token)).status, 200);
  assert.equal((await api('/departments', 'POST', { name: 'API Department', code: 'API' }, token)).status, 201);
  assert.equal((await api('/departments', 'POST', { name: 'Duplicate', code: 'api' }, token)).status, 409);
  assert.equal((await api('/departments', 'POST', { name: 'Invalid', code: '$bad' }, token)).status, 400);
});
