import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import app from '../app.js';
import Admin from '../models/Admin.js';
import Department from '../models/Department.js';
import AcademicSettings from '../models/AcademicSettings.js';
import ExamTimetable from '../models/ExamTimetable.js';
import DepartmentContact from '../models/DepartmentContact.js';
import IncidentReport from '../models/IncidentReport.js';
import SupportRequest from '../models/SupportRequest.js';
import Announcement from '../models/Announcement.js';
import { enforceDepartmentScope } from '../middleware/adminRoles.js';
import { bootstrapSuperAdmin, protectLastSuperAdmin, fields } from '../services/adminManagementService.js';
const id = () => new mongoose.Types.ObjectId();
const response = () => ({ statusCode: 200, status(n) { this.statusCode = n; return this; }, json(body) { this.body = body; return this; } });

test('departments normalize codes, validate fields and declare a unique code index', async () => {
  const department = new Department({ name: ' Mathematics ', code: ' mth ' });
  await department.validate();
  assert.equal(department.code, 'MTH');
  assert.equal(Department.findOne({ code: 'mth' }).cast().code, 'MTH');
  assert.ok(Department.schema.indexes().some(([keys, options]) => keys.code === 1 && options.unique));
  for (const code of ['', 'A', '12', 'A B', '$bad', 'A'.repeat(21)]) {
    await assert.rejects(new Department({ name: 'Test', code }).validate());
  }
});

test('academic singleton and timetable publication, entry and date validation', async () => {
  const base = { currentAcademicSession: '2026/2027', currentSemester: 'first', updatedBy: id() };
  await new AcademicSettings(base).validate();
  for (const override of [{ _id: 'other' }, { currentAcademicSession: '2026/2028' }, { currentSemester: 'summer' }]) {
    await assert.rejects(new AcademicSettings({ ...base, ...override }).validate());
  }
  const entry = { courseCode: 'MTH101', courseTitle: 'Algebra', examDate: '2026-12-01', startTime: '09:00', endTime: '11:00', venue: 'Hall' };
  const timetable = { departmentId: id(), level: '100', academicSession: '2026/2027', semester: 'first', createdBy: id(), updatedBy: id(), entries: [entry] };
  await new ExamTimetable(timetable).validate();
  for (const override of [{ entries: [entry, entry] }, { status: 'published' },
    ...[{ examDate: '2026-02-30' }, { startTime: '25:00' }, { endTime: '08:00' }, { venue: '' }].map(e => ({ entries: [{ ...entry, ...e }] }))]) {
    await assert.rejects(new ExamTimetable({ ...timetable, ...override }).validate());
  }
  await new ExamTimetable({ ...timetable, status: 'published', publishedAt: new Date(), publishedBy: id() }).validate();
});

test('contacts require adviser level and expose only approved public fields', async () => {
  const contact = { departmentId: id(), contactType: 'Level Adviser', name: 'Adviser', officialPhone: '+2348012345678', officeLocation: 'Office', createdBy: id(), updatedBy: id() };
  await assert.rejects(new DepartmentContact(contact).validate());
  await new DepartmentContact({ ...contact, level: '100' }).validate();
  const query = DepartmentContact.findPublic(contact.departmentId);
  assert.deepEqual(query.getFilter(), { departmentId: contact.departmentId, isActive: true, status: 'approved' });
  assert.equal(query.projection().createdBy, undefined);
  assert.equal(query.projection().officialPhone, 1);
  assert.throws(() => DepartmentContact.findPublic({ $ne: null }));
});

test('department assignments require an active department and other roles cannot retain assignments', async t => {
  let active = true;
  t.mock.method(Department, 'exists', () => ({ session: async () => active }));
  const base = { name: 'Test', email: 'test@example.test', password: 'Long-test-password', role: 'department_admin', departmentId: id() };
  await new Admin(base).validate();
  active = false;
  await assert.rejects(new Admin(base).validate());
  await assert.rejects(new Admin({ ...base, role: 'security_admin' }).validate());
  await assert.rejects(new Admin({ ...base, departmentId: undefined }).validate());
});

test('department scope rejects body, query and URL overrides and supplies server-owned filter', async t => {
  const own = id();
  t.mock.method(Department, 'exists', async () => true);
  const req = { admin: { role: 'department_admin', departmentId: own } };
  for (const field of ['body', 'query', 'params']) {
    for (const value of [String(id()), { $ne: null }, [String(own)]]) {
      const res = response();
      await enforceDepartmentScope({ ...req, [field]: { departmentId: value } }, res, () => assert.fail());
      assert.equal(res.statusCode, 403);
    }
  }
  await enforceDepartmentScope(req, response(), () => {});
  assert.deepEqual(req.departmentScope, { departmentId: own });
});

test('bootstrap requires explicit confirmation; last-super-admin guard rejects demotion and deactivation', async t => {
  await assert.rejects(bootstrapSuperAdmin({ email: 'someone@example.test' }), { status: 400 });
  const record = { role: 'super_admin', isActive: true };
  for (const values of [{ role: 'support_admin' }, { isActive: false }]) {
    await assert.rejects(protectLastSuperAdmin(record, values), { status: 409 });
  }
  await protectLastSuperAdmin(record, { role: 'super_admin' });
  assert.throws(() => fields({ role: 'super_admin', password: 'secret' }, ['role']), { status: 400 });
});

test('HTTP permissions cover protected routes, live role changes, announcements and CORS', async t => {
  const original = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  t.after(() => { if (original === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = original; });
  const own = id();
  let role = 'department_admin';
  t.mock.method(Admin, 'findById', async () => ({ _id: id(), role, isActive: true, departmentId: own }));
  t.mock.method(Department, 'exists', async () => true);
  t.mock.method(Department, 'find', filter => {
    assert.deepEqual(filter, { _id: own, isActive: true });
    return { sort: () => ({ lean: async () => [] }) };
  });
  t.mock.method(AcademicSettings, 'findById', () => ({ lean: async () => null }));
  for (const Model of [IncidentReport, SupportRequest, Announcement]) {
    t.mock.method(Model, 'find', filter => {
      if (Model === Announcement && role === 'department_admin') assert.ok(filter.$or);
      return { sort: () => ({ skip: () => ({ limit: () => ({ lean: async () => [] }) }) }) };
    });
    t.mock.method(Model, 'countDocuments', async () => 0);
    if (Model !== Announcement) t.mock.method(Model, 'findById', async () => ({
      _id: id(), status: Model === IncidentReport ? 'pending' : 'open',
    }));
  }
  const token = jwt.sign({ adminId: String(id()), role: 'admin' }, process.env.JWT_SECRET,
    { expiresIn: '1h', issuer: 'campustel-admin', audience: 'campustel-dashboard' });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function request(path, method = 'GET', body) {
    const res = await fetch(base + '/api/admin' + path, {
      method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    return res.status;
  }
  for (const path of ['/incidents', '/support', '/dashboard', '/opportunities', '/information', '/administrators']) {
    assert.equal(await request(path), 403, path);
  }
  assert.equal(await request('/departments'), 200);
  assert.equal(await request('/departments?departmentId=' + id()), 403);
  assert.equal(await request('/academic-settings'), 200);
  assert.equal(await request('/academic-settings', 'PATCH', { currentSemester: 'second' }), 403);
  assert.equal(await request('/administrators/' + id(), 'PATCH', { role: 'super_admin' }), 403);
  assert.equal(await request('/announcements?isActive=false'), 200);
  assert.equal(await request('/announcements', 'POST', { title: 'No' }), 400);
  role = 'security_admin';
  assert.equal(await request('/incidents'), 200);
  assert.equal(await request('/support'), 403);
  assert.equal(await request('/incidents/' + id() + '/status', 'PATCH', { status: 'pending' }), 200);
  assert.equal(await request('/support/' + id() + '/status', 'PATCH', { status: 'open' }), 403);
  assert.equal(await request('/departments'), 403);
  role = 'support_admin';
  assert.equal(await request('/support'), 200);
  assert.equal(await request('/support/' + id() + '/status', 'PATCH', { status: 'open' }), 200);
  assert.equal(await request('/incidents/' + id() + '/status', 'PATCH', { status: 'pending' }), 403);
  assert.equal(await request('/incidents'), 403);
  role = 'admin';
  assert.equal(await request('/auth/me'), 200);
  assert.equal(await request('/academic-settings'), 403);
  role = 'super_admin';
  assert.equal(await request('/incidents'), 200);
  assert.equal(await request('/support'), 200);
  for (const origin of ['http://localhost:5173', 'https://untrusted.example']) {
    const res = await fetch(base, { headers: { Origin: origin } });
    assert.equal(res.headers.get('access-control-allow-origin'), origin.includes('localhost') ? origin : null);
  }
});
