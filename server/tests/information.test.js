import test from 'node:test';
import assert from 'node:assert/strict';
import SMS from 'africastalking/lib/sms.js';
import Information from '../models/Information.js';
import SupportRequest from '../models/SupportRequest.js';
import { getUssdResponse } from '../services/ussdService.js';

const routes = {
  '1*2*1': 'exam_timetable', '1*2*2': 'academic_calendar',
  '1*2*3': 'registration_guide', '1*2*4': 'department_information',
  '1*2*5*1': 'security_contact', '1*2*5*2': 'medical_contact',
  '1*2*5*3': 'student_affairs', '1*2*5*4': 'portal_help',
  '1*3*1': 'security_contact', '1*3*2': 'medical_contact',
  '1*3*4*1': 'security_contact', '1*3*4*2': 'medical_contact',
  '1*3*4*3': 'student_affairs', '1*4*1': 'registration_guide',
  '1*4*2': 'portal_help', '1*4*3': 'payment_help',
  '1*4*4': 'hostel_information', '1*4*5': 'student_affairs',
  '1*6*1': 'how_it_works', '1*6*4': 'about_campustel',
  '1*6*2*2': 'portal_help',
};
const phone = '+2348012345678';

function information(t, record) {
  t.mock.method(Information, 'findOne', query => {
    assert.equal(query.isActive, true);
    return { sort: order => {
      assert.deepEqual(order, { createdAt: -1, _id: -1 });
      return { lean: async () => typeof record === 'function' ? record(query.category) : record };
    } };
  });
}

function sms(t, fail = false) {
  const oldKey = process.env.AT_API_KEY;
  process.env.AT_API_KEY = 'test-key';
  t.after(() => {
    if (oldKey === undefined) delete process.env.AT_API_KEY;
    else process.env.AT_API_KEY = oldKey;
  });
  t.mock.method(console, 'log', () => {});
  const errors = [];
  t.mock.method(console, 'error', message => errors.push(message));
  const send = t.mock.method(SMS.prototype, 'send', async () => {
    if (fail) throw new Error('SMS provider unavailable');
    return { SMSMessageData: { Recipients: [{ statusCode: 101 }] } };
  });
  return { send, errors };
}

test('every information route requests latest active category and supports Back in both languages', async t => {
  information(t, category => ({ title: category, content: 'Current information.' }));
  for (const [path, category] of Object.entries(routes)) {
    for (const language of ['1', '2']) {
      const input = language + path.slice(1);
      const response = await getUssdResponse(input, phone);
      assert.match(response, /^CON /);
      assert.ok(response.includes(category));
      assert.match(response, /0\. (Back|Koma)$/);
      assert.equal(await getUssdResponse(input + '*0', phone),
        await getUssdResponse(input.split('*').slice(0, -1).join('*'), phone));
      assert.doesNotMatch(response, /coming soon|will be added later|demo only/i);
    }
  }
});

test('missing information gives friendly English and Hausa responses', async t => {
  information(t, null);
  assert.equal(await getUssdResponse('1*2*1'),
    'END Information is currently unavailable. Please try again later.');
  assert.equal(await getUssdResponse('2*2*1'),
    'END Babu wannan bayani a yanzu. A sake gwadawa anjima.');
});

test('all long information routes send full content only on explicit selection', async t => {
  const record = { title: 'Full information title', content: 'Complete timetable and registration details. '.repeat(30) };
  information(t, record);
  const { send } = sms(t);
  for (const path of Object.keys(routes)) {
    const count = send.mock.callCount();
    const response = await getUssdResponse(path, phone);
    assert.match(response, /1\. Send full details by SMS\n0\. Back$/);
    assert.ok(response.length <= 165);
    assert.equal(send.mock.callCount(), count);
    assert.match(await getUssdResponse(path + '*1', phone), /^END Details accepted/);
    assert.equal(send.mock.callCount(), count + 1);
    const options = send.mock.calls.at(-1).arguments[0];
    assert.deepEqual(options.to, [phone]);
    assert.equal(options.message, `CampusTel:\n${record.title}\n${record.content}`);
    assert.match(await getUssdResponse(path + '*1*0', phone), /^END Invalid/);
    assert.equal(send.mock.callCount(), count + 1);
  }
  assert.match(await getUssdResponse('2*2*1'), /Aika cikakken bayani/);
  assert.match(await getUssdResponse('2*2*1*1', phone), /^END Details accepted/);
});

test('information SMS failure is logged and contained', async t => {
  information(t, { title: 'Calendar', content: 'Long content. '.repeat(30) });
  const { send, errors } = sms(t, true);
  assert.match(await getUssdResponse('1*2*2*1', phone), /^END Sorry, SMS could not be confirmed/);
  assert.equal(send.mock.callCount(), 1);
  assert.equal(errors.length, 1);
  assert.match(await getUssdResponse('1'), /^CON CampusTel/);
});

test('deep contacts, Help support alias, Hausa and language switching navigate correctly', async t => {
  information(t, { title: 'Contact', content: 'Visit the office.' });
  sms(t);
  const saved = [];
  t.mock.method(SupportRequest, 'create', async data => {
    const record = new SupportRequest(data);
    await record.validate();
    saved.push(record);
    return record;
  });
  for (const language of ['1', '2']) {
    const menu = `${language}*6*2*1`;
    assert.match(await getUssdResponse(menu), /^CON /);
    assert.equal(await getUssdResponse(menu + '*0'), await getUssdResponse(`${language}*6*2`));
    assert.equal(await getUssdResponse(menu + '*0*0'), await getUssdResponse(`${language}*6`));
    assert.match(await getUssdResponse(menu + '*2', phone), /^END Support request received/);
    assert.equal(saved.at(-1).topic, 'School Portal');
    assert.equal(saved.at(-1).phoneNumber, phone);
    assert.match(saved.at(-1).ticket, /^SUP-[A-F0-9]{10}$/);
    assert.equal(await getUssdResponse(`${language}*2*5*1*0*2*0*0`),
      await getUssdResponse(`${language}*2`));
    assert.equal(await getUssdResponse(`${language}*3*4*2*0*0`),
      await getUssdResponse(`${language}*3`));
  }
  assert.match(await getUssdResponse('2*6*3*1'), /^CON CampusTel/);
  assert.match(await getUssdResponse('2*3*3*1*1*1*0*2*3'), /Female Hostel - Block C/);
  assert.equal(saved.length, 2);
});

test('Information model validates fields, categories and active default', async () => {
  const record = new Information({ category: 'exam_timetable', title: ' Timetable ', content: ' Schedule ' });
  await record.validate();
  assert.equal(record.isActive, true);
  assert.equal(record.title, 'Timetable');
  assert.equal(record.content, 'Schedule');
  await assert.rejects(new Information({ category: 'bad', title: 'x', content: 'y' }).validate());
  await assert.rejects(new Information({ category: 'portal_help', title: 'x' }).validate());
});
