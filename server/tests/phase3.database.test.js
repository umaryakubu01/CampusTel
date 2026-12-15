import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import SMS from 'africastalking/lib/sms.js';
import app from '../app.js';
import Department from '../models/Department.js';
import AcademicSettings from '../models/AcademicSettings.js';
import ExamTimetable from '../models/ExamTimetable.js';
import DepartmentContact from '../models/DepartmentContact.js';

const uri = process.env.TEST_MONGODB_URI;
test('Phase 3 student USSD uses only current published academic data and scoped SMS', { skip: !uri, timeout: 90000 }, async t => {
  const target = new URL(uri);
  assert.equal(target.protocol, 'mongodb:');
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname));
  assert.match(target.pathname, /^\/campustel_test_[a-zA-Z0-9_-]+$/);
  target.pathname = '/campustel_test_phase3_' + process.pid;
  const oldKey = process.env.AT_API_KEY;
  process.env.AT_API_KEY = 'test-only-key';
  t.after(() => { if (oldKey === undefined) delete process.env.AT_API_KEY; else process.env.AT_API_KEY = oldKey; });
  let server;
  t.after(async () => {
    try { if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); if (server) await new Promise(resolve => server.close(resolve)); }
  });
  await mongoose.connect(target.toString());
  await Promise.all([Department.init(), ExamTimetable.init(), DepartmentContact.init()]);
  const author = new mongoose.Types.ObjectId();
  const [dept, inactive, other] = await Department.create([
    { name: 'Information Technology', code: 'ITF' }, { name: 'Closed Department', code: 'CSD', isActive: false },
    { name: 'Other Department', code: 'OTH' },
  ]);
  const settings = await AcademicSettings.create({ currentAcademicSession: '2026/2027', currentSemester: 'first', updatedBy: author });
  const entry = (courseCode, examDate, startTime, venue = 'Hall A') => ({ courseCode, courseTitle: `Title ${courseCode}`,
    examDate, startTime, endTime: '13:00', venue });
  const published = await ExamTimetable.create({ departmentId: dept._id, level: '100', academicSession: '2026/2027', semester: 'first',
    status: 'published', publishedAt: new Date(), publishedBy: author, createdBy: author, updatedBy: author,
    entries: [entry('ITF103', '2026-12-03', '10:00'), entry('ITF101', '2026-12-01', '09:00'),
      entry('ITF104', '2026-12-04', '10:00'), entry('ITF102', '2026-12-02', '09:00'),
      entry('ITF105', '2026-12-05', '10:00'), entry('ITF106', '2026-12-06', '10:00'),
      entry('ITF107', '2026-12-07', '10:00'), entry('ITF108', '2026-12-08', '10:00')] });
  await ExamTimetable.create({ departmentId: dept._id, level: '200', academicSession: '2026/2027', semester: 'first',
    status: 'draft', createdBy: author, updatedBy: author, entries: [entry('DRF201', '2026-12-01', '09:00')] });
  await ExamTimetable.create({ departmentId: dept._id, level: '300', academicSession: '2026/2027', semester: 'first',
    status: 'unpublished', createdBy: author, updatedBy: author, entries: [entry('UNP301', '2026-12-01', '09:00')] });
  await ExamTimetable.create({ departmentId: dept._id, level: '400', academicSession: '2025/2026', semester: 'first',
    status: 'published', publishedAt: new Date(), publishedBy: author, createdBy: author, updatedBy: author,
    entries: [entry('OLD401', '2026-12-01', '09:00')] });
  await ExamTimetable.create({ departmentId: dept._id, level: '500', academicSession: '2026/2027', semester: 'second',
    status: 'published', publishedAt: new Date(), publishedBy: author, createdBy: author, updatedBy: author,
    entries: [entry('OLD501', '2026-12-01', '09:00')] });
  await ExamTimetable.create({ departmentId: other._id, level: '600', academicSession: '2026/2027', semester: 'first',
    status: 'published', publishedAt: new Date(), publishedBy: author, createdBy: author, updatedBy: author,
    entries: [entry('OTH601', '2026-12-01', '09:00')] });
  const contact = (contactType, status, extras = {}) => ({ departmentId: dept._id, contactType, name: `${contactType} Name`,
    officialPhone: '+2348012345678', officeLocation: 'Main Office', status, createdBy: author, updatedBy: author, ...extras });
  await DepartmentContact.create([
    contact('Head of Department', 'approved', { officeHours: '9-5' }),
    contact('Examination Officer', 'draft'), contact('Department Office', 'approved', { isActive: false }),
    contact('Level Adviser', 'approved', { level: '100' }), contact('Level Adviser', 'unpublished', { level: '200' }),
  ]);
  const messages = []; let failSms = false;
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', () => {});
  t.mock.method(SMS.prototype, 'send', async options => {
    messages.push(options);
    if (failSms) throw new Error('Test provider failure');
    return { SMSMessageData: { Recipients: [{ statusCode: 101 }] } };
  });
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const base = `http://127.0.0.1:${server.address().port}/api/ussd`;
  async function post(text, sessionId = 'student-one', phoneNumber = '+2348000000000') {
    const response = await fetch(base, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, phoneNumber, text }) });
    assert.equal(response.status, 200);
    return response.text();
  }
  assert.match(await post('1*2'), /1\. Exam Timetable\n2\. Academic Calendar\n3\. Registration Guide\n4\. Department Contacts\n0\. Back/);
  assert.match(await post('2*2'), /Jadawalin Jarabawa/);
  assert.match(await post('1*2*1'), /Enter your department code/);
  assert.match(await post('1*2*1*XYZ'), /Invalid or inactive department code/);
  assert.match(await post('1*2*1*CSD'), /Invalid or inactive department code/);
  assert.match(await post('1*2*1*XYZ*itf'), /1\. 100/);
  assert.doesNotMatch(await post('1*2*1*itf'), /200|300|400|500|600/);
  const firstPage = await post('1*2*1*itf*1');
  assert.match(firstPage, /ITF101/);
  assert.ok(firstPage.indexOf('ITF101') < firstPage.indexOf('ITF102') || !firstPage.includes('ITF102'));
  assert.match(firstPage, /1\. Next/);
  const secondPage = await post('1*2*1*itf*1*1');
  assert.match(secondPage, /ITF10[234]/);
  assert.notEqual(firstPage, secondPage);
  assert.equal(await post('1*2*1*itf*1*1*0'), firstPage);
  assert.match(await post('1*2*1*itf*9'), /Invalid selection/);
  assert.match(await post('1*2*1*itf*1*2'), /accepted by the provider/);
  assert.equal(messages.length, 1);
  assert.match(messages[0].message, /ITF\n2026\/2027 first semester exams/);
  assert.doesNotMatch(messages[0].message, /DRF201|UNP301|OLD401|OLD501|OTH601/);
  assert.ok(messages[0].message.length <= 300);
  assert.match(messages[0].message, /see USSD for remaining/);
  assert.match(await post('1*2*1*itf*1*2'), /accepted by the provider/);
  assert.equal(messages.length, 1);
  assert.match(await post('1*2*4'), /Use saved department/);
  assert.match(await post('1*2*4*1'), /Select department contact/);
  const head = await post('1*2*4*1*1');
  assert.match(head, /Head of Department Name/);
  assert.match(head, /\+2348012345678/);
  assert.match(head, /Main Office/);
  assert.match(await post('1*2*4*1*1*1'), /accepted by the provider/);
  assert.equal(messages.length, 2);
  assert.match(messages[1].message, /ITF Head of Department/);
  assert.match(await post('1*2*4*1*2'), /Contact information is not available/);
  assert.match(await post('1*2*4*1*4'), /Contact information is not available/);
  assert.match(await post('1*2*4*1*3'), /1\. 100/);
  assert.doesNotMatch(await post('1*2*4*1*3'), /200/);
  assert.match(await post('1*2*4*1*3*1'), /Level Adviser Name/);
  assert.match(await post('1*2*4*1*2*0'), /Select department contact/);
  assert.match(await post('1*2*4*2'), /Enter another department code|Enter your department code/);
  assert.match(await post('1*2*4*2*itf'), /Select department contact/);
  assert.match(await post('2*2*4', 'hausa-student'), /Shigar da lambar sashenka/);
  assert.match(await post('2*2*4*itf', 'hausa-student'), /Zabi mai tuntubar sashe/);
  assert.match(await post('2*2*4*itf*1', 'hausa-student'), /Aika ta SMS/);
  assert.match(await post('1*2*4', 'other-student'), /Enter your department code/);
  assert.match(await post('1*2*4', 'student-one', '+2348000000001'), /Enter your department code/);
  const concurrent = await Promise.all([
    post('1*2*4*ITF*3*1*1', 'concurrent-student'), post('1*2*4*ITF*3*1*1', 'concurrent-student'),
  ]);
  assert.ok(concurrent.every(response => response.includes('accepted by the provider')));
  assert.equal(messages.length, 3);
  failSms = true;
  assert.match(await post('1*2*4*1*1*1', 'failure-student'), /Invalid or inactive department code|Enter your department code/);
  assert.match(await post('1*2*4*ITF*1*1', 'failure-student'), /SMS could not be confirmed/);
  const failedCount = messages.length;
  assert.match(await post('1*2*4*ITF*1*1', 'failure-student'), /SMS could not be confirmed/);
  assert.equal(messages.length, failedCount);
  assert.match(await post('1*2*1*ITF*1*2', 'bad-phone', 'not-a-phone'), /valid phone number/);
  assert.equal(messages.length, failedCount);
  await settings.deleteOne();
  assert.match(await post('1*2*1*ITF', 'missing-settings'), /Current academic settings are unavailable/);
  await AcademicSettings.create({ currentAcademicSession: '2026/2027', currentSemester: 'second', updatedBy: author });
  assert.match(await post('1*2*1*ITF', 'other-semester'), /1\. 500/);
  assert.doesNotMatch(await post('1*2*1*ITF', 'other-semester'), /100/);
  assert.ok(published._id);
  assert.ok(inactive._id);
});
