import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import SMS from 'africastalking/lib/sms.js';
import app from '../app.js';
import Admin from '../models/Admin.js';
import Announcement from '../models/Announcement.js';
import Opportunity from '../models/Opportunity.js';
import Information from '../models/Information.js';
import { connectDatabase } from '../config/db.js';

const uri = process.env.TEST_MONGODB_URI;
test('admin CRUD shares MongoDB content with USSD and SMS details', { skip: !uri }, async t => {
  assert.match(uri, /\/campustel_test_[a-zA-Z0-9_-]+(?:\?|$)/);
  const dbUri = new URL(uri); dbUri.pathname = '/campustel_test_content_' + process.pid;
  process.env.MONGODB_URI = dbUri.toString();
  process.env.JWT_SECRET = randomBytes(32).toString('hex'); process.env.JWT_EXPIRES_IN = '8h';
  process.env.AT_API_KEY = 'test-only-key';
  let server;
  t.after(async () => {
    try { if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); if (server) await new Promise(resolve => server.close(resolve)); }
  });
  await connectDatabase();
  const admin = await Admin.create({ role: 'super_admin', name: 'Content Tester', email: 'content@example.test', password: randomBytes(18).toString('hex') });
  const token = jwt.sign({ adminId: String(admin._id), role: 'admin' }, process.env.JWT_SECRET,
    { expiresIn: '8h', issuer: 'campustel-admin', audience: 'campustel-dashboard', algorithm: 'HS256' });
  const messages = [];
  t.mock.method(SMS.prototype, 'send', async options => {
    messages.push(options); return { SMSMessageData: { Recipients: [{ statusCode: 101 }] } };
  });
  server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  let checks = 0;
  async function api(path, method = 'GET', body, authorization = token) {
    const response = await fetch(base + '/api/admin' + path, { method, headers: {
      'Content-Type': 'application/json', ...(authorization ? { Authorization: 'Bearer ' + authorization } : {}),
    }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    checks++; return { status: response.status, body: await response.json() };
  }
  async function ussd(text) {
    const response = await fetch(base + '/api/ussd', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 'content-integration', serviceCode: '*384*123#', phoneNumber: '+2348000000000', text }) });
    assert.equal(response.status, 200); checks++; return response.text();
  }
  const configs = [
    { Model: Announcement, path: '/announcements', field: 'message', category: 'category', value: 'academic', ussd: '1*1*1', sms: '1*1*1*1' },
    { Model: Opportunity, path: '/opportunities', field: 'description', category: 'type', value: 'internship', ussd: '1*5*2*1', sms: '1*5*2*1*1' },
    { Model: Information, path: '/information', field: 'content', category: 'category', value: 'registration_guide', ussd: '1*2*3', sms: '1*2*3*1' },
  ];
  for (const config of configs) {
    const body = { title: 'Demo campus content', [config.category]: config.value, [config.field]: 'Original campus instructions.', isActive: true,
      ...(config.Model === Opportunity ? { deadline: '2028-10-30' } : {}) };
    const missingPath = config.path + '/' + new mongoose.Types.ObjectId();
    for (const [method, path] of [['POST', config.path], ['GET', missingPath], ['PATCH', missingPath], ['DELETE', missingPath]]) {
      assert.equal((await api(path, method, method === 'GET' || method === 'DELETE' ? undefined : body, '')).status, 401);
      assert.equal((await api(path, method, method === 'GET' || method === 'DELETE' ? undefined : body, 'invalid')).status, 401);
    }
    await Admin.updateOne({ _id: admin._id }, { isActive: false });
    assert.equal((await api(config.path, 'POST', body)).status, 403);
    await Admin.updateOne({ _id: admin._id }, { isActive: true });
    const missing = { ...body }; delete missing.title;
    for (const invalid of [missing, { ...body, [config.category]: 'invalid' }, { ...body, isActive: 'true' }, { ...body, $set: {} }]) {
      assert.equal((await api(config.path, 'POST', invalid)).status, 400);
    }
    if (config.Model === Opportunity) {
      const missingDeadline = { ...body }; delete missingDeadline.deadline;
      assert.equal((await api(config.path, 'POST', missingDeadline)).status, 400);
      assert.equal((await api(config.path, 'POST', { ...body, deadline: '2026-02-30' })).status, 400);
    }
    const before = messages.length;
    const created = await api(config.path, 'POST', body);
    assert.equal(created.status, 201);
    const id = created.body.data._id; const path = config.path + '/' + id;
    assert.equal((await config.Model.findById(id)).title, body.title);
    assert.equal((await api(path)).body.data[config.field], body[config.field]);
    if (config.Model === Announcement) {
      assert.match(await ussd(config.ussd), /^END No /);
      assert.equal((await api(path + '/publication', 'PATCH', { status: 'published' })).status, 200);
    }
    assert.match(await ussd(config.ussd), /Original campus instructions/);
    for (const invalid of [{ title: '' }, { [config.category]: 'invalid' }, { isActive: 0 }, { createdAt: '2000-01-01' }]) {
      assert.equal((await api(path, 'PATCH', invalid)).status, 400);
    }
    assert.equal((await api(path)).body.data.title, body.title);
    const updatedText = 'Updated campus instructions. ' + 'Follow the department guidance. '.repeat(8);
    assert.equal((await api(path, 'PATCH', { title: 'Updated demo content', [config.field]: updatedText })).status, 200);
    assert.match(await ussd(config.ussd), /Updated campus instructions/);
    assert.equal(messages.length, before, 'Admin CRUD must not send SMS');
    assert.match(await ussd(config.sms), /^END Details accepted/);
    assert.equal(messages.length, before + 1);
    assert.match(messages.at(-1).message, /Updated campus instructions/);
    assert.doesNotMatch(messages.at(-1).message, /Original campus instructions/);
    const filtered = await api(config.path + '?search=Updated&isActive=true&' + config.category + '=' + config.value + '&limit=1&page=1');
    assert.equal(filtered.body.pagination.total, 1); assert.equal(filtered.body.data[0]._id, id);
    assert.equal((await api(path, 'PATCH', { isActive: false })).status, 200);
    assert.match(await ussd(config.Model === Opportunity ? '1*5*2' : config.ussd), /^END (No |Information is currently unavailable)/);
    assert.equal((await api(config.path + '?isActive=false')).body.pagination.total, 1);
    assert.equal((await api(path, 'PATCH', { isActive: true })).status, 200);
    assert.match(await ussd(config.ussd), /Updated campus instructions/);
    if (config.Model === Information) {
      assert.equal((await api(config.path, 'POST', body)).status, 409);
      const inactive = await api(config.path, 'POST', { ...body, isActive: false });
      assert.equal(inactive.status, 201);
      const alternate = config.path + '/' + inactive.body.data._id;
      assert.equal((await api(alternate, 'PATCH', { isActive: true })).status, 409);
      assert.equal((await api(path, 'PATCH', { content: 'Editing the same active record is allowed.' })).status, 200);
      assert.equal((await api(path, 'PATCH', { isActive: false })).status, 200);
      assert.equal((await api(alternate, 'PATCH', { isActive: true })).status, 200);
      assert.equal((await api(alternate, 'DELETE')).status, 200);
    }
    if (config.Model !== Announcement) {
      assert.equal((await api(path, 'DELETE')).status, 200);
      assert.equal(await config.Model.findById(id), null);
      for (const missingId of ['bad-id', id, String(new mongoose.Types.ObjectId())]) {
        for (const method of ['GET', 'PATCH', 'DELETE']) assert.equal((await api(config.path + '/' + missingId, method, method === 'PATCH' ? { title: 'Missing' } : undefined)).status, 404);
      }
    }
    assert.equal(messages.length, before + 1);
  }
  console.log(`Verified ${checks} API/USSD requests: CRUD, auth, validation, filtering, active visibility and updated SMS content in shared MongoDB collections.`);
});
