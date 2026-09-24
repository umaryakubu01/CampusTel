import { request } from './api';

export async function getDashboard(signal) {
  const result = await request('/api/admin/dashboard', { signal });
  const counts = [
    result.stats?.incidents?.total, result.stats?.incidents?.pending,
    result.stats?.support?.total, result.stats?.support?.open,
    result.stats?.announcements?.active, result.stats?.opportunities?.active,
  ];
  if (counts.some(value => !Number.isFinite(value) || value < 0)
    || !Array.isArray(result.recentIncidents) || !Array.isArray(result.recentSupportRequests)) {
    throw new Error('Unable to load dashboard data.');
  }
  return result;
}
