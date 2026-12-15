import test from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes } from 'node:crypto';
import Admin from '../models/Admin.js';
import { login, me } from '../controllers/adminAuthController.js';
import adminAuth from '../middleware/adminAuth.js';
import { createLoginLimiter } from '../middleware/adminLoginLimit.js';
import { listRecords, recordDetails, adminErrorHandler } from '../utils/adminApi.js';
import IncidentReport from '../models/IncidentReport.js';

function response() {
  return { statusCode: 200, headers: {}, status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }, set(key, value) { this.headers[key] = value; } };
}
function configure(t) {
  const original = { JWT_SECRET: process.env.JWT_SECRET, JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN };
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.JWT_EXPIRES_IN = '8h';
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}
const password = 'Test-only password 123!';
async function adminRecord() {
  return new Admin({ name: 'Test Admin', email: 'admin@example.test', password: await bcrypt.hash(password, 12) });
}
function signedToken(payload, options = {}) {
  return jwt.sign(payload, process.env.JWT_SECRET, {
    algorithm: 'HS256', expiresIn: '8h', issuer: 'campustel-admin', audience: 'campustel-dashboard', ...options,
  });
}

test('Admin validates credentials, normalizes email and hides password in JSON', async () => {
  const admin = await adminRecord();
  await admin.validate();
  assert.equal(await admin.comparePassword(password), true);
  assert.equal(await admin.comparePassword('Wrong password'), false);
  assert.equal(admin.toJSON().password, undefined);
  assert.equal(Admin.schema.path('password').options.select, false);
  const candidate = new Admin({ name: ' Test ', email: '  TEST@EXAMPLE.TEST ', password });
  await candidate.validate();
  assert.equal(candidate.email, 'test@example.test');
  assert.equal(candidate.name, 'Test');
  for (const value of ['short', ' '.repeat(12), 'é'.repeat(37)]) {
    await assert.rejects(new Admin({ name: 'Test', email: 'test@example.test', password: value }).validate());
  }
});

test('login validates input, returns minimal identity and JWT, updates lastLogin', async t => {
  configure(t);
  const admin = await adminRecord();
  t.mock.method(admin, 'save', async () => admin);
  const query = t.mock.method(Admin, 'findOne', filter => {
    assert.equal(filter.email, 'admin@example.test');
    return { select: field => { assert.equal(field, '+password'); return Promise.resolve(admin); } };
  });
  const res = response();
  await login({ body: { email: ' ADMIN@EXAMPLE.TEST ', password } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(Object.keys(res.body.admin).sort(), ['email', 'id', 'mustChangePassword', 'name', 'role']);
  assert.ok(admin.lastLogin instanceof Date);
  const claims = jwt.verify(res.body.token, process.env.JWT_SECRET);
  assert.equal(claims.exp - claims.iat, 8 * 3600);
  assert.equal(claims.adminId, String(admin._id));
  assert.deepEqual(Object.keys(claims).sort(), ['adminId', 'aud', 'exp', 'iat', 'iss', 'role', 'ver']);
  assert.ok(!JSON.stringify(res.body).includes(password));
  for (const body of [{}, { email: {}, password }, { email: 'a@b.test', password: {} }]) {
    const invalid = response();
    await login({ body }, invalid);
    assert.equal(invalid.statusCode, 400);
  }
  assert.equal(query.mock.callCount(), 1);
});

test('unknown email and wrong password have identical 401, inactive requires correct password', async t => {
  configure(t);
  const admin = await adminRecord();
  let found = admin;
  t.mock.method(Admin, 'findOne', () => ({ select: async () => found }));
  const wrong = response();
  await login({ body: { email: admin.email, password: 'Wrong-password' } }, wrong);
  found = null;
  const unknown = response();
  await login({ body: { email: 'missing@example.test', password } }, unknown);
  assert.equal(wrong.statusCode, 401);
  assert.equal(unknown.statusCode, 401);
  assert.deepEqual(wrong.body, unknown.body);
  found = admin;
  admin.isActive = false;
  const inactive = response();
  await login({ body: { email: admin.email, password } }, inactive);
  assert.equal(inactive.statusCode, 403);
});

test('JWT middleware rejects missing, invalid, expired and wrong-algorithm tokens before database access', async t => {
  configure(t);
  const admin = await adminRecord();
  const find = t.mock.method(Admin, 'findById', async () => admin);
  const payload = { adminId: String(admin._id), role: 'admin' };
  const tokens = [
    undefined, 'Basic abc', 'Bearer invalid',
    'Bearer ' + signedToken(payload, { expiresIn: -1 }),
    'Bearer ' + signedToken(payload, { algorithm: 'HS384' }),
    'Bearer ' + signedToken(payload, { audience: 'different' }),
    'Bearer ' + signedToken({ adminId: 'not-an-id', role: 'admin' }),
    'Bearer ' + jwt.sign(payload, process.env.JWT_SECRET, { issuer: 'campustel-admin', audience: 'campustel-dashboard' }),
  ];
  for (const header of tokens) {
    const res = response();
    await adminAuth({ get: () => header }, res, () => assert.fail('Invalid token passed'));
    assert.equal(res.statusCode, 401);
  }
  assert.equal(find.mock.callCount(), 0);
});

test('middleware rechecks active account and /me exposes only identity', async t => {
  configure(t);
  const admin = await adminRecord();
  let found = admin;
  t.mock.method(Admin, 'findById', async () => found);
  const req = { get: () => 'Bearer ' + signedToken({ adminId: String(admin._id), role: 'admin' }) };
  let passed = 0;
  const res = response();
  await adminAuth(req, res, () => passed++);
  assert.equal(passed, 1);
  me(req, res);
  assert.deepEqual(Object.keys(res.body.admin).sort(), ['email', 'id', 'mustChangePassword', 'name', 'role']);
  admin.isActive = false;
  await adminAuth(req, res, () => assert.fail());
  assert.equal(res.statusCode, 403);
  found = null;
  await adminAuth(req, res, () => assert.fail());
  assert.equal(res.statusCode, 401);
});

test('missing JWT configuration fails closed without exposing environment values', async t => {
  configure(t);
  delete process.env.JWT_SECRET;
  await assert.rejects(login({ body: { email: 'admin@example.test', password } }, response()), { status: 503 });
  await assert.rejects(adminAuth({ get: () => 'Bearer abc' }, response(), () => {}), { status: 503 });
  const res = response();
  adminErrorHandler(Object.assign(new Error('secret body input'), { status: 400 }), {}, res, () => {});
  assert.equal(res.body.message, 'Invalid request.');
});

test('list queries escape regex, cap limits, validate filters and reject query objects', async t => {
  let captured;
  t.mock.method(IncidentReport, 'find', query => {
    captured = query;
    return { sort: order => {
      assert.deepEqual(order, { createdAt: -1, _id: -1 });
      return { skip: offset => {
        assert.equal(offset, 100);
        return { limit: limit => { assert.equal(limit, 100); return { lean: async () => [] }; } };
      } };
    } };
  });
  t.mock.method(IncidentReport, 'countDocuments', async () => 250);
  const res = response();
  const config = { filters: { status: 'status', type: 'incidentType' }, searchFields: ['reference', 'location'] };
  await listRecords({ query: { page: '2', limit: '1000', search: '.*[A]', status: 'pending', type: 'Theft' } },
    res, IncidentReport, config);
  assert.equal(captured.$or[0].reference.$regex, '\\.\\*\\[A\\]');
  assert.equal(captured.status, 'pending');
  assert.equal(captured.incidentType, 'Theft');
  assert.deepEqual(res.body.pagination, { page: 2, limit: 100, total: 250, pages: 3 });
  for (const query of [{ page: '0' }, { limit: '-1' }, { status: {} }, { search: {} }, { page: '1.5' }, { type: 'bad' }]) {
    await assert.rejects(listRecords({ query }, response(), IncidentReport, config), { status: 400 });
  }
});

test('invalid detail IDs return 404 without invoking Mongoose', async t => {
  const find = t.mock.method(IncidentReport, 'findById', () => assert.fail());
  const res = response();
  await recordDetails({ params: { id: 'not-an-id' } }, res, IncidentReport);
  assert.equal(res.statusCode, 404);
  assert.equal(find.mock.callCount(), 0);
});

test('login throttling has a bounded window and does not trust forwarded IPs', t => {
  const limiter = createLoginLimiter({ max: 2, windowMs: 1000 });
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  let passed = 0;
  const req = { ip: '127.0.0.1' };
  limiter(req, response(), () => passed++);
  limiter(req, response(), () => passed++);
  const blocked = response();
  limiter(req, blocked, () => passed++);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.headers['Retry-After'], '1');
  now = 2001;
  limiter(req, response(), () => passed++);
  assert.equal(passed, 3);
});
