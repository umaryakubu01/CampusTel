import { test, expect } from '@playwright/test';

// Opt-in only. Credentials are supplied to the Node test process, never bundled,
// written to browser storage, included in screenshots, or printed.
test('existing backend login, MongoDB dashboard, session restore and logout', async ({ page, request }) => {
  test.skip(process.env.CAMPUS_LIVE !== '1', 'Requires a running backend and locally supplied admin credentials.');
  const base = process.env.CAMPUS_TEST_API_URL || 'http://localhost:5000';
  const email = process.env.CAMPUS_TEST_ADMIN_EMAIL;
  const password = process.env.CAMPUS_TEST_ADMIN_PASSWORD;
  expect(Boolean(email && password)).toBeTruthy();
  const health = await request.get(base);
  expect(health.ok()).toBeTruthy();
  const cors = await request.fetch(base + '/api/admin/auth/login', {
    method: 'OPTIONS',
    headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
  });
  expect(cors.ok()).toBeTruthy();
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Recent Incident Reports' })).toBeVisible();
  const token = await page.evaluate(() => localStorage.getItem('campustel_admin_token'));
  expect(Boolean(token)).toBeTruthy();
  const actualResponse = await request.get(base + '/api/admin/dashboard', { headers: { Authorization: 'Bearer ' + token } });
  expect(actualResponse.ok()).toBeTruthy();
  const actual = await actualResponse.json();
  for (const [label, count] of [
    ['Incidents', actual.stats.incidents.total], ['Support Requests', actual.stats.support.total],
    ['Announcements', actual.stats.announcements.active], ['Opportunities', actual.stats.opportunities.active],
  ]) {
    const text = await page.getByRole('article', { name: label, exact: true }).locator('strong').innerText();
    expect(Number(text.replaceAll(',', '')) === count).toBeTruthy();
  }
  const identityResponse = await request.get(base + '/api/admin/auth/me', { headers: { Authorization: 'Bearer ' + token } });
  expect(identityResponse.ok()).toBeTruthy();
  const identity = await identityResponse.json();
  const displayedName = await page.locator('.profile-identity strong').innerText();
  expect(displayedName === identity.admin.name).toBeTruthy();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Recent Incident Reports' })).toBeVisible();
  await page.getByRole('button', { name: 'Logout', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => Boolean(localStorage.getItem('campustel_admin_token')))).toBeFalsy();
});
