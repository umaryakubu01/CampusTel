import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import Admin from '../models/Admin.js';
import IncidentReport from '../models/IncidentReport.js';
import SupportRequest from '../models/SupportRequest.js';
import Announcement from '../models/Announcement.js';
import Opportunity from '../models/Opportunity.js';
import Information from '../models/Information.js';
import { connectDatabase } from '../config/db.js';

const uri = process.env.TEST_MONGODB_URI;
const execFileAsync = promisify(execFile);

test('admin script, authentication and protected read APIs work with real MongoDB', { skip: !uri }, async t => {
  assert.match(uri, /\/campustel_test_[a-zA-Z0-9_-]+(?:\?|$)/);
  // Separate database from the existing USSD integration test, which runs concurrently.
  const testUri = new URL(uri);
  testUri.pathname = '/campustel_test_admin_' + process.pid;
  process.env.MONGODB_URI = testUri.toString();
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.JWT_EXPIRES_IN = '8h';
  let server;
  t.after(async () => {
    try {
      if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
      if (server) await new Promise(resolve => server.close(resolve));
    }
  });
  await connectDatabase();
  await Promise.all([Admin.init(), IncidentReport.init(), SupportRequest.init()]);
  const password = 'Disposable-test password 42!';
  const createAdmin = (overrides = {}) => execFileAsync(process.execPath, ['scripts/createAdmin.js'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, ADMIN_NAME: 'Test Admin', ADMIN_EMAIL: '  ADMIN@EXAMPLE.TEST ', ADMIN_PASSWORD: password, ...overrides },
  });
  const created = await createAdmin();
  assert.match(created.stdout, /Admin created successfully/);
  assert.ok(!(created.stdout + created.stderr).includes(password));
  assert.match((await createAdmin()).stdout, /Admin already exists/);
  assert.equal(await Admin.countDocuments(), 1);
  const admin = await Admin.findOne({ email: 'admin@example.test' }).select('+password');
  assert.notEqual(admin.password, password);
  assert.match(admin.password, /^\$2[aby]\$12\$/);
  assert.equal(await admin.comparePassword(password), true);
  assert.equal((await Admin.findById(admin._id)).password, undefined);
  const originalHash = admin.password;
  admin.name = 'Updated Admin';
  await admin.save();
  assert.equal((await Admin.findById(admin._id).select('+password')).password, originalHash);
  await assert.rejects(createAdmin({ ADMIN_PASSWORD: 'short' }), error => {
    assert.ok(!error.stdout.includes('short'));
    assert.match(error.stderr, /Invalid fields: password/);
    return true;
  });
  assert.equal(await Admin.countDocuments(), 1);

  // Explicit test-only migration; legacy create-admin intentionally grants no privileges.
  await Admin.updateOne({ _id: admin._id }, { role: 'super_admin' });

  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let requests = 0;
  async function request(path, { token, body, method = body ? 'POST' : 'GET' } = {}) {
    requests++;
    const response = await fetch(base + '/api/admin' + path, {
      method,
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.text();
    return { status: response.status, data, headers: response.headers };
  }
  const protectedPaths = ['/auth/me', '/dashboard', '/incidents', '/incidents/' + admin._id,
    '/support', '/support/' + admin._id, '/announcements', '/opportunities', '/information'];
  for (const path of protectedPaths) assert.equal((await request(path)).status, 401);
  assert.equal((await request('/auth/me', { token: 'bad' })).status, 401);

  const credentials = { email: ' ADMIN@EXAMPLE.TEST ', password };
  const result = await request('/auth/login', { body: credentials });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  const { token } = result.data;
  assert.ok(token);
  assert.deepEqual(Object.keys(result.data.admin).sort(), ['email', 'id', 'mustChangePassword', 'name', 'role']);
  assert.ok(!JSON.stringify(result.data).includes(password));
  assert.ok((await Admin.findById(admin._id)).lastLogin instanceof Date);
  assert.equal((await Admin.findById(admin._id).select('+password')).password, originalHash);
  const identity = await request('/auth/me', { token });
  assert.equal(identity.status, 200);
  assert.deepEqual(identity.data.admin, result.data.admin);
  const wrong = await request('/auth/login', { body: { ...credentials, password: 'wrong password' } });
  const missing = await request('/auth/login', { body: { email: 'missing@example.test', password } });
  assert.equal(wrong.status, 401);
  assert.equal(missing.status, 401);
  assert.deepEqual(wrong.data, missing.data);
  assert.equal((await request('/auth/login', { body: { email: { $ne: null }, password } })).status, 400);
  const expired = jwt.sign({ adminId: String(admin._id), role: 'admin' }, process.env.JWT_SECRET, {
    issuer: 'campustel-admin', audience: 'campustel-dashboard', expiresIn: -1,
  });
  assert.equal((await request('/auth/me', { token: expired })).status, 401);
  await Admin.updateOne({ _id: admin._id }, { isActive: false });
  assert.equal((await request('/auth/login', { body: credentials })).status, 403);
  assert.equal((await request('/auth/me', { token })).status, 403);
  assert.equal((await request('/dashboard', { token })).status, 403);
  await Admin.updateOne({ _id: admin._id }, { isActive: true });

  const incidents = [];
  const support = [];
  for (let i = 0; i < 12; i++) {
    incidents.push({
      reference: i === 0 ? 'CT-literal.*' : 'CT-TEST' + i, phoneNumber: '+2348012345678',
      incidentType: i % 2 ? 'Theft' : 'Accident', location: i % 2 ? 'Male Hostel - Block A' : 'Library',
      status: ['pending', 'reviewing', 'resolved'][i % 3], createdAt: new Date(2026, 0, i + 1),
    });
    support.push({
      ticket: 'SUP-TEST' + i, phoneNumber: '+2348012345678', topic: i % 2 ? 'Payment' : 'Hostel',
      status: ['open', 'in_progress', 'closed'][i % 3], createdAt: new Date(2026, 0, i + 1),
    });
  }
  await IncidentReport.insertMany(incidents);
  await SupportRequest.insertMany(support);
  await Announcement.create([
    { title: 'Active notice', category: 'academic', message: 'Current' },
    { title: 'Inactive notice', category: 'exam', message: 'Old', isActive: false },
  ]);
  await Opportunity.create([
    { title: 'Active opportunity', type: 'scholarship', description: 'Apply', deadline: new Date() },
    { title: 'Inactive opportunity', type: 'internship', description: 'Old', deadline: new Date(), isActive: false },
  ]);
  await Information.create({ category: 'portal_help', title: 'Portal', content: 'Contact ICT' });

  const dashboard = await request('/dashboard', { token });
  assert.equal(dashboard.status, 200);
  assert.deepEqual(dashboard.data.stats, {
    incidents: { total: 12, pending: 4, reviewing: 4, resolved: 4 },
    support: { total: 12, open: 4, inProgress: 4, closed: 4 },
    announcements: { active: 1 }, opportunities: { active: 1 },
  });
  assert.equal(dashboard.data.recentIncidents.length, 5);
  assert.equal(dashboard.data.recentSupportRequests.length, 5);
  assert.equal(dashboard.data.recentIncidents[0].reference, 'CT-TEST11');
  assert.equal(dashboard.data.recentSupportRequests[0].ticket, 'SUP-TEST11');

  const page = await request('/incidents?page=2&limit=5', { token });
  assert.equal(page.status, 200);
  assert.deepEqual(page.data.pagination, { page: 2, limit: 5, total: 12, pages: 3 });
  assert.equal(page.data.data.length, 5);
  assert.equal(page.data.data[0].reference, 'CT-TEST6');
  const filtered = await request('/incidents?status=pending&type=Theft', { token });
  assert.equal(filtered.data.pagination.total, 2);
  assert.ok(filtered.data.data.every(item => item.status === 'pending' && item.incidentType === 'Theft'));
  assert.equal((await request('/incidents?search=Library', { token })).data.pagination.total, 0);
  assert.equal((await request('/incidents?search=' + encodeURIComponent('.*'), { token })).data.pagination.total, 1);
  assert.equal((await request('/incidents?limit=1000000', { token })).data.pagination.limit, 100);
  for (const query of ['page=0', 'limit=-1', 'status=bad', 'type=bad', 'search=a&search=b']) {
    assert.equal((await request('/incidents?' + query, { token })).status, 400);
  }
  const detail = await request('/incidents/' + page.data.data[0]._id, { token });
  assert.equal(detail.status, 200);
  assert.equal(detail.data.data.reference, 'CT-TEST6');
  for (const id of ['bad', new mongoose.Types.ObjectId().toString()]) {
    assert.equal((await request('/incidents/' + id, { token })).status, 404);
    assert.equal((await request('/support/' + id, { token })).status, 404);
  }
  const supportPage = await request('/support?page=2&limit=5&search=SUP-TEST', { token });
  assert.equal(supportPage.data.data.length, 5);
  assert.equal(supportPage.data.pagination.total, 12);
  assert.equal((await request('/support?status=in_progress&topic=Payment', { token })).data.pagination.total, 2);
  assert.equal((await request('/support?search=' + encodeURIComponent('.*'), { token })).data.pagination.total, 0);
  assert.equal((await request('/support/' + supportPage.data.data[0]._id, { token })).status, 200);
  for (const path of ['/announcements?category=academic&isActive=true',
    '/opportunities?type=scholarship&isActive=true', '/information?category=portal_help']) {
    const content = await request(path, { token });
    assert.equal(content.status, 200);
    assert.equal(content.data.pagination.total, 1);
  }
  for (const path of ['/announcements', '/opportunities', '/information', '/incidents', '/support']) {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      // Phase 4D now accepts content POST; an empty body is invalid.
      const contentCreate = method === 'POST' && ['/announcements', '/opportunities', '/information'].includes(path);
      assert.equal((await request(path, { token, method })).status, contentCreate ? 400 : 404);
    }
  }
  assert.equal((await request('/auth/register', { body: credentials })).status, 404);
  await Admin.deleteOne({ _id: admin._id });
  assert.equal((await request('/auth/me', { token })).status, 401);
  // Public USSD remains usable without a JWT.
  const ussd = await fetch(base + '/api/ussd', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: '1' }),
  });
  assert.equal(ussd.status, 200);
  assert.match(await ussd.text(), /^CON CampusTel/);
  console.log(`Verified admin script and ${requests} admin HTTP requests against disposable MongoDB.`);
});
