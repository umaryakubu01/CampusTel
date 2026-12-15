import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import mongoose from 'mongoose';

const uri = process.env.TEST_MONGODB_URI;
test('real server entrypoint and bootstrap initialize models after connection', { skip: !uri, timeout: 60000 }, async t => {
  const target = new URL(uri);
  assert.equal(target.protocol, 'mongodb:');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(target.hostname));
  assert.match(target.pathname, /^\/campustel_test_[a-zA-Z0-9_-]+$/);
  target.pathname = '/campustel_test_startup_' + process.pid;
  const env = { ...process.env, MONGODB_URI: target.toString(), PORT: '0' };
  let server;
  t.after(async () => {
    if (server && server.exitCode === null && server.signalCode === null) {
      const exited = new Promise(resolve => server.once('exit', resolve));
      server.kill('SIGTERM');
      await exited;
    }
    try { if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase(); }
    finally { await mongoose.disconnect(); }
  });
  await mongoose.connect(target.toString());
  server = spawn(process.execPath, ['server.js'], { cwd: new URL('..', import.meta.url), env });
  await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('Server startup timed out: ' + output)), 20000);
    const finish = error => { clearTimeout(timer); error ? reject(error) : resolve(); };
    server.on('error', finish);
    server.on('exit', code => finish(new Error(`Server exited before startup (${code}): ${output}`)));
    const receive = chunk => {
      output += chunk;
      if (output.includes('CampusTel server running')) finish();
    };
    server.stdout.on('data', receive);
    server.stderr.on('data', receive);
  });
  const indexes = await mongoose.connection.db.collection('departments').indexes();
  assert.ok(indexes.some(index => index.key.code === 1 && index.unique));
  const timetableIndexes = await mongoose.connection.db.collection('examtimetables').indexes();
  assert.ok(timetableIndexes.some(index => index.key.departmentId && index.key.level && index.unique));
  const result = await promisify(execFile)(process.execPath, ['scripts/bootstrapSuperAdmin.js'], {
    cwd: new URL('..', import.meta.url), env: { ...env, ADMIN_BOOTSTRAP_CONFIRM: 'BOOTSTRAP_SUPER_ADMIN',
      ADMIN_EMAIL: 'startup@example.test', ADMIN_NAME: 'Startup Test', ADMIN_PASSWORD: 'Isolated startup password 42!' },
  });
  assert.match(result.stdout, /Super Admin bootstrapped successfully/);
  assert.equal(await mongoose.connection.db.collection('admins').countDocuments({ role: 'super_admin', isActive: true }), 1);
});
