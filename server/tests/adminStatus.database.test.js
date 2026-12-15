import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import SMS from 'africastalking/lib/sms.js';
import app from '../app.js';
import Admin from '../models/Admin.js';
import IncidentReport from '../models/IncidentReport.js';
import SupportRequest from '../models/SupportRequest.js';
import { connectDatabase } from '../config/db.js';

const uri = process.env.TEST_MONGODB_URI;
test('protected status endpoints persist notes/history and survive SMS failures in MongoDB', { skip: !uri }, async t => {
  assert.match(uri, /\/campustel_test_[a-zA-Z0-9_-]+(?:\?|$)/);
  const dbUri = new URL(uri);
  dbUri.pathname = '/campustel_test_status_' + process.pid;
  process.env.MONGODB_URI = dbUri.toString();
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.JWT_EXPIRES_IN = '8h';
  process.env.AT_API_KEY = 'test-only-key';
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
  const admin = await Admin.create({ role: 'super_admin', name: 'Status Tester', email: 'status@example.test', password: randomBytes(18).toString('hex') });
  const token = jwt.sign({ adminId: String(admin._id), role: 'admin' }, process.env.JWT_SECRET,
    { expiresIn: '8h', issuer: 'campustel-admin', audience: 'campustel-dashboard', algorithm: 'HS256' });
  let failSms = false;
  const messages = [];
  const errors = [];
  t.mock.method(console, 'error', message => errors.push(message));
  t.mock.method(SMS.prototype, 'send', async options => {
    messages.push(options);
    if (failSms) throw new Error('Simulated SMS failure');
    return { SMSMessageData: { Recipients: [{ statusCode: 101 }] } };
  });
  server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function patch(path, body, authorization = token) {
    const response = await fetch(base + '/api/admin' + path, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...(authorization ? { Authorization: 'Bearer ' + authorization } : {}) },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }
  const cases = [
    { Model: IncidentReport, path: '/incidents', next: 'reviewing', final: 'resolved', initial: 'pending',
      fields: { reference: 'CT-STATUS', incidentType: 'Theft', location: 'Female Hostel - Block B' } },
    { Model: SupportRequest, path: '/support', next: 'in_progress', final: 'closed', initial: 'open',
      fields: { ticket: 'SUP-STATUS', topic: 'School Portal' } },
  ];
  for (const config of cases) {
    failSms = false;
    const record = await config.Model.create({ ...config.fields, phoneNumber: '+2348012345678' });
    const path = config.path + '/' + record._id + '/status';
    assert.equal((await patch(path, { status: config.next }, '')).status, 401);
    assert.equal((await patch(path, { status: config.next }, 'invalid-token')).status, 401);
    await Admin.updateOne({ _id: admin._id }, { isActive: false });
    assert.equal((await patch(path, { status: config.next })).status, 403);
    await Admin.updateOne({ _id: admin._id }, { isActive: true });
    for (const body of [{ status: 'bad' }, { status: {} }, { status: config.next, note: {} }, { status: config.next, note: 'x'.repeat(1001) }]) {
      assert.equal((await patch(path, body)).status, 400);
    }
    assert.equal((await patch(config.path + '/bad/status', { status: config.next })).status, 404);
    assert.equal((await patch(config.path + '/' + new mongoose.Types.ObjectId() + '/status', { status: config.next })).status, 404);
    const before = messages.length;
    const changed = await patch(path, { status: config.next, note: '  Private admin note  ' });
    assert.equal(changed.status, 200);
    assert.equal(changed.body.changed, true);
    let saved = await config.Model.findById(record._id).lean();
    assert.equal(saved.adminNote, 'Private admin note');
    assert.equal(saved.statusHistory.length, 1);
    assert.equal(saved.statusHistory[0].status, config.next);
    assert.ok(saved.statusHistory[0].changedAt instanceof Date);
    assert.equal(messages.length, before + 1);
    assert.doesNotMatch(messages.at(-1).message, /Private|Theft|Block|Portal/);
    const unchanged = await patch(path, { status: config.next, note: 'Ignored' });
    assert.equal(unchanged.body.changed, false);
    assert.equal(messages.length, before + 1);
    failSms = true;
    assert.equal((await patch(path, { status: config.final, note: 'Completed' })).status, 200);
    saved = await config.Model.findById(record._id).lean();
    assert.equal(saved.status, config.final);
    assert.equal(saved.adminNote, 'Completed');
    assert.equal(saved.statusHistory.length, 2);
    assert.equal(messages.length, before + 2);
    assert.equal((await patch(path, { status: config.initial })).status, 200);
    saved = await config.Model.findById(record._id).lean();
    assert.equal(saved.adminNote, 'Completed');
    assert.equal(messages.length, before + 2);

    failSms = false;
    const concurrent = await Promise.all([
      patch(path, { status: config.next, note: 'Concurrent' }),
      patch(path, { status: config.next, note: 'Concurrent' }),
    ]);
    assert.ok(concurrent.every(result => [200, 409].includes(result.status)));
    saved = await config.Model.findById(record._id).lean();
    assert.equal(saved.statusHistory.length, 4);
    assert.equal(messages.length, before + 3);
  }
  assert.deepEqual(errors, ['SMS sending failed: Simulated SMS failure', 'SMS sending failed: Simulated SMS failure']);
  console.log('Verified both protected PATCH flows, MongoDB notes/history, SMS failures and concurrent updates.');
});
