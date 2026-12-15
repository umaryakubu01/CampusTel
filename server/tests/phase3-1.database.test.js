import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import app from '../app.js';
import Admin from '../models/Admin.js';
import Department from '../models/Department.js';
import CampusContact from '../models/CampusContact.js';
import IncidentReport from '../models/IncidentReport.js';
import SupportRequest from '../models/SupportRequest.js';
import { manageAdmin, transferSuperAdmin, bootstrapSuperAdmin } from '../services/adminManagementService.js';

const uri = process.env.TEST_MONGODB_URI;
test('Phase 3.1 contact roles, public menus, recent work, first login and sole Super Admin', { skip: !uri, timeout: 90000 }, async t => {
  const target = new URL(uri);
  assert.equal(target.protocol, 'mongodb:');
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname));
  assert.match(target.pathname, /^\/campustel_test_[a-zA-Z0-9_-]+$/);
  target.pathname = '/campustel_test_phase31_' + process.pid;
  let server;
  t.after(async () => {
    try { if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); if (server) await new Promise(resolve => server.close(resolve)); }
  });
  await mongoose.connect(target.toString());
  await Promise.all([Admin.init(), Department.init(), CampusContact.init(), IncidentReport.init(), SupportRequest.init()]);
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const password = 'Temporary Password 42!';
  const root = await Admin.create({ name: 'Root', email: 'root31@example.test', password, role: 'super_admin' });
  const department = await Department.create({ name: 'Test Department', code: 'TST' });
  const [security, support, dept] = await Promise.all([
    manageAdmin(root._id, { name: 'Security', email: 'security31@example.test', password, role: 'security_admin' }),
    manageAdmin(root._id, { name: 'Support', email: 'support31@example.test', password, role: 'support_admin' }),
    manageAdmin(root._id, { name: 'Department', email: 'department31@example.test', password, role: 'department_admin', departmentId: String(department._id) }),
  ]);
  assert.ok([security, support, dept].every(value => value.mustChangePassword));
  assert.equal(root.mustChangePassword, false);
  const secondAttempts = await Promise.allSettled([
    manageAdmin(root._id, { name: 'Second', email: 'second31@example.test', password, role: 'super_admin' }),
    manageAdmin(root._id, { name: 'Third', email: 'third31@example.test', password, role: 'super_admin' }),
  ]);
  assert.equal(secondAttempts.filter(value => value.status === 'fulfilled').length, 0);
  await assert.rejects(Admin.create({ name: 'Direct', email: 'direct31@example.test', password, role: 'super_admin' }), { code: 11000 });
  await assert.rejects(bootstrapSuperAdmin({ email: security.email, confirmed: 'BOOTSTRAP_SUPER_ADMIN' }), { status: 409 });
  await assert.rejects(manageAdmin(root._id, { isActive: false }, String(root._id)), { status: 409 });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, method = 'GET', body, token) {
    const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text() };
  }
  const api = (path, method, body, token) => request('/api/admin' + path, method, body, token);
  const ussd = (text, sessionId = 'phase31') => request('/api/ussd', 'POST', { sessionId, phoneNumber: '+2348000000000', text });
  async function login(email, secret = password) {
    return api('/auth/login', 'POST', { email, password: secret });
  }
  const rootLogin = await login(root.email); const rootToken = rootLogin.body.token;
  assert.equal(rootLogin.body.admin.mustChangePassword, false);
  const tempLogin = await login(security.email); const tempToken = tempLogin.body.token;
  assert.equal(tempLogin.body.admin.mustChangePassword, true);
  assert.equal((await api('/auth/me', 'GET', undefined, tempToken)).status, 200);
  assert.equal((await api('/overview', 'GET', undefined, tempToken)).body.code, 'PASSWORD_CHANGE_REQUIRED');
  assert.equal((await api('/security-contacts', 'GET', undefined, tempToken)).status, 403);
  assert.equal((await api('/auth/change-password', 'POST', { currentPassword: password, newPassword: password, confirmPassword: password }, tempToken)).status, 400);
  assert.equal((await api('/auth/change-password', 'POST', { currentPassword: 'wrong', newPassword: 'Strong New Password 42!', confirmPassword: 'Strong New Password 42!' }, tempToken)).status, 400);
  const changed = await api('/auth/change-password', 'POST', { currentPassword: password,
    newPassword: 'Strong New Password 42!', confirmPassword: 'Strong New Password 42!' }, tempToken);
  assert.equal(changed.status, 200);
  const securityToken = changed.body.token;
  assert.equal(changed.body.admin.mustChangePassword, false);
  assert.equal((await api('/overview', 'GET', undefined, tempToken)).status, 401);
  assert.equal((await login(security.email)).status, 401);
  assert.equal((await login(security.email, 'Strong New Password 42!')).status, 200);
  const supportLogin = await login(support.email); const deptLogin = await login(dept.email);
  for (const [token, oldSecret] of [[supportLogin.body.token, password], [deptLogin.body.token, password]]) {
    const response = await api('/auth/change-password', 'POST', { currentPassword: oldSecret,
      newPassword: 'Another New Password 42!', confirmPassword: 'Another New Password 42!' }, token);
    assert.equal(response.status, 200);
    if (token === supportLogin.body.token) supportLogin.body.token = response.body.token;
    else deptLogin.body.token = response.body.token;
  }
  const supportToken = supportLogin.body.token, deptToken = deptLogin.body.token;
  assert.equal((await api('/overview', 'GET', undefined, deptToken)).status, 200);
  assert.equal((await api('/security-contacts', 'GET', undefined, deptToken)).status, 403);
  assert.equal((await api('/security-contacts', 'GET', undefined, supportToken)).status, 403);
  assert.equal((await api('/support-contacts', 'GET', undefined, securityToken)).status, 403);
  assert.equal((await ussd('1*3')).body, 'CON Emergency Services\n\n1. Report an Incident\n2. Important Contacts\n0. Back');
  assert.match((await ussd('2*3')).body, /1\. Kai Rahoton Matsala\n2\. Muhimman Lambobin Tuntuba/);
  assert.match((await ussd('1*3*2')).body, /No published emergency contacts/);
  const securityContact = { category: 'Campus Security', name: 'Campus Security Office', officialPhone: '+2348012345678', location: 'Main Gate', hours: '24 hours' };
  const createdSecurity = await api('/security-contacts', 'POST', securityContact, securityToken);
  assert.equal(createdSecurity.status, 201);
  const securityId = createdSecurity.body.data._id;
  assert.equal((await ussd('1*3*2')).body.includes('No published emergency contacts'), true);
  assert.equal((await api('/security-contacts/' + securityId + '/publication', 'PATCH', { status: 'published' }, securityToken)).status, 200);
  assert.match((await ussd('1*3*2')).body, /1\. Campus Security/);
  assert.match((await ussd('1*3*2*1')).body, /Campus Security Office/);
  assert.match((await ussd('2*3*2*1')).body, /Campus Security Office/);
  assert.equal((await api('/security-contacts/' + securityId, 'PATCH', { isActive: false }, rootToken)).status, 200);
  assert.match((await ussd('1*3*2')).body, /No published emergency contacts/);
  assert.equal((await api('/security-contacts/' + securityId, 'PATCH', { isActive: true }, securityToken)).status, 200);
  assert.equal((await api('/security-contacts', 'POST', { ...securityContact, name: 'Duplicate' }, rootToken)).status, 201);
  const securityList = await api('/security-contacts?search=Campus&status=published', 'GET', undefined, rootToken);
  assert.equal(securityList.status, 200);
  assert.equal(securityList.body.pagination.total, 1);
  const supportContact = { category: 'Student Affairs', name: 'Student Affairs Desk', officialPhone: '+2348012345679', location: 'Student Centre' };
  const createdSupport = await api('/support-contacts', 'POST', supportContact, supportToken);
  assert.equal(createdSupport.status, 201);
  assert.match((await ussd('1*4*5')).body, /Contact information is not available/);
  assert.equal((await api('/support-contacts/' + createdSupport.body.data._id + '/publication', 'PATCH', { status: 'published' }, rootToken)).status, 200);
  assert.match((await ussd('1*4*5')).body, /Student Affairs Desk/);
  assert.equal((await api('/support-contacts/' + createdSupport.body.data._id, 'PATCH', { isActive: false }, supportToken)).status, 200);
  assert.match((await ussd('1*4*5')).body, /Contact information is not available/);
  assert.equal((await api('/support-contacts', 'POST', supportContact, securityToken)).status, 403);
  assert.equal((await api('/security-contacts', 'POST', securityContact, supportToken)).status, 403);
  await IncidentReport.create([{ reference: 'CT-RECENT01', phoneNumber: '+2348000000000', incidentType: 'Theft', location: 'Library', status: 'pending' },
    { reference: 'CT-RECENT02', phoneNumber: '+2348000000000', incidentType: 'Accident', location: 'Hostel', status: 'resolved' }]);
  await SupportRequest.create([{ ticket: 'SUP-RECENT01', phoneNumber: '+2348000000000', topic: 'Payment', status: 'open' },
    { ticket: 'SUP-RECENT02', phoneNumber: '+2348000000000', topic: 'Hostel', status: 'closed' }]);
  const securityOverview = await api('/overview', 'GET', undefined, securityToken);
  assert.deepEqual(securityOverview.body.data.stats, { total: 2, pending: 1, reviewing: 0, resolved: 1, administrators: 1, medicalContacts: 0 });
  assert.equal(securityOverview.body.data.recentIncidents.length, 2);
  assert.ok(new Date(securityOverview.body.data.recentIncidents[0].createdAt) >= new Date(securityOverview.body.data.recentIncidents[1].createdAt));
  assert.ok(!('recentSupportRequests' in securityOverview.body.data));
  const supportOverview = await api('/overview', 'GET', undefined, supportToken);
  assert.deepEqual(supportOverview.body.data.stats, { total: 2, open: 1, inProgress: 0, closed: 1, administrators: 1 });
  assert.equal(supportOverview.body.data.recentSupportRequests.length, 2);
  assert.ok(!('recentIncidents' in supportOverview.body.data));
  assert.equal((await api('/overview?view=security', 'GET', undefined, rootToken)).body.data.recentIncidents.length, 2);
  assert.equal((await api('/overview?view=support', 'GET', undefined, rootToken)).body.data.recentSupportRequests.length, 2);
  const transferred = await transferSuperAdmin({ fromEmail: root.email, toEmail: security.email, confirmed: 'TRANSFER_SUPER_ADMIN' });
  assert.equal(transferred.role, 'super_admin');
  assert.equal(await Admin.countDocuments({ role: 'super_admin' }), 1);
  assert.equal((await Admin.findById(root._id)).isActive, false);
  assert.equal((await api('/dashboard', 'GET', undefined, rootToken)).status, 403);
});
