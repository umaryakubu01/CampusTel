import { test, expect } from '@playwright/test';

const admin = { id: 'test-admin', name: 'Amina Yusuf', email: 'admin@example.test', role: 'super_admin' };
const token = 'browser-test-token';
const fixture = {
  success: true,
  stats: {
    incidents: { total: 24, pending: 6, reviewing: 8, resolved: 10 },
    support: { total: 18, open: 5, inProgress: 7, closed: 6 },
    announcements: { active: 12 }, opportunities: { active: 8 },
  },
  recentIncidents: Array.from({ length: 5 }, (_, index) => ({
    _id: 'incident-' + index, reference: 'CT-A7K2P9' + index,
    incidentType: ['Theft', 'Security Threat', 'Harassment', 'Accident', 'Other'][index],
    location: ['Library', 'Male Hostel - Block A', 'Lecture Area', 'School Gate', 'Female Hostel - Block C'][index],
    status: ['pending', 'reviewing', 'resolved', 'pending', 'reviewing'][index],
    createdAt: '2026-09-13T09:24:00.000Z',
  })),
  recentSupportRequests: Array.from({ length: 5 }, (_, index) => ({
    _id: 'support-' + index, ticket: 'SUP-H3M8Q1' + index,
    topic: ['Registration', 'School Portal', 'Hostel', 'Payment', 'Other'][index],
    status: ['open', 'in_progress', 'closed', 'open', 'in_progress'][index],
    createdAt: '2026-09-13T08:14:00.000Z',
  })),
};

async function mockApi(page, options = {}) {
  const calls = [];
  await page.route('**/api/admin/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    calls.push({ path, authorization: request.headers().authorization });
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    let status = 200;
    let body;
    if (path.endsWith('/auth/login')) {
      const credentials = request.postDataJSON();
      if (credentials.password === 'wrong-password') {
        status = 401;
        body = { success: false, message: 'Invalid email or password.' };
      } else body = { success: true, admin, token };
    } else if (options.expired) {
      status = 401;
      body = { success: false };
    } else if (path.endsWith('/auth/me')) {
      body = { success: true, admin };
    } else if (path.endsWith('/dashboard')) {
      if (options.fail) { status = 500; body = { success: false, message: 'Internal secret stack trace' }; }
      else body = options.empty ? { ...fixture, recentIncidents: [], recentSupportRequests: [] } : fixture;
    } else { status = 404; body = { success: false }; }
    await route.fulfill({ status, headers, json: body });
  });
  return calls;
}

async function signIn(page) {
  await page.goto('/login');
  await page.getByLabel('Email address').fill(admin.email);
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Recent Incident Reports' })).toBeVisible();
}

test('root and dashboard require login; required fields and password toggle work', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page.getByText('Email address is required.')).toBeVisible();
  await expect(page.getByText('Password is required.')).toBeVisible();
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide password' }).click();
  await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'password');
});

test('wrong credentials show a generic error and do not store a token', async ({ page }) => {
  await mockApi(page);
  await page.goto('/login');
  await page.getByLabel('Email address').fill(admin.email);
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password.');
  expect(await page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBeNull();
  await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeEnabled();
});

test('login, real-shaped API data, refresh, profile dropdown and logout work', async ({ page }) => {
  const calls = await mockApi(page);
  await signIn(page);
  expect(await page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBe(token);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(['campustel_admin_token']);
  await expect(page.getByRole('button', { name: 'Open administrator menu' })).toContainText(admin.name);
  await expect(page.getByRole('article', { name: 'Incidents', exact: true })).toContainText('24');
  await expect(page.getByText('CT-A7K2P90')).toBeVisible();
  await expect(page.getByText('SUP-H3M8Q10')).toBeVisible();
  await expect(page.getByText('In Progress').first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  expect(calls.some(call => call.path.endsWith('/auth/me') && call.authorization === 'Bearer ' + token)).toBeTruthy();
  expect(calls.some(call => call.path.endsWith('/dashboard') && call.authorization === 'Bearer ' + token)).toBeTruthy();
  // Create an actual previous app history entry instead of about:blank.
  await page.goto('/dashboard?history=1');
  await expect(page.getByRole('heading', { name: 'Recent Incident Reports' })).toBeVisible();
  await page.getByRole('button', { name: 'Open administrator menu' }).click();
  await expect(page.locator('#profile-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#profile-menu')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Open administrator menu' })).toBeFocused();
  await page.getByRole('button', { name: 'Open administrator menu' }).click();
  await page.locator('#profile-menu').getByRole('button', { name: 'Logout' }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBeNull();
  await page.goBack();
  await expect(page).toHaveURL(/\/login$/);
});

test('expired token is removed on refresh', async ({ page }) => {
  const options = {};
  await mockApi(page, options);
  await signIn(page);
  options.expired = true;
  await page.reload();
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBeNull();
});

test('401 while requesting dashboard logs out', async ({ page }) => {
  await mockApi(page, { expired: true });
  await page.goto('/login');
  await page.getByLabel('Email address').fill(admin.email);
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBeNull();
});

test('empty tables show honest empty states', async ({ page }) => {
  await mockApi(page, { empty: true });
  await signIn(page);
  await expect(page.getByText('No recent incidents.')).toBeVisible();
  await expect(page.getByText('No recent support requests.')).toBeVisible();
});

test('dashboard errors hide internal details and Retry fetches again', async ({ page }) => {
  const options = { fail: true };
  await mockApi(page, options);
  await page.goto('/login');
  await page.getByLabel('Email address').fill(admin.email);
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Unable to load dashboard data.' })).toBeVisible();
  await expect(page.getByText('Internal secret stack trace')).toHaveCount(0);
  options.fail = false;
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByText('CT-A7K2P90')).toBeVisible();
});

test('session restore connection error offers Retry without discarding the token', async ({ page }) => {
  await mockApi(page);
  await signIn(page);
  await page.route('**/api/admin/auth/me', route => route.abort());
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Unable to restore your session' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('campustel_admin_token'))).toBe(token);
  await page.unroute('**/api/admin/auth/me');
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
});

test('loading has no fabricated values and duplicate sign-in is disabled', async ({ page }) => {
  await mockApi(page);
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/api/admin/auth/login', async route => {
    await pending;
    await route.fulfill({ json: { success: true, admin, token }, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.goto('/login');
  await page.getByLabel('Email address').fill(admin.email);
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Signing in…' })).toBeDisabled();
  await expect(page.getByRole('article')).toHaveCount(0);
  release();
  await expect(page).toHaveURL(/\/dashboard$/);
});

for (const [name, width, height] of [['desktop', 1440, 960], ['tablet', 900, 1100], ['mobile', 390, 844]]) {
  test(name + ' layout matches the reference structure without page overflow', async ({ page }) => {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({ width, height });
    await mockApi(page);
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Welcome Back' })).toBeVisible();
    await page.screenshot({ path: 'test-results/' + name + '-login.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await signIn(page);
    await page.screenshot({ path: 'test-results/' + name + '-dashboard.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    if (width < 768) {
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await expect(page.locator('.sidebar')).toBeVisible();
      await expect(page.getByRole('link', { name: 'Announcements', exact: true })).toHaveAttribute('href', '/announcements');
      await expect(page.getByRole('button', { name: 'Close navigation', exact: true })).toBeFocused();
      await page.screenshot({ path: 'test-results/mobile-drawer.png', fullPage: true });
      await page.keyboard.press('Escape');
      await expect(page.getByRole('button', { name: 'Open navigation' })).toBeFocused();
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
      await expect(page.locator('.sidebar--open')).toHaveCount(0);
      await page.getByRole('button', { name: 'Open navigation' }).click();
      await page.getByRole('button', { name: 'Logout', exact: true }).click();
      await expect(page).toHaveURL(/\/login$/);
    } else {
      await expect(page.getByRole('link', { name: 'Announcements', exact: true })).toHaveAttribute('href', '/announcements');
      expect(await page.locator('.sidebar').evaluate(element => element.getBoundingClientRect().width)).toBeGreaterThanOrEqual(200);
    }
    expect(errors).toEqual([]);
  });
}


test('logout in another tab clears the active dashboard session', async ({ page, context }) => {
  await mockApi(page);
  await signIn(page);
  const other = await context.newPage();
  await mockApi(other);
  await other.goto('/dashboard');
  await expect(other.getByRole('heading', { name: 'Recent Incident Reports' })).toBeVisible();
  await page.getByRole('button', { name: 'Logout', exact: true }).click();
  await expect(other).toHaveURL(/\/login$/);
});
