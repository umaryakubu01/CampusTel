import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import ExcelJS from 'exceljs';
import app from '../app.js';
import Admin from '../models/Admin.js';
import Department from '../models/Department.js';
import AcademicSettings from '../models/AcademicSettings.js';
import ExamTimetable from '../models/ExamTimetable.js';
import DepartmentContact from '../models/DepartmentContact.js';

const uri = process.env.TEST_MONGODB_URI;
test('Phase 2 scoped timetables, imports, publication, contacts and role overviews', { skip: !uri, timeout: 90000 }, async t => {
  const target = new URL(uri);
  assert.equal(target.protocol, 'mongodb:');
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname));
  assert.match(target.pathname, /^\/campustel_test_[a-zA-Z0-9_-]+$/);
  target.pathname = '/campustel_test_phase2_' + process.pid;
  let server;
  t.after(async () => {
    try { if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); if (server) await new Promise(resolve => server.close(resolve)); }
  });
  await mongoose.connect(target.toString());
  await Promise.all([Admin.init(), Department.init(), ExamTimetable.init(), DepartmentContact.init()]);
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const [a, b] = await Department.create([{ name: 'Test A', code: 'TSA' }, { name: 'Test B', code: 'TSB' }]);
  const password = 'Isolated Phase Two Password!';
  const [root, deptA, deptB, security, support] = await Promise.all([
    Admin.create({ name: 'Root', email: 'root@example.test', password, role: 'super_admin' }),
    Admin.create({ name: 'A Admin', email: 'a@example.test', password, role: 'department_admin', departmentId: a._id }),
    Admin.create({ name: 'B Admin', email: 'b@example.test', password, role: 'department_admin', departmentId: b._id }),
    Admin.create({ name: 'Security', email: 'security@example.test', password, role: 'security_admin' }),
    Admin.create({ name: 'Support', email: 'support@example.test', password, role: 'support_admin' }),
  ]);
  await AcademicSettings.create({ currentAcademicSession: '2026/2027', currentSemester: 'first', updatedBy: root._id });
  const sign = admin => jwt.sign({ adminId: String(admin._id), role: admin.role }, process.env.JWT_SECRET,
    { issuer: 'campustel-admin', audience: 'campustel-dashboard', expiresIn: '1h' });
  const tokens = { root: sign(root), a: sign(deptA), b: sign(deptB), security: sign(security), support: sign(support) };
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}/api/admin`;
  async function api(path, identity, method = 'GET', body, raw = false) {
    const response = await fetch(base + path, { method,
      headers: { Authorization: `Bearer ${tokens[identity]}`, 'Content-Type': raw ? 'application/octet-stream' : 'application/json' },
      ...(body === undefined ? {} : { body: raw ? body : JSON.stringify(body) }) });
    return { status: response.status, body: response.headers.get('content-type')?.includes('application/json') ? await response.json() : await response.arrayBuffer() };
  }
  assert.equal((await api('/overview', 'root')).body.data.stats.departments, 2);
  assert.equal((await api('/overview', 'a')).body.data.department.code, 'TSA');
  assert.equal((await api('/overview', 'b')).body.data.department.code, 'TSB');
  assert.deepEqual((await api('/overview', 'security')).body.data.stats, { total: 0, pending: 0, reviewing: 0, resolved: 0, administrators: 1, medicalContacts: 0 });
  assert.deepEqual((await api('/overview', 'support')).body.data.stats, { total: 0, open: 0, inProgress: 0, closed: 0, administrators: 1 });
  assert.equal((await api('/overview', 'root')).body.data.stats.administrators, 5);
  assert.equal((await api('/timetables', 'security')).status, 403);
  assert.equal((await api('/contacts', 'support')).status, 403);
  const exam = { courseCode: 'TSA101', courseTitle: 'Foundations', examDate: '2026-12-01', startTime: '09:00', endTime: '11:00', venue: 'Hall A' };
  assert.equal((await api('/timetables', 'a', 'POST', { departmentId: String(b._id), level: '100' })).status, 403);
  assert.equal((await api('/timetables', 'a', 'POST', { level: '100', entries: [exam, exam] })).status, 400);
  assert.equal((await api('/timetables', 'a', 'POST', { level: '100', entries: [exam, { ...exam, courseCode: 'TSA102', startTime: '10:00' }] })).status, 400);
  assert.equal((await api('/timetables', 'a', 'POST', { level: '100', entries: [{ ...exam, examDate: '2026-02-30' }] })).status, 400);
  const created = await api('/timetables', 'a', 'POST', { level: '100', entries: [exam] });
  assert.equal(created.status, 201);
  const id = created.body.data._id;
  assert.equal(created.body.data.departmentId, String(a._id));
  assert.equal(created.body.data.academicSession, '2026/2027');
  assert.equal(created.body.data.status, 'draft');
  assert.equal((await api('/timetables', 'a', 'POST', { level: '100' })).status, 409);
  assert.equal((await api('/timetables/' + id, 'b')).status, 404);
  assert.equal((await api('/timetables/' + id, 'b', 'PATCH', { level: '200' })).status, 404);
  assert.equal((await api('/timetables?departmentId=' + b._id, 'a')).status, 403);
  assert.equal((await api('/timetables/' + id, 'root')).status, 404);
  assert.equal((await api('/overview', 'a')).body.data.stats.draftTimetables, 1);
  const csv = Buffer.from('Course Code,Course Title,Exam Date (YYYY-MM-DD),Start Time (HH:mm),End Time (HH:mm),Venue\nTSA201,Second course,2026-12-01,11:00,12:00,Hall A\n');
  const preview = await api('/timetables/import-preview?filename=plan.csv', 'a', 'POST', csv, true);
  assert.equal(preview.status, 200);
  assert.equal(preview.body.valid, true);
  assert.equal(preview.body.entries[0].courseCode, 'TSA201');
  const invalidCsv = Buffer.from('Course Code,Course Title,Exam Date (YYYY-MM-DD),Start Time (HH:mm),End Time (HH:mm),Venue\nBAD101,Wrong,2026-02-30,11:00,12:00,Hall A\n');
  const invalid = await api('/timetables/import-preview?filename=plan.csv', 'a', 'POST', invalidCsv, true);
  assert.equal(invalid.body.valid, false);
  assert.deepEqual(invalid.body.errors.map(error => error.row), [2]);
  assert.equal((await api('/timetables/import-preview?filename=plan.txt', 'a', 'POST', csv, true)).status, 400);
  const csvTemplate = await api('/timetables/template?format=csv', 'a');
  assert.equal(csvTemplate.status, 200);
  assert.match(Buffer.from(csvTemplate.body).toString(), /Course Code/);
  const xlsxTemplate = await api('/timetables/template?format=xlsx', 'a');
  assert.equal(xlsxTemplate.status, 200);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Buffer.from(xlsxTemplate.body));
  workbook.worksheets[0].addRow(['TSA202', 'Another course', '2026-12-02', '09:00', '11:00', 'Hall B']);
  const xlsx = Buffer.from(await workbook.xlsx.writeBuffer());
  const excelPreview = await api('/timetables/import-preview?filename=plan.xlsx', 'a', 'POST', xlsx, true);
  assert.equal(excelPreview.body.valid, true);
  assert.equal(excelPreview.body.entries[0].courseCode, 'TSA202');
  const saved = await api('/timetables/' + id, 'a', 'PATCH', { entries: preview.body.entries });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.data.entries.length, 1);
  assert.equal((await api('/timetables/' + id + '/publication', 'a', 'PATCH', { status: 'published' })).status, 200);
  assert.equal((await api('/timetables/' + id, 'root')).status, 200);
  assert.equal((await api('/timetables/' + id, 'a', 'PATCH', { entries: [exam] })).status, 409);
  assert.equal((await api('/overview', 'a')).body.data.stats.publishedTimetables, 1);
  assert.equal((await api('/timetables/' + id + '/publication', 'a', 'PATCH', { status: 'unpublished' })).status, 200);
  assert.equal((await api('/timetables/' + id, 'a', 'PATCH', { entries: [exam] })).status, 200);
  assert.equal((await api('/timetables/' + id + '/publication', 'a', 'PATCH', { status: 'published' })).status, 200);
  assert.equal((await ExamTimetable.findById(id)).status, 'published');
  const contact = { contactType: 'Level Adviser', name: 'Dr Ade', level: '100', officialPhone: '+2348012345678', officeLocation: 'Block A' };
  assert.equal((await api('/contacts', 'a', 'POST', { ...contact, departmentId: String(b._id) })).status, 403);
  const newContact = await api('/contacts', 'a', 'POST', contact);
  assert.equal(newContact.status, 201);
  const contactId = newContact.body.data._id;
  assert.equal((await api('/contacts/' + contactId, 'b')).status, 404);
  assert.equal((await api('/contacts/' + contactId, 'b', 'PATCH', { name: 'Stolen' })).status, 404);
  assert.equal((await DepartmentContact.findPublic(a._id)).length, 0);
  assert.equal((await api('/contacts/' + contactId + '/publication', 'a', 'PATCH', { status: 'approved' })).status, 200);
  assert.equal((await DepartmentContact.findPublic(a._id)).length, 1);
  const duplicate = await api('/contacts', 'a', 'POST', { ...contact, name: 'Another' });
  assert.equal(duplicate.status, 201);
  assert.equal((await api('/contacts/' + duplicate.body.data._id + '/publication', 'a', 'PATCH', { status: 'approved' })).status, 409);
  assert.equal((await api('/contacts/' + contactId, 'a', 'PATCH', { isActive: false })).status, 200);
  assert.equal((await DepartmentContact.findPublic(a._id)).length, 0);
  assert.equal((await api('/contacts/' + duplicate.body.data._id + '/publication', 'a', 'PATCH', { status: 'approved' })).status, 200);
  assert.equal((await api('/overview', 'a')).body.data.stats.activeContacts, 1);
  assert.equal((await api('/contacts?departmentId=' + b._id, 'a')).status, 403);
});
