import { request } from './api';

export function getIncidents(params, signal) {
  return request('/api/admin/incidents?' + new URLSearchParams(params), { signal });
}
export function getIncident(id, signal) {
  return request('/api/admin/incidents/' + encodeURIComponent(id), { signal });
}
export function updateIncidentStatus(id, payload) {
  return request('/api/admin/incidents/' + encodeURIComponent(id) + '/status', { method: 'PATCH', body: payload });
}
export function referIncident(id, to) {
  return request('/api/admin/incidents/' + encodeURIComponent(id) + '/referral', { method: 'POST', body: { to } });
}
