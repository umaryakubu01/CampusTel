import { test, expect } from '@playwright/test';

test('department timetable changes must be saved before publication', async ({ page }) => {
  const admin = { name: 'Department Tester', email: 'dept@example.test', role: 'department_admin', departmentId: 'department-a' };
  const record = { _id: 'timetable-a', departmentId: 'department-a', level: '100', academicSession: '2026/2027', semester: 'first', status: 'draft',
    entries: [{ courseCode: 'TST101', courseTitle: 'Test Course', examDate: '2026-12-01', startTime: '09:00', endTime: '11:00', venue: 'Hall A' }] };
  let saves = 0; let publications = 0;
  await page.route('**/api/admin/**', async route => {
    const path = new URL(route.request().url()).pathname.replace('/api/admin', '');
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' };
    const reply = json => route.fulfill({ status: 200, json, headers });
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (path === '/auth/login') return reply({ success: true, admin, token: 'phase2-test-token' });
    if (path === '/auth/me') return reply({ success: true, admin });
    if (path === '/overview') return reply({ success: true, data: { role: admin.role, department: { name: 'Test Department', code: 'TST' },
      academicSettings: { currentAcademicSession: '2026/2027', currentSemester: 'first' },
      stats: { timetables: 1, publishedTimetables: 0, draftTimetables: 1, activeContacts: 0 } } });
    if (path === '/academic-settings') return reply({ success: true, data: { currentAcademicSession: '2026/2027', currentSemester: 'first' } });
    if (path === '/timetables/timetable-a/publication') { publications++; record.status = 'published'; return reply({ success: true, data: record }); }
    if (path === '/timetables/timetable-a' && route.request().method() === 'PATCH') { saves++; Object.assign(record, route.request().postDataJSON()); return reply({ success: true, data: record }); }
    if (path === '/timetables/timetable-a') return reply({ success: true, data: record });
    return reply({ success: true, data: [], pagination: { page: 1, pages: 1, total: 0 } });
  });
  await page.goto('/login');
  await page.getByLabel('Email address').fill(admin.email);
  await page.getByLabel('Password', { exact: true }).fill('test-only-password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.goto('/timetables/timetable-a');
  await expect(page.getByRole('heading', { name: 'Examination entries' })).toBeVisible();
  const publish = page.getByRole('button', { name: 'Publish saved timetable' });
  await expect(publish).toBeEnabled();
  await page.getByLabel('Course title').fill('Revised Course');
  await expect(publish).toBeDisabled();
  await expect(page.getByText('Save changes before publishing.')).toBeVisible();
  expect(publications).toBe(0);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('status')).toContainText('Draft saved.');
  await expect(publish).toBeEnabled();
  await publish.click();
  await expect(page.getByRole('status')).toContainText('Timetable published.');
  expect(saves).toBe(1); expect(publications).toBe(1);
});
