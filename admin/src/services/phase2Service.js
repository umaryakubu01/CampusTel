import { request } from './api';
const api = '/api/admin';
export const overview = (signal, view) => request(api + '/overview' + (view ? '?view=' + view : ''), { signal }).then(result => result.data);
export const departments = {
  list: signal => request(api + '/departments', { signal }).then(result => result.data),
  create: body => request(api + '/departments', { body }),
  update: (id, body) => request(api + '/departments/' + encodeURIComponent(id), { method: 'PATCH', body }),
};
export const administrators = {
  list: signal => request(api + '/administrators', { signal }).then(result => result.data),
  create: body => request(api + '/administrators', { body }),
  update: (id, body) => request(api + '/administrators/' + encodeURIComponent(id), { method: 'PATCH', body }),
  archive: id => request(api + '/administrators/' + encodeURIComponent(id), { method: 'DELETE' }),
};
export const academicSettings = {
  get: signal => request(api + '/academic-settings', { signal }).then(result => result.data),
  update: body => request(api + '/academic-settings', { body, method: 'PATCH' }),
};
function collection(name) {
  const base = api + '/' + name;
  return {
    list: (params = {}, signal) => request(base + '?' + new URLSearchParams(params), { signal }),
    get: (id, signal) => request(base + '/' + encodeURIComponent(id), { signal }).then(result => result.data),
    create: body => request(base, { body }),
    update: (id, body) => request(base + '/' + encodeURIComponent(id), { method: 'PATCH', body }),
    remove: id => request(base + '/' + encodeURIComponent(id), { method: 'DELETE' }),
    publication: (id, status) => request(base + '/' + encodeURIComponent(id) + '/publication', { method: 'PATCH', body: { status } }),
  };
}
export const timetables = {
  ...collection('timetables'),
  revision: id => request(api + '/timetables/' + encodeURIComponent(id) + '/revision', { method: 'POST' }),
  preview: async (file, context) => {
    if (!/\.(csv|xlsx)$/i.test(file.name)) throw new Error('Choose a .csv or .xlsx file.');
    if (!file.size || file.size > 1024 * 1024) throw new Error('Choose a nonempty file of at most 1 MB.');
    const query = new URLSearchParams({ filename: file.name, ...context });
    return request(api + '/timetables/import-preview?' + query, { method: 'POST', rawBody: new Uint8Array(await file.arrayBuffer()) });
  },
  template: format => request(api + '/timetables/template?format=' + format, { responseType: 'blob' }),
};
export const contacts = collection('contacts');
export const securityContacts = collection('security-contacts');
export const medicalContacts = collection('medical-contacts');
export const supportContacts = collection('support-contacts');
