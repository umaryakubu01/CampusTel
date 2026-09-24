import { request } from './api';

export function getSupportRequests(params, signal) {
  return request('/api/admin/support?' + new URLSearchParams(params), { signal });
}
export function getSupportRequest(id, signal) {
  return request('/api/admin/support/' + encodeURIComponent(id), { signal });
}
export function updateSupportStatus(id, payload) {
  return request('/api/admin/support/' + encodeURIComponent(id) + '/status', { method: 'PATCH', body: payload });
}
