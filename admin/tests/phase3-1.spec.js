import { test, expect } from '@playwright/test';

async function signIn(page, role, extra = {}) {
  const admin = { name: 'Phase 3.1 Tester', email: 'phase31@example.test', role, ...extra };
  await page.goto('/login');
  await page.getByLabel('Email address').fill(admin.email);
  await page.getByLabel('Password', { exact: true }).fill('Temporary Password 42!');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  return admin;
}
function headers() { return { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' }; }
function reply(route, json, status = 200) { return route.fulfill({ status, json, headers: headers() }); }

test('security overview shows recent incidents and manages published security contacts', async ({ page }) => {
  const admin = { name: 'Security', email: 'security@example.test', role: 'security_admin' };
  const contacts = [];
  await page.route('**/api/admin/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/admin', '');
    const method = route.request().method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: headers() });
    if (path === '/auth/login') return reply(route, { success: true, admin, token: 'security-token' });
    if (path === '/auth/me') return reply(route, { success: true, admin });
    if (path === '/overview') return reply(route, { success: true, data: { role: 'security_admin', stats: { total: 2, pending: 1, resolved: 1 },
      recentIncidents: [{ _id: 'incident1', reference: 'CT-RECENT01', incidentType: 'Theft', location: 'Library', status: 'pending', createdAt: '2026-11-12T09:00:00Z' }] } });
    if (path === '/security-contacts' && method === 'POST') { const record = { _id: 'contact1', ...route.request().postDataJSON(), status: 'draft' }; contacts.push(record); return reply(route, { success: true, data: record }, 201); }
    if (path === '/security-contacts/contact1/publication') { contacts[0].status = route.request().postDataJSON().status; return reply(route, { success: true, data: contacts[0] }); }
    if (path === '/security-contacts') return reply(route, { success: true, data: contacts, pagination: { page: 1, pages: 1, total: contacts.length } });
    return reply(route, { success: true, data: [] });
  });
  await signIn(page, admin.role);
  await expect(page).toHaveURL(/\/security\/overview$/);
  await expect(page.getByRole('heading', { name: 'Recent Security Incidents' })).toBeVisible();
  await expect(page.getByText('CT-RECENT01')).toBeVisible();
  await expect(page.getByRole('link', { name: 'View Incident' })).toHaveAttribute('href', '/incidents/incident1');
  await expect(page.getByRole('link', { name: 'View Security Admins' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Security Contacts', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Security Contacts' })).toBeVisible();
  await page.getByRole('button', { name: 'Add contact' }).click();
  await page.getByLabel('Contact name').fill('Security Office');
  await page.getByLabel('Official phone').fill('+2348012345678');
  await page.getByLabel('Office or location').fill('Main Gate');
  await page.getByRole('button', { name: 'Save contact' }).click();
  await expect(page.getByText('Security Office')).toBeVisible();
  await page.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page.getByText('Contact published.', { exact: true })).toBeVisible();
  await page.goto('/support-contacts');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});

test('support overview shows only recent requests and support contacts', async ({ page }) => {
  const admin = { name: 'Support', email: 'support@example.test', role: 'support_admin' };
  await page.route('**/api/admin/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/admin', '');
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: headers() });
    if (path === '/auth/login') return reply(route, { success: true, admin, token: 'support-token' });
    if (path === '/auth/me') return reply(route, { success: true, admin });
    if (path === '/overview') return reply(route, { success: true, data: { role: 'support_admin', stats: { total: 1, open: 1, closed: 0 },
      recentSupportRequests: [{ _id: 'request1', ticket: 'SUP-RECENT01', topic: 'Payment', status: 'open', createdAt: '2026-11-12T09:00:00Z' }] } });
    if (path === '/support-contacts') return reply(route, { success: true, data: [], pagination: { page: 1, pages: 1, total: 0 } });
    return reply(route, { success: true, data: [] });
  });
  await signIn(page, admin.role);
  await expect(page.getByRole('heading', { name: 'Recent Support Requests' })).toBeVisible();
  await expect(page.getByText('SUP-RECENT01')).toBeVisible();
  await expect(page.getByRole('link', { name: 'View Request' })).toHaveAttribute('href', '/support/request1');
  await expect(page.getByRole('link', { name: 'View Support Admins' })).toHaveCount(0);
  await expect(page.getByText('CT-RECENT01')).toHaveCount(0);
  await page.getByRole('link', { name: 'Support Contacts', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Support Contacts' })).toBeVisible();
  await page.goto('/security-contacts');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});

test('temporary password forces the change screen and updates the token', async ({ page }) => {
  const admin = { name: 'New Admin', email: 'new@example.test', role: 'security_admin', mustChangePassword: true };
  let changed = false; let overviewCalls = 0;
  await page.route('**/api/admin/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/admin', '');
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: headers() });
    if (path === '/auth/login') return reply(route, { success: true, admin, token: 'temporary-token' });
    if (path === '/auth/me') return reply(route, { success: true, admin });
    if (path === '/auth/change-password') { changed = true; admin.mustChangePassword = false; return reply(route, { success: true, admin, token: 'new-token' }); }
    if (path === '/overview') { overviewCalls++; return reply(route, { success: true, data: { role: 'security_admin', stats: { total: 0, pending: 0, resolved: 0 }, recentIncidents: [] } }); }
    return reply(route, { success: true, data: [] });
  });
  await signIn(page, admin.role);
  await expect(page).toHaveURL(/\/change-password$/);
  await page.goto('/incidents');
  await expect(page).toHaveURL(/\/change-password$/);
  expect(overviewCalls).toBe(0);
  await page.getByLabel('Temporary password').fill('Temporary Password 42!');
  await page.getByLabel('New password', { exact: true }).fill('Strong New Password 42!');
  await page.getByLabel('Confirm new password').fill('Strong New Password 42!');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page).toHaveURL(/\/security\/overview$/);
  expect(changed).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBe('new-token');
});

test('draft timetable quick filter opens the existing editor without Search', async ({ page }) => {
  const admin = { name: 'Department', email: 'department@example.test', role: 'department_admin' };
  const draft = { _id: 'draft1', level: '100', academicSession: '2026/2027', semester: 'first', status: 'draft', entries: [] };
  const published = { ...draft, _id: 'published1', status: 'published' };
  await page.route('**/api/admin/**', async route => {
    const url = new URL(route.request().url()); const path = url.pathname.replace('/api/admin', '');
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: headers() });
    if (path === '/auth/login') return reply(route, { success: true, admin, token: 'department-token' });
    if (path === '/auth/me') return reply(route, { success: true, admin });
    if (path === '/overview') return reply(route, { success: true, data: { role: 'department_admin', department: { name: 'Test', code: 'TST' }, stats: {} } });
    if (path === '/academic-settings') return reply(route, { success: true, data: { currentAcademicSession: '2026/2027', currentSemester: 'first' } });
    if (path === '/timetables/draft1') return reply(route, { success: true, data: draft });
    if (path === '/timetables') { const value = url.searchParams.get('status'); const data = value === 'draft' ? [draft] : value === 'published' ? [published] : [draft, published];
      return reply(route, { success: true, data, pagination: { page: 1, pages: 1, total: data.length } }); }
    return reply(route, { success: true, data: [] });
  });
  await signIn(page, admin.role);
  await page.goto('/timetables');
  await page.getByRole('button', { name: 'Draft Timetables' }).click();
  await expect(page).toHaveURL(/status=draft/);
  await expect(page.getByRole('link', { name: 'Open Draft' })).toBeVisible();
  await expect(page.getByText('published', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Open Draft' }).click();
  await expect(page).toHaveURL(/\/timetables\/draft1$/);
  await expect(page.getByRole('heading', { name: 'Examination entries' })).toBeVisible();
});

test('mobile Super Admin sidebar scrolls and keeps Logout reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 520 });
  const admin = { name: 'Root', email: 'root@example.test', role: 'super_admin' };
  await page.route('**/api/admin/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/admin', '');
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: headers() });
    if (path === '/auth/login') return reply(route, { success: true, admin, token: 'root-token' });
    if (path === '/auth/me') return reply(route, { success: true, admin });
    if (path === '/dashboard') return reply(route, { success: true, stats: { incidents: { total: 0, pending: 0 }, support: { total: 0, open: 0 }, announcements: { active: 0 }, opportunities: { active: 0 } }, recentIncidents: [], recentSupportRequests: [] });
    return reply(route, { success: true, data: [] });
  });
  await signIn(page, admin.role);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  const sidebar = page.locator('.sidebar--open');
  await expect(sidebar).toBeVisible();
  expect(await sidebar.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
  await sidebar.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await sidebar.getByRole('button', { name: 'Logout' }).click();
  await expect(page).toHaveURL(/\/login$/);
});
