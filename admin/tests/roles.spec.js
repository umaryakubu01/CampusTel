import { test, expect } from '@playwright/test';
const token = 'role-browser-test-token';
async function setup(page, role, options = {}) {
  const admin = { name: 'Role Tester', email: 'roles@example.test', ...(role ? { role } : {}) };
  const calls = [];
  await page.route('**/api/admin/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/admin', '');
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' };
    const reply = (json, status = 200) => route.fulfill({ status, json, headers });
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    calls.push(path);
    if (path === '/auth/login') return reply({ success: true, admin, token });
    if (path === '/auth/me') return options.meForbidden
      ? reply({ success: false, message: 'Admin account is inactive.' }, 403) : reply({ success: true, admin: options.currentRole ? { ...admin, role: options.currentRole } : admin });
    if (options.forbidden) return reply({ success: false, message: 'Access denied.' }, 403);
    if (path === '/dashboard') return reply({ success: true,
      stats: { incidents: { total: 0, pending: 0 }, support: { total: 0, open: 0 }, announcements: { active: 0 }, opportunities: { active: 0 } },
      recentIncidents: [], recentSupportRequests: [] });
    if (path === '/overview') return reply({ success: true, data: role === 'department_admin'
      ? { role, department: { name: 'Test Department', code: 'TST' }, academicSettings: { currentAcademicSession: '2026/2027', currentSemester: 'first' },
          stats: { timetables: 0, publishedTimetables: 0, draftTimetables: 0, activeContacts: 0 } }
      : { role, stats: { total: 0, pending: 0, reviewing: 0, resolved: 0, open: 0, inProgress: 0, closed: 0 } } });
    const data = path === '/announcements' ? [{ _id: 'notice', title: 'Published notice', category: 'general', message: 'Public announcement text.', isActive: true, createdAt: '2026-11-01' }] : [];
    return reply({ success: true, data, pagination: { page: 1, pages: 1, total: data.length, limit: 10 } });
  });
  await page.goto('/login');
  await page.getByLabel('Email address').fill(admin.email);
  await page.getByLabel('Password', { exact: true }).fill('test-only-password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  return calls;
}
for (const [role, home, heading] of [
  ['super_admin', '/dashboard', 'Dashboard'], ['department_admin', '/department/overview', 'Department overview'],
  ['security_admin', '/security/overview', 'Campus security overview'], ['support_admin', '/support/overview', 'Student support overview'],
]) {
  test(`${role} signs in to its existing authorized page`, async ({ page }) => {
    const calls = await setup(page, role);
    await expect(page).toHaveURL(new RegExp(home + '$'));
    await expect(page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
    await expect(page.getByText(/Loading (content|records|dashboard)/)).toHaveCount(0);
    if (role !== 'super_admin') {
      expect(calls).not.toContain('/dashboard');
      await expect(page.getByRole('link', { name: 'Dashboard', exact: true })).toHaveCount(0);
      await page.goto('/dashboard');
      await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
      expect(calls).not.toContain('/dashboard');
      expect(await page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBe(token);
    }
    await page.goto('/');
    await expect(page).toHaveURL(new RegExp(home + '$'));
  });
}
for (const role of ['admin', undefined, 'unknown']) {
  test(`legacy or unassigned role (${role}) gets migration guidance without a logout loop`, async ({ page }) => {
    const calls = await setup(page, role);
    await expect(page).toHaveURL(/\/access-denied$/);
    await expect(page.getByRole('alert')).toContainText('complete your account migration');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
    expect(calls).not.toContain('/dashboard');
    expect(await page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBe(token);
  });
}
test('department announcements show General notices and allow scoped creation', async ({ page }) => {
  const calls = await setup(page, 'department_admin');
  await page.goto('/announcements');
  await expect(page.getByText('Public announcement text.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create Announcement' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Delete/ })).toHaveCount(0);
  await page.goto('/announcements/new');
  await expect(page.getByRole('heading', { name: 'Create Announcement' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Department' })).toHaveCount(1);
});
test('support cannot open incidents', async ({ page }) => {
  const calls = await setup(page, 'support_admin');
  await expect(page).toHaveURL(/\/support\/overview$/);
  await page.goto('/incidents');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  expect(calls).not.toContain('/incidents');
});
test('a legitimate dashboard 403 keeps the session and displays access denied', async ({ page }) => {
  await setup(page, 'super_admin', { forbidden: true });
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(await page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBe(token);
});
test('403 during session restoration is visible and does not erase the token', async ({ page }) => {
  const options = {};
  await setup(page, 'super_admin', options);
  await expect(page).toHaveURL(/\/dashboard$/);
  options.meForbidden = true;
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('inactive');
  expect(await page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBe(token);
});

test('an explicitly migrated account can refresh permissions without logging out', async ({ page }) => {
  const options = {};
  await setup(page, 'admin', options);
  await expect(page).toHaveURL(/\/access-denied$/);
  options.currentRole = 'super_admin';
  await page.getByRole('button', { name: 'Refresh permissions' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBe(token);
});
