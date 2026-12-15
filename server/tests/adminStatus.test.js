import test from 'node:test';
import assert from 'node:assert/strict';
import SMS from 'africastalking/lib/sms.js';
import IncidentReport from '../models/IncidentReport.js';
import SupportRequest from '../models/SupportRequest.js';
import { updateStatus as updateIncident } from '../controllers/adminIncidentController.js';
import { updateStatus as updateSupport } from '../controllers/adminSupportController.js';

function response() {
  return { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
}
const cases = [
  { Model: IncidentReport, update: updateIncident, initial: 'pending', next: 'reviewing', final: 'resolved',
    fields: { reference: 'CT-TEST123', incidentType: 'Theft', location: 'Female Hostel - Block B' },
    message: /Your incident report CT-TEST123 is now under review/ },
  { Model: SupportRequest, update: updateSupport, initial: 'open', next: 'in_progress', final: 'closed',
    fields: { ticket: 'SUP-TEST123', topic: 'School Portal' },
    message: /Your support request SUP-TEST123 is now in progress/ },
];

for (const config of cases) {
  test(config.Model.modelName + ' validates status/note and returns 404 safely', async t => {
    const find = t.mock.method(config.Model, 'findById', async () => null);
    for (const body of [{}, { status: 'invalid' }, { status: {} }, { status: config.next, note: {} },
      { status: config.next, note: 'a'.repeat(1001) }]) {
      await assert.rejects(config.update({ params: { id: '123' }, body }, response()), { status: 400 });
    }
    const missing = response();
    await config.update({ params: { id: 'bad' }, body: { status: config.next } }, missing);
    assert.equal(missing.statusCode, 404);
    assert.equal(find.mock.callCount(), 0);
    await config.update({ params: { id: 'aaaaaaaaaaaaaaaaaaaaaaaa' }, body: { status: config.next } }, missing);
    assert.equal(missing.statusCode, 404);
  });

  test(config.Model.modelName + ' saves note/history before SMS, preserves updates on failure and ignores repeated statuses', async t => {
    const oldKey = process.env.AT_API_KEY;
    process.env.AT_API_KEY = 'test-key';
    t.after(() => {
      if (oldKey === undefined) delete process.env.AT_API_KEY;
      else process.env.AT_API_KEY = oldKey;
    });
    const errors = [];
    t.mock.method(console, 'error', message => errors.push(message));
    t.mock.method(console, 'log', () => {});
    const record = new config.Model({ ...config.fields, phoneNumber: '+2348012345678' });
    await record.validate();
    assert.equal(record.adminNote, '');
    assert.equal(record.statusHistory.length, 0);
    t.mock.method(config.Model, 'findById', async () => record);
    const save = t.mock.method(config.Model, 'findOneAndUpdate', async (filter, update, options) => {
      assert.equal(filter.status, record.status);
      assert.equal(options.runValidators, true);
      record.set(update.$set);
      record.statusHistory.push(update.$push.statusHistory);
      await record.validate();
      return record;
    });
    let failSms = false;
    const send = t.mock.method(SMS.prototype, 'send', async options => {
      assert.equal(record.statusHistory.at(-1).status, record.status);
      assert.notEqual(record.status, config.initial);
      assert.deepEqual(options.to, [record.phoneNumber]);
      assert.doesNotMatch(options.message, /Female|Block|Theft|School Portal|Private note/);
      if (failSms) throw new Error('Provider rejected notification');
      return { SMSMessageData: { Recipients: [{ statusCode: 101 }] } };
    });
    const req = { params: { id: String(record._id) }, body: { status: config.next, note: '  Private note  ' } };
    const res = response();
    await config.update(req, res);
    assert.equal(res.body.changed, true);
    assert.equal(res.body.notification, 'accepted');
    assert.equal(record.adminNote, 'Private note');
    assert.equal(record.statusHistory[0].note, 'Private note');
    assert.ok(record.statusHistory[0].changedAt instanceof Date);
    assert.match(send.mock.calls[0].arguments[0].message, config.message);
    await config.update({ ...req, body: { status: config.next, note: 'Ignored note' } }, res);
    assert.equal(res.body.changed, false);
    assert.equal(record.adminNote, 'Private note');
    assert.equal(save.mock.callCount(), 1);
    assert.equal(send.mock.callCount(), 1);
    failSms = true;
    await config.update({ ...req, body: { status: config.final } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(record.status, config.final);
    assert.equal(record.adminNote, 'Private note');
    assert.equal(record.statusHistory.length, 2);
    assert.equal(record.statusHistory[1].note, '');
    assert.equal(send.mock.callCount(), 2);
    assert.ok(errors.some(message => message.includes('Provider rejected')));
    assert.equal(res.body.success, true);
    assert.equal(res.body.notification, 'failed');
    assert.match(res.body.message, /SMS notification could not be confirmed/);
    assert.ok(!JSON.stringify(res.body).includes('Provider rejected'));
    await config.update({ ...req, body: { status: config.initial, note: '' } }, res);
    assert.equal(record.adminNote, '');
    assert.equal(record.statusHistory.length, 3);
    assert.equal(send.mock.callCount(), 2);
  });

  test(config.Model.modelName + ' rejects concurrent changes without SMS', async t => {
    const record = new config.Model({ ...config.fields, phoneNumber: '+2348012345678' });
    t.mock.method(config.Model, 'findById', async () => record);
    t.mock.method(config.Model, 'findOneAndUpdate', async () => null);
    const send = t.mock.method(SMS.prototype, 'send', () => assert.fail('No SMS on conflict'));
    const res = response();
    await config.update({ params: { id: String(record._id) }, body: { status: config.next } }, res);
    assert.equal(res.statusCode, 409);
    assert.equal(send.mock.callCount(), 0);
  });
}
