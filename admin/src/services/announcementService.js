import { request } from './api';
const base = '/api/admin/announcements';
export const list = (params, signal) => request(base + '?' + new URLSearchParams(params), { signal });
export const get = (id, signal) => request(base + '/' + encodeURIComponent(id), { signal });
export const create = body => request(base, { method: 'POST', body });
export const update = (id, body) => request(base + '/' + encodeURIComponent(id), { method: 'PATCH', body });
export const remove = id => request(base + '/' + encodeURIComponent(id), { method: 'DELETE' });
export const publication = (id, status) => request(base + '/' + encodeURIComponent(id) + '/publication', { method: 'PATCH', body: { status } });
