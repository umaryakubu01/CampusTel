import Department from '../models/Department.js';
import AcademicSettings from '../models/AcademicSettings.js';
import ExamTimetable from '../models/ExamTimetable.js';
import DepartmentContact from '../models/DepartmentContact.js';
import { sendSms } from './smsService.js';
import { continueSession as con, endSession as end } from '../utils/ussdResponse.js';

const ttl = 15 * 60 * 1000;
const sessions = new Map();
const contactTypes = ['Head of Department', 'Examination Officer', 'Level Adviser', 'Department Office'];
const contactLabels = {
  en: contactTypes,
  ha: ['Shugaban Sashe', 'Jami’in Jarabawa', 'Mai Ba da Shawarar Mataki', 'Ofishin Sashe'],
};
const words = {
  en: { code: 'Enter your department code.\nExample: ITF', invalid: 'Invalid or inactive department code. Try again.',
    level: 'Select academic level', none: 'Timetable Not Released', contact: 'Select department contact',
    unavailable: 'Contact information is not available.', send: 'Send by SMS', change: 'Change department', back: 'Back',
    retry: 'Enter another department code.', accepted: 'SMS request accepted by the provider. Handset delivery is not confirmed.',
    failed: 'SMS could not be confirmed. Please try again later.', phone: 'A valid phone number is required for SMS.',
    invalidChoice: 'Invalid selection. Try again.', use: 'Use saved department', next: 'Next', previous: 'Previous',
    settings: 'Current academic settings are unavailable. Please try again later.' },
  ha: { code: 'Shigar da lambar sashenka.\nMisali: ITF', invalid: 'Lambar sashe ba ta dace ba ko an dakatar da sashen. Sake gwadawa.',
    level: 'Zabi matakin karatu', none: 'Ba a fitar da jadawalin jarabawa ba (Timetable Not Released)',
    contact: 'Zabi mai tuntubar sashe', unavailable: 'Bayanan tuntuba ba su samuwa.',
    send: 'Aika ta SMS', change: 'Sauya sashe', back: 'Koma', retry: 'Shigar da wata lambar sashe.',
    accepted: 'Kamfanin SMS ya karbi bukatar. Ba a tabbatar da isarwa wayar ba.',
    failed: 'Ba a tabbatar da aika SMS ba. Sake gwadawa daga baya.', phone: 'Ana bukatar ingantacciyar lambar waya don SMS.',
    invalidChoice: 'Zabin bai dace ba. Sake gwadawa.', use: 'Yi amfani da sashen da aka ajiye',
    next: 'Gaba', previous: 'Baya', settings: 'Bayanan zangon karatu ba su samuwa yanzu. Sake gwadawa daga baya.' },
};
function menu(lines) { return con(lines.join('\n')); }
function safeCode(value) { return typeof value === 'string' ? value.trim().toUpperCase() : ''; }
function activeSession(sessionId, phoneNumber) {
  if (typeof sessionId !== 'string' || !sessionId.trim() || sessionId.length > 128) return null;
  const now = Date.now();
  for (const [key, value] of sessions) if (value.expires < now) sessions.delete(key);
  const key = sessionId.trim();
  let state = sessions.get(key);
  if (state && state.phoneNumber !== phoneNumber) return null;
  if (!state) { state = { phoneNumber, code: null, sms: new Map(), expires: now + ttl }; sessions.set(key, state); }
  state.expires = now + ttl;
  if (sessions.size > 2000) sessions.delete(sessions.keys().next().value);
  return state;
}
export function studentAcademicContext(sessionId, phoneNumber, callbackText) {
  const state = activeSession(sessionId, phoneNumber);
  return { state, savedCode: state?.code || null, callbackText };
}
function responseForSms(state, text, phoneNumber, message, w) {
  if (!state || !/^\+[1-9]\d{6,14}$/.test(phoneNumber || '')) return Promise.resolve(end(w.phone));
  if (state.sms.has(text)) return state.sms.get(text);
  const pending = sendSms({ to: phoneNumber, message }).then(result => end(result.success ? w.accepted : w.failed));
  state.sms.set(text, pending);
  return pending;
}
async function departmentFor(raw) {
  const code = safeCode(raw);
  if (!/^[A-Z][A-Z0-9-]{1,19}$/.test(code)) return null;
  return Department.findOne({ code, isActive: true }).select('_id code name').lean();
}
function departmentPrompt(w, savedCode, changed = false, error = false) {
  return menu([...(error ? [w.invalid, ''] : []), ...(changed || !savedCode
    ? [w.code, `0. ${w.back}`]
    : [`${savedCode}`, `1. ${w.use}`, `2. ${w.change}`, `0. ${w.back}`])]);
}
function sortedLevels(values) { return [...new Set(values)].filter(value => /^[1-9]\d{1,3}$/.test(value)).sort((a, b) => Number(a) - Number(b)); }
function timetableLine(entry, includeExtras) {
  const base = `${entry.courseCode} ${entry.examDate} ${entry.startTime} ${entry.venue}`;
  return includeExtras ? `${base}\n${entry.courseTitle} (${entry.endTime})` : base;
}
function timetablePages(entries, header, w) {
  const pages = []; let page = [];
  for (const entry of entries) {
    const basic = timetableLine(entry, false);
    const full = timetableLine(entry, true);
    const line = full.length + header.length + 55 <= 175 ? full : basic;
    if (page.length && header.length + page.join('\n').length + line.length + 65 > 175) { pages.push(page); page = []; }
    page.push(line);
  }
  if (page.length) pages.push(page);
  return pages.map((lines, index) => menu([header, ...lines, `${index + 1}/${pages.length}`,
    ...(index < pages.length - 1 ? [`1. ${w.next}`] : []), `2. ${w.send}`,
    ...(index > 0 ? [`3. ${w.previous}`] : []), `0. ${w.back}`]));
}
function smsLimit(value) { return /^[\x20-\x7e\n]*$/.test(value) ? 300 : 134; }
function timetableSms(department, settings, entries) {
  const header = `CampusTel ${department.code}\n${settings.currentAcademicSession} ${settings.currentSemester} semester exams`;
  const lines = entries.map(entry => `${entry.courseCode} ${entry.examDate} ${entry.startTime}-${entry.endTime} ${entry.venue}`);
  let message = header; let included = 0;
  for (const line of lines) {
    const suffix = `\n${included + 1}/${lines.length} exams shown; see USSD for remaining.`;
    const candidate = message + '\n' + line + suffix;
    if (candidate.length > smsLimit(candidate)) break;
    message += '\n' + line; included++;
  }
  if (included < lines.length) message += `\n${included}/${lines.length} exams shown; see USSD for remaining.`;
  return message;
}
function contactSms(department, record) {
  const lines = [`CampusTel ${department.code} ${record.contactType}${record.level ? ` ${record.level}` : ''}`,
    record.name, record.officialPhone, record.officeLocation, ...(record.officeHours ? [`Hours: ${record.officeHours}`] : [])];
  let message = lines.join('\n');
  if (message.length > smsLimit(message)) message = lines.slice(0, 4).join('\n');
  if (message.length > smsLimit(message)) message = lines.slice(0, 3).join('\n') + '\nOffice location: see USSD.';
  if (message.length > smsLimit(message)) message = `CampusTel ${department.code}\n${record.name}\n${record.officialPhone}\nFull contact: see USSD.`;
  if (message.length > smsLimit(message)) message = `CampusTel ${department.code}\n${record.officialPhone}\nFull contact: see USSD.`;
  return message;
}
async function contactRecord(departmentId, type, level) {
  return DepartmentContact.findOne({ departmentId, contactType: type, ...(level ? { level } : {}),
    status: 'approved', isActive: true }).select('contactType level name officialPhone officeLocation officeHours').lean();
}
export async function studentAcademicScreen(route, phoneNumber, isFinal, context) {
  const w = words[context.language === 'ha' ? 'ha' : 'en'];
  const kind = route[2] === '1' ? 'timetable' : 'contacts';
  const rest = route.slice(3);
  const savedCode = context.savedCode;
  if (!rest.length) return departmentPrompt(w, savedCode);
  let index = 0; let department = null; let changed = false; let invalid = false;
  if (savedCode && rest[0] === '1') { department = await departmentFor(savedCode); index = 1; }
  else if (savedCode && rest[0] === '2') { changed = true; index = 1; }
  while (!department && index < rest.length) {
    const candidate = rest[index++];
    department = await departmentFor(candidate);
    if (!department) invalid = true;
    else if (isFinal && index === rest.length && context.state) context.state.code = department.code;
  }
  if (!department) return departmentPrompt(w, null, changed, invalid);
  if (context.state && !changed && !savedCode) context.state.code = department.code;
  if (kind === 'timetable') {
    const settings = await AcademicSettings.findById('current').lean();
    if (!settings) return menu([w.settings, `0. ${w.back}`]);
    const filter = { departmentId: department._id, academicSession: settings.currentAcademicSession,
      semester: settings.currentSemester, status: 'published' };
    const levels = sortedLevels(await ExamTimetable.distinct('level', filter));
    if (!levels.length) return menu([w.none, `0. ${w.back}`]);
    if (index === rest.length) return menu([`${department.code}: ${w.level}`, ...levels.map((level, i) => `${i + 1}. ${level}`), `0. ${w.back}`]);
    const selected = Number(rest[index++]);
    if (!Number.isInteger(selected) || selected < 1 || selected > levels.length || String(selected) !== rest[index - 1])
      return menu([w.invalidChoice, `0. ${w.back}`]);
    const timetable = await ExamTimetable.findOne({ ...filter, level: levels[selected - 1] })
      .select('entries departmentId level academicSession semester').lean();
    if (!timetable?.entries?.length) return menu([w.none, `0. ${w.back}`]);
    const entries = [...timetable.entries].sort((a, b) =>
      a.examDate.localeCompare(b.examDate) || a.startTime.localeCompare(b.startTime) || a.courseCode.localeCompare(b.courseCode));
    const pages = timetablePages(entries, `${department.code} ${levels[selected - 1]} ${settings.currentSemester}`, w);
    let page = 0;
    for (; index < rest.length; index++) {
      const action = rest[index];
      if (action === '1' && page < pages.length - 1) page++;
      else if (action === '3' && page > 0) page--;
      else if (action === '2' && index === rest.length - 1 && isFinal)
        return responseForSms(context.state, context.callbackText, phoneNumber, timetableSms(department, settings, entries), w);
      else return menu([w.invalidChoice, `0. ${w.back}`]);
    }
    return pages[page];
  }
  if (index === rest.length) return menu([`${department.code}: ${w.contact}`,
    ...contactLabels[context.language === 'ha' ? 'ha' : 'en'].map((label, i) => `${i + 1}. ${label}`), `0. ${w.back}`]);
  const selected = Number(rest[index++]);
  if (!Number.isInteger(selected) || selected < 1 || selected > 4 || String(selected) !== rest[index - 1])
    return menu([w.invalidChoice, `0. ${w.back}`]);
  const type = contactTypes[selected - 1];
  let level;
  if (type === 'Level Adviser') {
    const levels = sortedLevels(await DepartmentContact.distinct('level', {
      departmentId: department._id, contactType: type, status: 'approved', isActive: true }));
    if (!levels.length) return menu([w.unavailable, `0. ${w.back}`]);
    if (index === rest.length) return menu([w.level, ...levels.map((value, i) => `${i + 1}. ${value}`), `0. ${w.back}`]);
    const choice = Number(rest[index++]);
    if (!Number.isInteger(choice) || choice < 1 || choice > levels.length || String(choice) !== rest[index - 1])
      return menu([w.invalidChoice, `0. ${w.back}`]);
    level = levels[choice - 1];
  }
  const record = await contactRecord(department._id, type, level);
  if (!record) return menu([w.unavailable, `0. ${w.back}`]);
  if (index < rest.length) {
    if (index !== rest.length - 1 || rest[index] !== '1' || !isFinal) return menu([w.invalidChoice, `0. ${w.back}`]);
    return responseForSms(context.state, context.callbackText, phoneNumber, contactSms(department, record), w);
  }
  const details = [`${department.code}: ${type}${level ? ` ${level}` : ''}`, record.name,
    record.officialPhone, record.officeLocation,
    ...(record.officeHours ? [`Hours: ${record.officeHours}`] : []), `1. ${w.send}`, `0. ${w.back}`];
  return menu(details);
}
