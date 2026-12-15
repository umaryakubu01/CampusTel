import { test, expect } from '@playwright/test';

function headers() { return { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' }; }
function reply(route, json, status = 200) { return route.fulfill({ status, json, headers: headers() }); }
async function signIn(page, admin) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(admin.email);
  await page.getByLabel('Password', { exact: true }).fill('Test Password 42!');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
}

test('Medical Admin sees clinic work and only its contact management', async ({ page }) => {
  const admin = { name: 'Medical', email: 'medical@example.test', role: 'medical_admin' };
  await page.route('**/api/admin/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/admin', '');
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: headers() });
    if (path === '/auth/login') return reply(route, { success: true, admin, token: 'medical-token' });
    if (path === '/auth/me') return reply(route, { success: true, admin });
    if (path === '/overview') return reply(route, { success: true, data: { role: 'medical_admin', stats: { total: 2, pending: 1, resolved: 1, medicalContacts: 1 },
      recentIncidents: [{ _id: 'med1', reference: 'CT-MED32', incidentType: 'Medical Emergency', status: 'pending', createdAt: '2026-11-13T09:00:00Z' }] } });
    if (path === '/medical-contacts') return reply(route, { success: true, data: [], pagination: { page: 1, pages: 1, total: 0 } });
    return reply(route, { success: true, data: [] });
  });
  await signIn(page, admin);
  await expect(page).toHaveURL(/\/medical\/overview$/);
  await expect(page.getByRole('heading', { name: 'School clinic overview' })).toBeVisible();
  await expect(page.getByText('CT-MED32')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Clinic Announcements' })).toBeVisible();
  await page.goto('/medical-contacts');
  await expect(page.getByRole('heading', { name: 'Medical Contacts' })).toBeVisible();
  await page.goto('/security-contacts');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  await page.goto('/administrators');
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
});

test('Super Admin timetable is published read-only and hides revision actions', async ({ page }) => {
  const admin = { name: 'Root', email: 'root@example.test', role: 'super_admin' };
  const record = { _id: 'published1', departmentId: 'dept1', level: '100', academicSession: '2026/2027', semester: 'first', status: 'published',
    entries: [{ courseCode: 'CLN101', courseTitle: 'Clinical Basics', examDate: '2026-12-01', startTime: '09:00', endTime: '11:00', venue: 'Hall A' }] };
  await page.route('**/api/admin/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/admin', '');
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: headers() });
    if (path === '/auth/login') return reply(route, { success: true, admin, token: 'root-token' });
    if (path === '/auth/me') return reply(route, { success: true, admin });
    if (path === '/dashboard') return reply(route, { success: true, stats: { incidents: {}, support: {}, announcements: {}, opportunities: {} }, recentIncidents: [], recentSupportRequests: [] });
    if (path === '/departments') return reply(route, { success: true, data: [{ _id: 'dept1', name: 'Clinic Studies', code: 'CLN' }] });
    if (path === '/academic-settings') return reply(route, { success: true, data: { currentAcademicSession: '2026/2027', currentSemester: 'first' } });
    if (path === '/timetables/published1') return reply(route, { success: true, data: record });
    if (path === '/timetables') return reply(route, { success: true, data: [record], pagination: { page: 1, pages: 1, total: 1 } });
    return reply(route, { success: true, data: [] });
  });
  await signIn(page, admin);
  await page.goto('/timetables');
  await expect(page.getByRole('link', { name: 'New timetable' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Draft Timetables' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Open', exact: true }).click();
  await expect(page.getByLabel('Course code')).toHaveValue('CLN101');
  await expect(page.getByRole('button', { name: /Save draft|Start draft revision|Unpublish|Publish saved timetable|Delete timetable/ })).toHaveCount(0);
});

test('Department Admin can manage department announcements and read published General', async ({ page }) => {
  const admin = { name: 'Department', email: 'dept@example.test', role: 'department_admin', departmentId: 'dept1' };
  const published = { _id: 'general1', title: 'General notice', category: 'general', scope: 'general', publicationStatus: 'published', message: 'General message', isActive: true };
  await page.route('**/api/admin/**', async route => {
    const url = new URL(route.request().url()); const path = url.pathname.replace('/api/admin', '');
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: headers() });
    if (path === '/auth/login') return reply(route, { success: true, admin, token: 'dept-token' });
    if (path === '/auth/me') return reply(route, { success: true, admin });
    if (path === '/overview') return reply(route, { success: true, data: { role: 'department_admin', department: { name: 'Clinic Studies', code: 'CLN' }, stats: {} } });
    if (path === '/announcements') return reply(route, { success: true, data: url.searchParams.get('view') === 'published' ? [published] : [], pagination: { page: 1, pages: 1, total: 1 } });
    return reply(route, { success: true, data: [] });
  });
  await signIn(page, admin);
  await page.goto('/announcements');
  await expect(page.getByRole('button', { name: 'Published Announcements' })).toBeVisible();
  await expect(page.getByText('General message')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Create Announcement' })).toBeVisible();
  await page.getByRole('link', { name: 'Create Announcement' }).click();
  await expect(page.getByRole('option', { name: 'Department' })).toHaveCount(1);
  await expect(page.getByRole('option', { name: 'General' })).toHaveCount(0);
});

test('Super Admin department directory shows details without edit controls', async ({ page }) => {
  const admin = { name: 'Root', email: 'root@example.test', role: 'super_admin' };
  const record = { _id: 'contact1', departmentId: 'dept1', contactType: 'Department Office', name: 'Clinic Desk',
    officialPhone: '+2348012345678', officeLocation: 'Office 2', officeHours: '09:00–17:00', status: 'approved', isActive: true };
  await page.route('**/api/admin/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/admin', '');
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: headers() });
    if (path === '/auth/login') return reply(route, { success: true, admin, token: 'root-token' });
    if (path === '/auth/me') return reply(route, { success: true, admin });
    if (path === '/dashboard') return reply(route, { success: true, stats: { incidents: {}, support: {}, announcements: {}, opportunities: {} }, recentIncidents: [], recentSupportRequests: [] });
    if (path === '/departments') return reply(route, { success: true, data: [{ _id: 'dept1', name: 'Clinic Studies', code: 'CLN' }] });
    if (path === '/contacts') return reply(route, { success: true, data: [record], pagination: { page: 1, pages: 1, total: 1 } });
    return reply(route, { success: true, data: [] });
  });
  await signIn(page, admin);
  await page.goto('/contacts');
  await expect(page.getByRole('button', { name: 'Add contact' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Approve|Unpublish|Delete|Edit/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'View details' }).click();
  await expect(page.getByRole('region', { name: 'Department contact details' })).toContainText('09:00–17:00');
});
