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
import Announcement from '../models/Announcement.js';
import IncidentReport from '../models/IncidentReport.js';
import CampusContact from '../models/CampusContact.js';
import DepartmentContact from '../models/DepartmentContact.js';
import { manageAdmin } from '../services/adminManagementService.js';
import SMS from 'africastalking/lib/sms.js';

const uri = process.env.TEST_MONGODB_URI;
test('Phase 3.2 five-role authorization, medical privacy, announcements, revisions and archive',
  { skip: !uri, timeout: 90000 }, async t => {
    const target = new URL(uri);
    assert.equal(target.protocol, 'mongodb:');
    assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname));
    assert.match(target.pathname, /^\/campustel_test_[a-zA-Z0-9_-]+$/);
    target.pathname = '/campustel_test_phase32_' + process.pid;
    let server;
    t.after(async () => { try { if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase(); }
      finally { await mongoose.disconnect(); if (server) await new Promise(resolve => server.close(resolve)); } });
    await mongoose.connect(target.toString());
    await Promise.all([Admin.init(), Department.init(), ExamTimetable.init(), Announcement.init(), IncidentReport.init(), CampusContact.init(), DepartmentContact.init()]);
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    const password = 'Phase Three Two Password 42!';
    const root = await Admin.create({ name: 'Root', email: 'root32@example.test', password, role: 'super_admin' });
    const department = await Department.create({ name: 'Clinic Studies', code: 'CLN' });
    const [medical, security, support, dept] = await Promise.all([
      manageAdmin(root._id, { name: 'Medical', email: 'medical32@example.test', password, role: 'medical_admin' }),
      manageAdmin(root._id, { name: 'Security', email: 'security32@example.test', password, role: 'security_admin' }),
      manageAdmin(root._id, { name: 'Support', email: 'support32@example.test', password, role: 'support_admin' }),
      manageAdmin(root._id, { name: 'Department', email: 'dept32@example.test', password, role: 'department_admin', departmentId: String(department._id) }),
    ]);
    assert.equal(medical.mustChangePassword, true);
    for (const account of [security, support, dept]) { account.mustChangePassword = false; await account.save(); }
    const sign = account => jwt.sign({ adminId: String(account._id), role: account.role, ver: account.tokenVersion || 0 }, process.env.JWT_SECRET,
      { issuer: 'campustel-admin', audience: 'campustel-dashboard', expiresIn: '1h' });
    const tokens = { root: sign(root), medical: sign(medical), security: sign(security), support: sign(support), dept: sign(dept) };
    server = app.listen(0, '127.0.0.1');
    await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
    const base = `http://127.0.0.1:${server.address().port}`;
    async function api(path, who, method = 'GET', body) {
      const response = await fetch(base + '/api/admin' + path, { method,
        headers: { Authorization: `Bearer ${tokens[who]}`, 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      const text = await response.text();
      let parsed; try { parsed = JSON.parse(text); } catch { throw new Error(`${method} ${path} returned ${response.status}: ${text.slice(0, 100)}`); }
      return { status: response.status, body: parsed };
    }
    async function ussd(text) { const response = await fetch(base + '/api/ussd', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: 'phase32', phoneNumber: '+2348000000000', text }) });
      return response.text(); }
    assert.equal((await api('/overview', 'medical')).status, 403);
    const changed = await api('/auth/change-password', 'medical', 'POST', { currentPassword: password,
      newPassword: 'Updated Clinic Password 42!', confirmPassword: 'Updated Clinic Password 42!' });
    assert.equal(changed.status, 200);
    assert.equal((await api('/overview', 'medical')).status, 401);
    tokens.medical = changed.body.token;
    assert.equal((await api('/overview', 'medical')).status, 200);
    const med = await IncidentReport.create({ reference: 'CT-MED32', phoneNumber: '+2348000000000', incidentType: 'Medical Emergency',
      domain: 'medical', location: 'Library', adminNote: 'Sensitive clinic note' });
    await IncidentReport.create({ reference: 'CT-SEC32', phoneNumber: '+2348000000000', incidentType: 'Theft', location: 'Library' });
    assert.equal((await api('/incidents', 'medical')).body.pagination.total, 1);
    assert.equal((await api('/incidents', 'security')).body.pagination.total, 1);
    assert.equal((await api('/incidents/' + med._id, 'security')).status, 404);
    assert.equal((await api('/incidents/' + med._id + '/referral', 'medical', 'POST', { to: 'security' })).status, 200);
    const referred = await api('/incidents/' + med._id, 'security');
    assert.equal(referred.status, 200);
    assert.ok(!('adminNote' in referred.body.data));
    assert.ok(!('phoneNumber' in referred.body.data));
    const oversight = await api('/incidents/' + med._id, 'root');
    assert.equal(oversight.status, 200);
    assert.ok(!('phoneNumber' in oversight.body.data));
    assert.ok(!('adminNote' in oversight.body.data));
    assert.equal((await api('/incidents/' + med._id + '/status', 'root', 'PATCH', { status: 'resolved' })).status, 404);
    assert.equal((await api('/overview?view=medical', 'root')).body.data.stats.administrators, 1);
    assert.equal((await api('/overview?view=security', 'root')).body.data.stats.total, 1);
    const contact = await api('/medical-contacts', 'medical', 'POST', { category: 'Medical Emergency', name: 'Clinic',
      officialPhone: '+2348012345678', location: 'Clinic Hall' });
    assert.equal(contact.status, 201);
    assert.equal((await api('/medical-contacts', 'security')).status, 403);
    assert.doesNotMatch(await ussd('1*3*2*2'), /Clinic Hall/);
    assert.equal((await api(`/medical-contacts/${contact.body.data._id}/publication`, 'medical', 'PATCH', { status: 'published' })).status, 200);
    assert.match(await ussd('1*3*2*2'), /Clinic Hall/);
    assert.match(await ussd('1*3*1*6*2'), /Medical Emergency/);
    assert.match(await ussd('2*3*1*6*2'), /Medical Emergency/);
    t.mock.method(SMS.prototype, 'send', async () => ({ SMSMessageData: { Recipients: [{ statusCode: 101 }] } }));
    assert.match(await ussd('1*3*1*6*2*1'), /Report received/);
    assert.equal((await IncidentReport.findOne({ reference: { $ne: 'CT-MED32' }, incidentType: 'Medical Emergency' })).domain, 'medical');
    for (const [who, category] of [['root', 'general'], ['dept', 'department'], ['security', 'security'], ['medical', 'medical'], ['support', 'support']]) {
      const created = await api('/announcements', who, 'POST', { title: `${who} update`, category, message: `${who} message`, isActive: true });
      assert.equal(created.status, 201);
      assert.equal(created.body.data.publicationStatus, 'draft');
      assert.equal((await api(`/announcements/${created.body.data._id}/publication`, who, 'PATCH', { status: 'published' })).status, 200);
      if (who !== 'root') assert.equal((await api(`/announcements/${created.body.data._id}/publication`, 'root', 'PATCH', { status: 'unpublished' })).status, 403);
    }
    assert.match(await ussd('1*1*5'), /root message/);
    assert.match(await ussd('1*1*6*CLN'), /dept message/);
    assert.match(await ussd('1*1*8'), /medical message/);
    assert.equal((await api('/announcements?view=published', 'medical')).body.pagination.total, 2);
    const ownMedical = (await api('/announcements?view=mine', 'medical')).body.data[0];
    assert.equal((await api('/announcements/' + ownMedical._id, 'medical', 'DELETE')).status, 200);
    assert.doesNotMatch(await ussd('1*1*8'), /medical message/);
    assert.equal((await Announcement.findById(ownMedical._id)).isActive, false);
    await AcademicSettings.create({ currentAcademicSession: '2026/2027', currentSemester: 'first', updatedBy: root._id });
    const entry = { courseCode: 'CLN101', courseTitle: 'Clinical Basics', examDate: '2026-12-01', startTime: '09:00', endTime: '11:00', venue: 'Hall A' };
    assert.equal((await api('/timetables', 'root', 'POST', { departmentId: String(department._id), level: '100', entries: [entry] })).status, 403);
    const created = await api('/timetables', 'dept', 'POST', { level: '100', entries: [entry] });
    assert.equal(created.status, 201);
    const path = '/timetables/' + created.body.data._id;
    assert.equal((await api(path, 'root')).status, 404);
    assert.equal((await api(path + '/publication', 'dept', 'PATCH', { status: 'published' })).status, 200);
    assert.equal((await api(path, 'root')).status, 200);
    assert.equal((await api(path + '/revision', 'dept', 'POST')).status, 201);
    const revised = { ...entry, courseCode: 'CLN102' };
    assert.equal((await api(path, 'dept', 'PATCH', { entries: [revised] })).status, 200);
    assert.equal((await api(path, 'root')).body.data.entries[0].courseCode, 'CLN101');
    assert.ok(!('draftRevision' in (await api(path, 'root')).body.data));
    assert.equal((await api(path + '/publication', 'dept', 'PATCH', { status: 'published' })).status, 200);
    assert.equal((await api(path, 'root')).body.data.entries[0].courseCode, 'CLN102');
    assert.equal((await api(path, 'root', 'PATCH', { entries: [entry] })).status, 403);
    const official = await api('/contacts', 'dept', 'POST', { contactType: 'Department Office', name: 'Clinic Desk',
      officialPhone: '+2348098765432', officeLocation: 'Office 2' });
    assert.equal(official.status, 201);
    assert.equal((await api('/contacts?search=CLN', 'root')).body.pagination.total, 1);
    assert.equal((await api('/contacts?departmentId=' + department._id, 'root')).body.pagination.total, 1);
    assert.equal((await api('/contacts', 'root', 'POST', { name: 'No' })).status, 403);
    assert.equal((await api('/contacts/' + official.body.data._id, 'root', 'PATCH', { name: 'No' })).status, 403);
    assert.equal((await api('/administrators/' + medical._id, 'root', 'DELETE')).status, 200);
    assert.equal((await api('/overview', 'medical')).status, 401);
    assert.equal((await api('/auth/login', 'root', 'POST', { email: medical.email, password: 'Updated Clinic Password 42!' })).status, 403);
    assert.equal((await api('/administrators/' + root._id, 'root', 'DELETE')).status, 409);
  });
