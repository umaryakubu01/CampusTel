import { test, expect } from '@playwright/test';

const configurations = [
  { path: '/incidents', title: 'Incidents', reference: 'reference', prefix: 'CT-MGMT', category: 'incidentType', filter: 'type',
    filterLabel: 'Incident Type', categoryValue: 'Theft', statuses: ['pending', 'reviewing', 'resolved'],
    initialLabel: 'Resolved', next: 'reviewing', nextLabel: 'Reviewing', notFound: 'Incident not found.' },
  { path: '/support', title: 'Support Requests', reference: 'ticket', prefix: 'SUP-MGMT', category: 'topic', filter: 'topic',
    filterLabel: 'Topic', categoryValue: 'Payment', statuses: ['open', 'in_progress', 'closed'],
    initialLabel: 'Closed', next: 'in_progress', nextLabel: 'In Progress', notFound: 'Support request not found.' },
];

async function setup(page, config, options = {}) {
  const records = Array.from({ length: 12 }, (_, index) => ({
    _id: String(index + 1).padStart(24, '0'),
    [config.reference]: config.prefix + index,
    [config.category]: index % 2 ? config.categoryValue : config.path === '/incidents' ? 'Accident' : 'Hostel',
    ...(config.path === '/incidents' ? { location: index % 2 ? 'Male Hostel - Block A' : 'Library' } : {}),
    phoneNumber: '+2348012345678', status: config.statuses[index % 3], adminNote: '', statusHistory: [],
    createdAt: '2026-09-14T10:15:00.000Z', updatedAt: '2026-09-14T10:15:00.000Z',
  })).reverse();
  const calls = [];
  await page.route('**/api/admin/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/admin', '');
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS' };
    const reply = (body, status = 200) => route.fulfill({ status, json: body, headers });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    calls.push({ path, query: Object.fromEntries(url.searchParams), method: request.method(), body: request.postData() ? request.postDataJSON() : undefined });
    if (path === '/auth/login') return reply({ success: true, token: 'management-test-token', admin: { name: 'Amina Yusuf', role: 'super_admin', email: 'admin@example.test' } });
    if (options.expired) return reply({ success: false }, 401);
    if (path === '/auth/me') return reply({ success: true, admin: { name: 'Amina Yusuf', role: 'super_admin', email: 'admin@example.test' } });
    if (path === '/dashboard') return reply({
      success: true, stats: { incidents: { total: 12, pending: 4 }, support: { total: 12, open: 4 },
        announcements: { active: 2 }, opportunities: { active: 3 } }, recentIncidents: [], recentSupportRequests: [],
    });
    if (path === config.path) {
      if (options.listFailure) return reply({ success: false, message: 'Internal MongoDB error' }, options.listFailure);
      let filtered = records.filter(record => {
        const search = (url.searchParams.get('search') || '').toLowerCase();
        return (!search || [record[config.reference], record.phoneNumber, record.location, record[config.category]].some(value => value?.toLowerCase().includes(search)))
          && (!url.searchParams.get('status') || record.status === url.searchParams.get('status'))
          && (!url.searchParams.get(config.filter) || record[config.category] === url.searchParams.get(config.filter));
      });
      const pageNumber = Number(url.searchParams.get('page') || 1);
      const limit = Number(url.searchParams.get('limit') || 10);
      return reply({ success: true, data: filtered.slice((pageNumber - 1) * limit, pageNumber * limit),
        pagination: { page: pageNumber, limit, total: filtered.length, pages: Math.ceil(filtered.length / limit) } });
    }
    const record = records.find(item => path === config.path + '/' + item._id || path === config.path + '/' + item._id + '/status');
    if (!record) return reply({ success: false }, 404);
    if (request.method() === 'PATCH') {
      if (options.hold) await options.hold;
      if (options.saveFailure) return reply({ success: false, message: 'Internal secret error' }, options.saveFailure);
      const { status, note } = request.postDataJSON();
      record.status = status;
      record.adminNote = note;
      record.updatedAt = '2026-09-15T10:15:00.000Z';
      record.statusHistory.push({ status, note, changedAt: record.updatedAt });
      return reply({ success: true, data: record, changed: true });
    }
    return reply({ success: true, data: record });
  });
  await page.goto('/login');
  await page.getByLabel('Email address').fill('admin@example.test');
  await page.getByLabel('Password', { exact: true }).fill('test-password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible();
  return { calls, records };
}

test('all management routes are protected', async ({ page }) => {
  for (const path of ['/incidents', '/incidents/123', '/support', '/support/123']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

for (const config of configurations) {
  test(config.title + ' list, search, filters and server pagination work', async ({ page }) => {
    const { calls } = await setup(page, config);
    const section = page.getByRole('region', { name: config.path === '/incidents' ? 'Recent Incident Reports' : 'Recent Support Requests', exact: true });
    await section.getByRole('link', { name: 'View all' }).click();
    await expect(page).toHaveURL(new RegExp(config.path + '$'));
    await expect(page.getByRole('heading', { name: config.title, exact: true })).toBeVisible();
    await expect(page.getByText('Page 1 of 2')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Previous', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText('Page 2 of 2')).toBeVisible();
    expect(calls.at(-1).query.page).toBe('2');
    await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
    await page.getByLabel('Search', { exact: true }).fill(config.prefix + '11');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByText('Showing 1–1 of 1 results')).toBeVisible();
    expect(calls.at(-1).query.search).toBe(config.prefix + '11');
    expect(calls.at(-1).query.page).toBe('1');
    await page.getByLabel('Search', { exact: true }).fill('');
    await page.getByLabel('Status', { exact: true }).selectOption(config.statuses[0]);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByText('Showing 1–4 of 4 results')).toBeVisible();
    expect(calls.at(-1).query.status).toBe(config.statuses[0]);
    await page.getByLabel(config.filterLabel, { exact: true }).selectOption(config.categoryValue);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByText('Showing 1–2 of 2 results')).toBeVisible();
    expect(calls.at(-1).query[config.filter]).toBe(config.categoryValue);
    await page.getByLabel('Search', { exact: true }).fill('No matching records');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByRole('heading', { name: config.path === '/incidents' ? 'No incidents found.' : 'No support requests found.' })).toBeVisible();
  });

  test(config.title + ' detail updates status, note and history; filtered Back works', async ({ page }) => {
    const { calls } = await setup(page, config);
    await page.goto(config.path + '?search=' + config.prefix + '11');
    await page.getByRole('link', { name: 'View ' + config.prefix + '11', exact: true }).click();
    await expect(page.getByRole('heading', { name: config.prefix + '11', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Update Status', exact: true })).toBeDisabled();
    await page.getByLabel('Status', { exact: true }).selectOption(config.next);
    await page.getByLabel('Admin Note', { exact: false }).fill('The team is reviewing this request.');
    await page.getByRole('button', { name: 'Update Status', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Status updated successfully.');
    await expect(page.locator('.details-card-heading .status-badge')).toHaveText(config.nextLabel);
    await expect(page.locator('.saved-note')).toContainText('The team is reviewing this request.');
    await expect(page.locator('.status-history li')).toHaveCount(1);
    expect(calls.find(call => call.method === 'PATCH').body).toEqual({ status: config.next, note: 'The team is reviewing this request.' });
    await expect(page.getByRole('button', { name: 'Update Status', exact: true })).toBeDisabled();
    await page.reload();
    await expect(page.locator('.details-card-heading .status-badge')).toHaveText(config.nextLabel);
    await page.getByRole('link', { name: 'Back to ' + config.title.toLowerCase(), exact: true }).click();
    await expect(page).toHaveURL(new RegExp('search=' + config.prefix + '11'));
    await expect(page.getByText('Showing 1–1 of 1 results')).toBeVisible();
  });

  test(config.title + ' 404, list failures, and update failures are readable and retryable', async ({ page }) => {
    const options = {};
    await setup(page, config, options);
    await page.goto(config.path + '/missing');
    await expect(page.getByRole('heading', { name: config.notFound })).toBeVisible();
    options.listFailure = 500;
    await page.goto(config.path);
    await expect(page.getByRole('heading', { name: 'Unable to load ' + config.title.toLowerCase() + '.' })).toBeVisible();
    await expect(page.getByText('Internal MongoDB error')).toHaveCount(0);
    options.listFailure = 0;
    await page.getByRole('button', { name: 'Retry' }).click();
    await page.getByRole('link', { name: 'View ' + config.prefix + '11', exact: true }).click();
    await expect(page.locator('.details-card-heading .status-badge')).toHaveText(config.initialLabel);
    options.saveFailure = 409;
    await page.getByLabel('Status', { exact: true }).selectOption(config.next);
    await page.getByRole('button', { name: 'Update Status', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText('This record changed. Refresh it and try again.');
    await expect(page.locator('.details-card-heading .status-badge')).toHaveText(config.initialLabel);
    options.saveFailure = 0;
    await page.getByRole('button', { name: 'Refresh details' }).click();
    await expect(page.getByRole('button', { name: 'Update Status', exact: true })).toBeDisabled();
  });

  test(config.title + ' mobile list/detail layout and saving state remain usable', async ({ page }) => {
    const options = {};
    const { calls } = await setup(page, config, options);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(config.path);
    await expect(page.getByRole('link', { name: 'View ' + config.prefix + '11', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: 'test-results/' + config.path.slice(1) + '-mobile-list.png', fullPage: true });
    await page.getByRole('link', { name: 'View ' + config.prefix + '11', exact: true }).click();
    await expect(page.locator('.details-card-heading .status-badge')).toHaveText(config.initialLabel);
    await page.getByLabel('Status', { exact: true }).selectOption(config.next);
    let release;
    options.hold = new Promise(resolve => { release = resolve; });
    await page.getByRole('button', { name: 'Update Status', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Updating…' })).toBeDisabled();
    expect(calls.filter(call => call.method === 'PATCH')).toHaveLength(1);
    release();
    await expect(page.getByRole('status')).toContainText('Status updated successfully.');
    await page.screenshot({ path: 'test-results/' + config.path.slice(1) + '-mobile-details.png', fullPage: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.screenshot({ path: 'test-results/' + config.path.slice(1) + '-desktop-details.png', fullPage: true });
    await page.getByRole('link', { name: 'Back to ' + config.title.toLowerCase(), exact: true }).click();
    await page.screenshot({ path: 'test-results/' + config.path.slice(1) + '-desktop-list.png', fullPage: true });
    options.expired = true;
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);
  });
}
