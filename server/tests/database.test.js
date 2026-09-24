import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import mongoose from 'mongoose';
import app from '../app.js';
import { connectDatabase } from '../config/db.js';
import Announcement from '../models/Announcement.js';
import Opportunity from '../models/Opportunity.js';
import IncidentReport from '../models/IncidentReport.js';
import SupportRequest from '../models/SupportRequest.js';
import SMS from 'africastalking/lib/sms.js';
import Information from '../models/Information.js';

// Use a separate disposable database, never the app's Atlas database.
const uri = process.env.TEST_MONGODB_URI;
const execFileAsync = promisify(execFile);

test('real MongoDB storage, seeds, HTTP menus, navigation and failure handling', { skip: !uri }, async (t) => {
  assert.match(uri, /\/campustel_test_[a-zA-Z0-9_-]+(?:\?|$)/,
    'TEST_MONGODB_URI must name a disposable campustel_test_* database.');
  // Real MongoDB, simulated SMS transport: automated tests never message users.
  const oldKey = process.env.AT_API_KEY;
  const oldUsername = process.env.AT_USERNAME;
  process.env.AT_API_KEY = 'test-only-invalid-key';
  process.env.AT_USERNAME = 'sandbox';
  t.after(() => {
    if (oldKey === undefined) delete process.env.AT_API_KEY;
    else process.env.AT_API_KEY = oldKey;
    if (oldUsername === undefined) delete process.env.AT_USERNAME;
    else process.env.AT_USERNAME = oldUsername;
  });
  let smsShouldFail = false;
  const smsMessages = [];
  const smsErrors = [];
  t.mock.method(console, 'error', message => smsErrors.push(message));
  t.mock.method(console, 'log', () => {});
  t.mock.method(SMS.prototype, 'send', async options => {
    smsMessages.push(options);
    if (smsShouldFail) throw new Error('Invalid SMS credentials');
    return { SMSMessageData: { Recipients: [{ statusCode: 101, status: 'Success' }] } };
  });
  process.env.MONGODB_URI = uri;
  let server;
  t.after(async () => {
    try {
      if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
      if (server) await new Promise((resolve) => server.close(resolve));
    }
  });
  await connectDatabase();
  await Promise.all([IncidentReport.init(), SupportRequest.init()]);
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  let requests = 0;
  async function post(text, form = false, phoneNumber = '+2348000000000') {
    const body = { sessionId: 'phase2-local-test', serviceCode: '*384*123#', phoneNumber, text };
    const response = await fetch(`${base}/api/ussd`, {
      method: 'POST',
      headers: form ? {} : { 'Content-Type': 'application/json' },
      body: form ? new URLSearchParams(body) : JSON.stringify(body),
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/plain/);
    requests++;
    return response.text();
  }

  assert.deepEqual(await (await fetch(base)).json(), { success: true, message: 'CampusTel API is running' });
  for (let i = 1; i <= 5; i++) {
    assert.match(await post(`1*1*${i}`), /^END No /);
    assert.match(await post(`1*5*${i}`), /^END No /);
  }
  assert.match(await post('1*2*1'), /^END Information is currently unavailable/);
  assert.match(await post('2*2*1'), /^END Babu wannan bayani/);
  const seed = () => execFileAsync(process.execPath, ['scripts/seed.js'], {
    cwd: new URL('..', import.meta.url), env: { ...process.env, MONGODB_URI: uri },
  });
  await seed();
  assert.equal(await Information.countDocuments(), 12);
  const firstInformation = await Information.findOne({ category: 'exam_timetable' }).lean();
  const firstSeedRecord = await Announcement.findOne({ category: 'academic' }).lean();
  await seed();
  assert.equal(await Announcement.countDocuments(), 5);
  assert.equal(await Opportunity.countDocuments(), 5);
  assert.equal(await Information.countDocuments(), 12);
  assert.deepEqual((await Information.findById(firstInformation._id).lean()).createdAt, firstInformation.createdAt);
  const informationRoutes = [
    ['1*2*1', 'exam_timetable'], ['1*2*2', 'academic_calendar'],
    ['1*2*3', 'registration_guide'], ['1*2*4', 'department_information'],
    ['1*3*1', 'security_contact'], ['1*3*2', 'medical_contact'],
    ['1*4*2', 'portal_help'], ['1*4*3', 'payment_help'],
    ['1*4*4', 'hostel_information'], ['1*4*5', 'student_affairs'],
    ['1*6*1', 'how_it_works'], ['1*6*4', 'about_campustel'],
  ];
  for (const [path, category] of informationRoutes) {
    const record = await Information.findOne({ category, isActive: true }).lean();
    assert.ok(record.createdAt instanceof Date);
    const response = await post(path);
    assert.match(response, /^CON /);
    assert.ok(response.includes(record.title));
    assert.doesNotMatch(response, /coming soon|will be added later|demo only/i);
    assert.match(await post(path + '*0'), /^CON /);
  }
  await Information.create({ category: 'exam_timetable', title: 'Current timetable', content: 'Confirmed current schedule.' });
  await Information.create({ category: 'exam_timetable', title: 'Hidden timetable', content: 'Hidden', isActive: false });
  assert.match(await post('1*2*1'), /Current timetable/);
  await seed();
  assert.equal(await Information.countDocuments(), 14);
  assert.match(await post('1*2*1'), /Current timetable/);
  const secondSeedRecord = await Announcement.findById(firstSeedRecord._id).lean();
  assert.deepEqual(secondSeedRecord.createdAt, firstSeedRecord.createdAt);
  assert.ok(firstSeedRecord.createdAt instanceof Date);

  for (const text of ['', '1', '1*1', '1*2', '1*3', '1*3*3', '1*3*3*1', '1*3*3*1*1', '1*4', '1*4*6', '1*5', '1*6', '2']) {
    assert.match(await post(text), /^CON /, text);
  }
  for (let i = 1; i <= 5; i++) {
    assert.match(await post(`1*1*${i}`), /Demo:/);
    assert.match(await post(`1*5*${i}`), /1\. More Details\n2\. Back/);
    assert.match(await post(`1*5*${i}*1`), /^END Demo:/);
    assert.match(await post(`1*5*${i}*2`), /^CON Opportunities/);
  }
  assert.match(await post('1*5*1'), /Deadline: 30 September/);
  assert.match(await post('1*1*1*2*3'), /Registration Deadline/);
  assert.equal(smsMessages.length, 0);
  assert.match(await post('1*1*1*1'), /^END Details accepted for SMS delivery/);
  assert.equal(smsMessages.length, 1);
  assert.match(smsMessages[0].message, /CampusTel Update:/);
  assert.match(await post('1*5*1*0*2'), /^CON Internships/);
  assert.match(await post('1*6*3*2*1'), /^CON Labaran/);
  assert.match(await post('1*2*0*5'), /^CON Opportunities/);

  await Announcement.create({ title: 'Newest active academic', category: 'academic', message: 'Current message' });
  await Announcement.create({ title: 'Hidden academic', category: 'academic', message: 'Hidden', isActive: false });
  assert.match(await post('1*1*1'), /Newest active academic/);
  await Opportunity.create({ title: 'Newest active scholarship', type: 'scholarship', description: 'Current details', deadline: '2026-11-01' });
  await Opportunity.create({ title: 'Hidden scholarship', type: 'scholarship', description: 'Hidden', deadline: '2026-11-01', isActive: false });
  assert.match(await post('1*5*1'), /Newest active scholarship/);
  await seed();
  assert.match(await post('1*1*1'), /Newest active academic/);
  assert.equal(await Announcement.countDocuments(), 7);

  const types = ['Theft', 'Harassment', 'Accident', 'Security Threat', 'Other'];
  const locations = [
    ['1*1*1', 'Male Hostel - Block A'],
    ['1*1*2', 'Male Hostel - Block B'],
    ['1*1*3', 'Male Hostel - Block C'],
    ['1*2*1', 'Female Hostel - Block A'],
    ['1*2*2', 'Female Hostel - Block B'],
    ['1*2*3', 'Female Hostel - Block C'],
    ['2', 'Lecture Area'], ['3', 'Library'], ['4', 'School Gate'], ['5', 'Other'],
  ];
  for (let type = 1; type <= 5; type++) {
    smsShouldFail = type >= 4;
    for (const [locationPath, location] of locations) {
      const path = `1*3*3*${type}*${locationPath}`;
      assert.match(await post(`${path}*2`), /cancelled/);
      const response = await post(`${path}*1`, true);
      const reference = response.match(/CT-[A-F0-9]{10}/)?.[0];
      assert.ok(reference);
      const saved = await IncidentReport.findOne({ reference }).lean();
      assert.equal(saved.incidentType, types[type - 1]);
      assert.equal(saved.location, location);
      assert.equal(saved.phoneNumber, '+2348000000000');
      assert.equal(saved.status, 'pending');
      assert.ok(saved.createdAt instanceof Date);
      assert.ok(!response.includes('SMS'));
      assert.ok(smsMessages.at(-1).message.includes(reference));
      assert.deepEqual(smsMessages.at(-1).to, ['+2348000000000']);
    }
  }
  assert.equal(smsMessages.length, 51);
  const topics = ['Registration', 'School Portal', 'Payment', 'Hostel', 'Other'];
  for (let i = 1; i <= 5; i++) {
    smsShouldFail = i >= 4;
    const response = await post(`1*4*6*${i}`, true);
    const ticket = response.match(/SUP-[A-F0-9]{10}/)?.[0];
    assert.ok(ticket);
    const saved = await SupportRequest.findOne({ ticket }).lean();
    assert.equal(saved.topic, topics[i - 1]);
    assert.equal(saved.status, 'open');
    assert.equal(saved.phoneNumber, '+2348000000000');
    assert.ok(smsMessages.at(-1).message.includes(ticket));
  }
  assert.equal(smsMessages.length, 56);
  assert.equal(smsErrors.length, 22);
  assert.ok(smsErrors.every(message => message.includes('Invalid SMS credentials')));
  for (const text of ['9', '1*3*3*constructor', '1*3*3*1*1*1*1*1*0', '1*4*6*1*0', '1*5*1*9']) {
    assert.match(await post(text), /^END Invalid option/);
  }
  assert.match(await post('1*4*6*1', false, ''), /valid phone number/);
  assert.equal(await IncidentReport.countDocuments(), 50);
  assert.equal(await SupportRequest.countDocuments(), 5);
  await seed();
  assert.equal(await IncidentReport.countDocuments(), 50);
  assert.equal(await SupportRequest.countDocuments(), 5);
  const existing = await IncidentReport.findOne().lean();
  await assert.rejects(IncidentReport.create({ ...existing, _id: new mongoose.Types.ObjectId() }), { code: 11000 });

  // Remove only this disposable test database before simulating an outage.
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  const errors = [];
  t.mock.method(console, 'error', (message) => errors.push(message));
  for (const text of ['1*1*1', '1*5*1', '1*2*1', '1*3*3*1*1*1*1*1', '1*4*6*1']) {
    assert.equal(await post(text), 'END Sorry, CampusTel is temporarily unavailable. Please try again later.');
  }
  assert.equal(errors.length, 5);
  assert.match(await post('1'), /^CON CampusTel/);
  process.stdout.write(`Verified ${requests} HTTP USSD requests and persisted 50 incidents / 5 support requests; verified 56 SMS attempts including 22 failures.\n`);
});
