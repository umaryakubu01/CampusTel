import { request } from './api';

export function login(email, password) {
  return request('/api/admin/auth/login', { body: { email, password }, authenticated: false });
}

export function getCurrentAdmin(signal) {
  return request('/api/admin/auth/me', { signal });
}
export function changePassword(currentPassword, newPassword, confirmPassword) {
  return request('/api/admin/auth/change-password', { method: 'POST',
    body: { currentPassword, newPassword, confirmPassword } });
}
