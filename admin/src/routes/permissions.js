// UI guidance only; backend authorization remains authoritative.
export const roleHomes = {
  super_admin: '/dashboard',
  department_admin: '/department/overview',
  security_admin: '/security/overview',
  medical_admin: '/medical/overview',
  support_admin: '/support/overview',
};
export const homeForRole = role => Object.hasOwn(roleHomes, role) ? roleHomes[role] : '/access-denied';
export function canAccessPage(role, path) {
  path = path.replace(/\/+$/, '') || '/';
  if (path === '/access-denied') return true;
  if (role === 'super_admin') return path !== '/timetables/new';
  if (role === 'department_admin') return path === '/department/overview'
    || /^\/announcements(?:\/[^/]+)?(?:\/edit)?$/.test(path) || /^\/(?:timetables|contacts)(?:\/[^/]+)?$/.test(path);
  if (role === 'security_admin') return path === '/security/overview' || path === '/security-contacts' || path.startsWith('/announcements') || /^\/incidents(?:\/[^/]+)?$/.test(path);
  if (role === 'medical_admin') return path === '/medical/overview' || path === '/medical-contacts' || path.startsWith('/announcements') || /^\/incidents(?:\/[^/]+)?$/.test(path);
  if (role === 'support_admin') return path === '/support/overview' || path === '/support-contacts' || path.startsWith('/announcements') || /^\/support(?:\/[^/]+)?$/.test(path);
  return false;
}
