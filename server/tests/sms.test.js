import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import SMS from 'africastalking/lib/sms.js';
import { sendSms } from '../services/smsService.js';
import { getUssdResponse } from '../services/ussdService.js';
import IncidentReport from '../models/IncidentReport.js';
import SupportRequest from '../models/SupportRequest.js';
import Announcement from '../models/Announcement.js';
import Opportunity from '../models/Opportunity.js';

const phone = '+2348012345678';
const accepted = { SMSMessageData: { Recipients: [
  { number: phone, status: 'Success', statusCode: 101, messageId: 'AT-test' },
] } };

function setup(t) {
  const original = Object.fromEntries(
    ['AT_USERNAME', 'AT_API_KEY', 'AT_SMS_SENDER_ID'].map(key => [key, process.env[key]]),
  );
  process.env.AT_USERNAME = 'sandbox';
  process.env.AT_API_KEY = 'test-only-secret';
  delete process.env.AT_SMS_SENDER_ID;
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const errors = [];
  const logs = [];
  t.mock.method(console, 'error', message => errors.push(message));
  t.mock.method(console, 'log', message => logs.push(message));
  return { errors, logs };
}

function content(t, model, record) {
  t.mock.method(model, 'findOne', () => ({
    sort: () => ({ lean: async () => record }),
  }));
}

test('official SDK sends sandbox request with optional sender and preserves international numbers', async t => {
  const { logs } = setup(t);
  // Replace only the HTTP adapter: exercise the installed SDK validation and
  // request construction without sending messages or using real credentials.
  const require = createRequire(import.meta.url);
  const sdkRequire = createRequire(require.resolve('africastalking'));
  const axios = sdkRequire('axios');
  const requests = [];
  const originalAdapter = axios.defaults.adapter;
  axios.defaults.adapter = async config => {
    requests.push(config);
    return { status: 201, data: accepted, headers: {}, config };
  };
  t.after(() => { axios.defaults.adapter = originalAdapter; });
  delete process.env.AT_USERNAME;
  for (const to of [phone, '+254711123456', '08012345678']) {
    assert.deepEqual(await sendSms({ to, message: 'CampusTel test' }), { success: true });
  }
  assert.equal(new URLSearchParams(requests[0].data).get('to'), phone);
  assert.equal(new URLSearchParams(requests[1].data).get('to'), '+254711123456');
  assert.equal(new URLSearchParams(requests[2].data).get('to'), phone);
  assert.equal(new URLSearchParams(requests[0].data).get('username'), 'sandbox');
  assert.equal(new URLSearchParams(requests[0].data).has('from'), false);
  assert.equal(requests[0].url, 'https://api.sandbox.africastalking.com/version1/messaging');
  assert.equal(requests[0].headers.get('apikey'), 'test-only-secret');
  process.env.AT_SMS_SENDER_ID = 'CampusTel';
  assert.deepEqual(await sendSms({ to: phone, message: 'Test' }), { success: true });
  assert.equal(new URLSearchParams(requests[3].data).get('from'), 'CampusTel');
  assert.equal(logs.length, 4);
});

test('missing configuration, invalid recipients, provider rejection and secrets are handled safely', async t => {
  const { errors } = setup(t);
  const send = t.mock.method(SMS.prototype, 'send', async () => accepted);
  for (const to of [undefined, '', {}, '123', '2348012345678']) {
    assert.equal((await sendSms({ to, message: 'Test' })).success, false);
  }
  assert.equal((await sendSms({ to: phone, message: '' })).success, false);
  delete process.env.AT_API_KEY;
  assert.equal((await sendSms({ to: phone, message: 'Test' })).success, false);
  assert.equal(send.mock.callCount(), 0);
  process.env.AT_API_KEY = 'test-only-secret';
  send.mock.mockImplementation(async () => { throw {
    response: { status: 401, data: 'Invalid API key test-only-secret' },
    config: { headers: { apikey: 'test-only-secret' } },
  }; });
  assert.equal((await sendSms({ to: phone, message: 'Test' })).success, false);
  assert.ok(errors.some(message => message.includes('Invalid API key')));
  assert.ok(errors.every(message => !message.includes('test-only-secret')));
  for (const result of [
    { SMSMessageData: { Recipients: [{ statusCode: 406, status: 'UserInBlacklist' }] } },
    { SMSMessageData: { Message: 'Rejected', Recipients: [] } },
    undefined,
  ]) {
    send.mock.mockImplementation(async () => result);
    assert.equal((await sendSms({ to: phone, message: 'Test' })).success, false);
  }
  assert.ok(errors.some(message => message.includes('UserInBlacklist')));
});

test('a slow SMS provider cannot hold the USSD wait indefinitely', async t => {
  const { errors } = setup(t);
  let rejectSend;
  t.mock.method(SMS.prototype, 'send', () => new Promise((_, reject) => { rejectSend = reject; }));
  assert.equal((await sendSms({ to: phone, message: 'Test' })).success, false);
  assert.ok(errors.some(message => message.includes('timed out')));
  // A late SDK rejection is already handled by Promise.race.
  rejectSend(new Error('late network failure'));
  await new Promise(resolve => setImmediate(resolve));
});

test('saved reports and support requests survive SMS failure and expose no sensitive SMS details', async t => {
  const { errors } = setup(t);
  const reports = [];
  const requests = [];
  t.mock.method(IncidentReport, 'create', async data => {
    const report = new IncidentReport(data);
    await report.validate();
    reports.push(report);
    return report;
  });
  t.mock.method(SupportRequest, 'create', async data => {
    const request = new SupportRequest(data);
    await request.validate();
    requests.push(request);
    return request;
  });
  const messages = [];
  let fail = false;
  t.mock.method(SMS.prototype, 'send', async options => {
    // An SMS can only be attempted after the record was created.
    assert.equal(reports.length + requests.length, messages.length + 1);
    messages.push(options);
    if (fail) throw new Error('Invalid API credentials');
    return accepted;
  });
  for (const failure of [false, true]) {
    fail = failure;
    const incident = await getUssdResponse('1*3*1*1*1*2*2*1', phone);
    assert.match(incident, /^END Report received/);
    assert.ok(incident.includes(reports.at(-1).reference));
    assert.equal(reports.at(-1).location, 'Female Hostel - Block B');
    assert.equal(reports.at(-1).status, 'pending');
    assert.equal(reports.at(-1).phoneNumber, phone);
    assert.match(messages.at(-1).message, /Reference: CT-[A-F0-9]{10}\nStatus: Pending/);
    assert.doesNotMatch(messages.at(-1).message, /Theft|Female|Block/);
    const support = await getUssdResponse('1*4*6*2', phone);
    assert.match(support, /^END Support request received/);
    assert.ok(support.includes(requests.at(-1).ticket));
    assert.equal(requests.at(-1).status, 'open');
    assert.equal(requests.at(-1).phoneNumber, phone);
    assert.match(messages.at(-1).message, /Ticket: SUP-[A-F0-9]{10}\nStatus: Open/);
  }
  assert.equal(errors.length, 2);
  for (const path of ['1*3*1*1*1*2*2*2', '1*3*1*1*1*2*2*0', '1*3*1*1*1*2*2*1*0', '1*4*6*2*0']) {
    await getUssdResponse(path, phone);
  }
  assert.equal(messages.length, 4);
  t.mock.method(IncidentReport, 'create', async () => { throw new Error('Database failed'); });
  await assert.rejects(getUssdResponse('1*3*1*1*3*1', phone), /Database failed/);
  assert.equal(messages.length, 4);
});

test('announcement SMS is explicit, includes full content, and never repeats on history replay', async t => {
  setup(t);
  const record = { title: 'Course Registration Deadline', message: 'Full registration instructions. '.repeat(12) };
  content(t, Announcement, record);
  const send = t.mock.method(SMS.prototype, 'send', async () => accepted);
  for (const category of ['1', '2', '3', '4', '5']) {
    assert.match(await getUssdResponse(`1*1*${category}`, phone), /1\. Send details by SMS/);
  }
  assert.equal(send.mock.callCount(), 0);
  assert.match(await getUssdResponse('1*1*1*1', phone), /^END Details accepted/);
  assert.equal(send.mock.calls[0].arguments[0].message, `CampusTel Update:\n${record.title}\n${record.message}`);
  assert.match(await getUssdResponse('1*1*2*1', phone), /^END Details accepted/);
  for (const path of ['1*1*1*1*0', '1*1*2*1*0']) {
    assert.match(await getUssdResponse(path, phone), /^END Invalid/);
  }
  assert.match(await getUssdResponse('1*1*2*0'), /^CON Campus Updates/);
  assert.equal(send.mock.callCount(), 2);
  record.message = 'Short announcement.';
  assert.match(await getUssdResponse('1*1*2', phone), /^END /);
  send.mock.mockImplementation(async () => { throw new Error('Provider unavailable'); });
  assert.match(await getUssdResponse('1*1*1*1', phone), /^END Sorry, SMS could not be confirmed/);
});

test('long opportunity details offer an explicit concise SMS, short details remain unchanged', async t => {
  setup(t);
  const record = { title: 'TechFuture Scholarship', description: 'Apply before the deadline. '.repeat(15), deadline: new Date('2026-09-30') };
  content(t, Opportunity, record);
  const send = t.mock.method(SMS.prototype, 'send', async () => accepted);
  assert.match(await getUssdResponse('1*5*1', phone), /1\. More Details\n2\. Back/);
  assert.match(await getUssdResponse('1*5*1*1', phone), /1\. Send details by SMS\n0\. Back/);
  assert.equal(send.mock.callCount(), 0);
  assert.match(await getUssdResponse('1*5*1*1*0', phone), /1\. More Details/);
  assert.match(await getUssdResponse('1*5*1*1*1', phone), /^END Details accepted/);
  const message = send.mock.calls[0].arguments[0].message;
  assert.match(message, /CampusTel Opportunity:\nTechFuture Scholarship\nDeadline: 30 September 2026/);
  assert.ok(message.length <= 280);
  assert.match(await getUssdResponse('1*5*1*1*1*0', phone), /^END Invalid/);
  assert.equal(send.mock.callCount(), 1);
  record.description = 'Apply before the deadline.';
  assert.equal(await getUssdResponse('1*5*1*1', phone), `END ${record.title}\n\n${record.description}`);
});
