import test from 'node:test';
import assert from 'node:assert/strict';
import { getUssdResponse } from '../services/ussdService.js';
import { generateIncidentReference, generateSupportTicket } from '../utils/referenceGenerator.js';
import Announcement from '../models/Announcement.js';
import Opportunity from '../models/Opportunity.js';
import IncidentReport from '../models/IncidentReport.js';
import SupportRequest from '../models/SupportRequest.js';
import SMS from 'africastalking/lib/sms.js';
import { logError } from '../utils/logError.js';

const phone = '+2348000000000';

test('existing non-database menus, Hausa, Back and Change Language still work', async () => {
  for (const text of ['', '1', '1*1', '1*2', '1*3', '1*3*3', '1*4', '1*4*6', '1*5', '1*6', '2']) {
    assert.match(await getUssdResponse(text), /^CON /, text);
  }
  assert.match(await getUssdResponse('1*2*0*5'), /^CON Opportunities/);
  assert.match(await getUssdResponse('1*6*3*2'), /^CON Barka/);
  assert.match(await getUssdResponse('1*0*2'), /^CON Barka/);
  for (let option = 1; option <= 6; option++) {
    assert.match(await getUssdResponse(`2*${option}`), /^CON /);
  }
  for (const text of ['1*2*5', '1*3*4', '1*6*2', '2*2*5', '2*3*4', '2*6*2']) {
    assert.match(await getUssdResponse(text), /^CON /, text);
  }
});

test('every incident confirmation uses the selected labels, without saving', async () => {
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
    assert.match(await getUssdResponse(`1*3*3*${type}`), /^CON Where/);
    for (const [locationPath, location] of locations) {
      const path = `1*3*3*${type}*${locationPath}`;
      const response = await getUssdResponse(path);
      assert.ok(response.includes(`Type: ${types[type - 1]}\nLocation: ${location}`));
      assert.equal(await getUssdResponse(`${path}*2`), 'END Incident report cancelled.');
    }
  }
  assert.match(await getUssdResponse('1*3*3*1*1*0*3'), /Location: Library/);
});

test('invalid input and trailing selections cannot trigger writes', async () => {
  for (const text of ['9', '1*9', '2*7', '1**1', null, 1, {}, [], '__proto__', '1*3*3*constructor', '1*3*3*1*constructor', '1*3*3*1*9', '1*3*3*1*1*9', '1*4*6*6', '1*3*3*1*1*1*1*1*0', '1*4*6*1*0']) {
    assert.match(await getUssdResponse(text, phone), /^END (Invalid option|Zabin bai dace ba)/, JSON.stringify(text));
  }
  assert.match(await getUssdResponse('1*3*3*1*1*1*1*1'), /valid phone number/);
  assert.match(await getUssdResponse('1*4*6*1', {}), /valid phone number/);
});

test('references have the expected prefixes and do not repeat in a sample', () => {
  const references = new Set();
  for (let i = 0; i < 10000; i++) {
    const reference = generateIncidentReference();
    const ticket = generateSupportTicket();
    assert.match(reference, /^CT-[A-F0-9]{10}$/);
    assert.match(ticket, /^SUP-[A-F0-9]{10}$/);
    references.add(reference); references.add(ticket);
  }
  assert.equal(references.size, 20000);
});

test('models require valid data and apply status defaults', async () => {
  const report = new IncidentReport({ reference: 'CT-123', phoneNumber: phone, incidentType: 'Theft', location: 'Hostel' });
  await report.validate();
  assert.equal(report.status, 'pending');
  const request = new SupportRequest({ ticket: 'SUP-123', phoneNumber: phone, topic: 'School Portal' });
  await request.validate();
  assert.equal(request.status, 'open');
  await assert.rejects(new IncidentReport({ ...report.toObject(), incidentType: 'Invalid' }).validate());
  await assert.rejects(new SupportRequest({ ...request.toObject(), status: 'invalid' }).validate());
  await assert.rejects(new Announcement({ title: 'Test', message: 'Test', category: 'invalid' }).validate());
  await assert.rejects(new Opportunity({ title: 'Test', type: 'tech', description: 'Test', deadline: 'bad date' }).validate());
});

test('error logging hides MongoDB credentials', (t) => {
  const messages = [];
  t.mock.method(console, 'error', (message) => messages.push(message));
  logError('Test failure', new Error('Cannot connect to mongodb+srv://student:secret@cluster.example/test'));
  assert.ok(messages[0].includes('Cannot connect'));
  assert.ok(!messages[0].includes('secret'));
});

test('hostel navigation supports zero and numbered Back, including reselection', async () => {
  for (const back of ['0', '4']) {
    assert.match(await getUssdResponse(`1*3*3*1*1*1*${back}`), /^CON Select Hostel Type/);
  }
  for (const back of ['0', '3']) {
    assert.match(await getUssdResponse(`1*3*3*1*1*${back}`), /^CON Where/);
    assert.match(await getUssdResponse(`1*3*3*1*1*2*2*${back}`), /^CON Select Block/);
    assert.match(await getUssdResponse(`1*3*3*3*3*${back}`), /^CON Where/);
  }
  for (const back of ['0', '6']) {
    assert.match(await getUssdResponse(`1*3*3*1*${back}`), /^CON Report Incident/);
  }
  assert.match(await getUssdResponse('1*3*3*1*1*1*0*2*2'), /Location: Female Hostel - Block B/);
  assert.match(await getUssdResponse('1*3*3*1*1*2*2*0*3'), /Location: Female Hostel - Block C/);
});

test('incident submissions preserve location, phone, pending status and generated reference', async (t) => {
  const saved = [];
  // Never send real SMS from the menu regression test, even with env configured.
  t.mock.method(SMS.prototype, 'send', async () => ({
    SMSMessageData: { Recipients: [{ statusCode: 101 }] },
  }));
  t.mock.method(console, 'error', () => {});
  t.mock.method(console, 'log', () => {});
  t.mock.method(IncidentReport, 'create', async (data) => {
    const report = new IncidentReport(data);
    await report.validate();
    saved.push(report);
    return report;
  });
  const cases = [
    ['1*3*3*1*1*1*1*1', 'Theft', 'Male Hostel - Block A'],
    ['1*3*3*4*1*2*3*1', 'Security Threat', 'Female Hostel - Block C'],
    ['1*3*3*3*3*1', 'Accident', 'Library'],
  ];
  for (const [path, type, location] of cases) {
    const response = await getUssdResponse(path, phone);
    const report = saved.at(-1);
    assert.match(response, /^END Report received/);
    assert.match(report.reference, /^CT-[A-F0-9]{10}$/);
    assert.ok(response.includes(report.reference));
    assert.equal(report.incidentType, type);
    assert.equal(report.location, location);
    assert.equal(report.phoneNumber, phone);
    assert.equal(report.status, 'pending');
  }
  assert.equal(saved.length, 3);
  assert.match(await getUssdResponse('1*3*3*1*1*1*1*1*0', phone), /^END Invalid option/);
  assert.equal(saved.length, 3);
});
