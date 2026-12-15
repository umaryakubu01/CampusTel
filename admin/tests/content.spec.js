import { test, expect } from '@playwright/test';
const configs = [
  { path: '/announcements', title: 'Announcements', singular: 'Announcement', category: 'category', value: 'academic', field: 'message' },
  { path: '/opportunities', title: 'Opportunities', singular: 'Opportunity', category: 'type', value: 'internship', field: 'description' },
  { path: '/information', title: 'Campus Information', singular: 'Campus information', category: 'category', value: 'registration_guide', field: 'content' },
];
const cap = text => text.charAt(0).toUpperCase() + text.slice(1);
async function setup(page, config, options = {}) {
  const records = Array.from({ length: 12 }, (_, i) => ({ _id: String(i + 1).padStart(24, '0'), title: 'Demo content ' + i,
    [config.category]: config.value, [config.field]: 'Demo campus guidance.', isActive: i % 2 === 0,
    ...(config.path === '/announcements' ? { scope: 'general', publicationStatus: i % 2 === 0 ? 'published' : 'draft' } : {}),
    ...(config.field === 'description' ? { deadline: '2020-10-30T00:00:00.000Z' } : {}),
    createdAt: '2026-09-14T10:00:00.000Z', updatedAt: '2026-09-14T10:00:00.000Z' }));
  const calls = [];
  await page.route('**/api/admin/**', async route => {
    const request = route.request(); const url = new URL(request.url()); const path = url.pathname.replace('/api/admin', ''); const method = request.method();
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS' };
    const reply = (body, status = 200) => route.fulfill({ status, json: body, headers });
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const body = request.postData() ? request.postDataJSON() : undefined;
    calls.push({ path, method, body, query: Object.fromEntries(url.searchParams) });
    if (options.expired) return reply({ success: false }, 401);
    if (path === '/auth/me') return reply({ success: true, admin: { name: 'Amina Yusuf', role: 'super_admin', email: 'admin@example.test' } });
    if (options.failure && path.startsWith(config.path)) return reply({ success: false, message: 'Sensitive database error' }, options.failure);
    if (path === config.path && method === 'GET') {
      const selected = records.filter(record => (!url.searchParams.get('search') || record.title.includes(url.searchParams.get('search')))
        && (!url.searchParams.has('isActive') || String(record.isActive) === url.searchParams.get('isActive'))
        && (!url.searchParams.has(config.category) || record[config.category] === url.searchParams.get(config.category)));
      const pageNumber = Number(url.searchParams.get('page') || 1), limit = Number(url.searchParams.get('limit') || 10);
      return reply({ success: true, data: selected.slice((pageNumber - 1) * limit, pageNumber * limit), pagination: { page: pageNumber, limit, total: selected.length, pages: Math.ceil(selected.length / limit) } });
    }
    if (method === 'POST' && path === config.path) {
      if (options.hold) await options.hold;
      const data = { ...body, _id: 'f'.repeat(24), createdAt: '2026-09-15T12:00:00.000Z', updatedAt: '2026-09-15T12:00:00.000Z',
        ...(config.path === '/announcements' ? { scope: 'general', publicationStatus: 'draft' } : {}) };
      records.unshift(data); return reply({ success: true, data }, 201);
    }
    if (config.path === '/announcements' && path.endsWith('/publication') && method === 'PATCH') {
      const record = records.find(item => path === config.path + '/' + item._id + '/publication');
      if (!record) return reply({ success: false }, 404);
      record.publicationStatus = body.status; return reply({ success: true, data: record });
    }
    const record = records.find(item => path === config.path + '/' + item._id);
    if (!record) return reply({ success: false }, 404);
    if (method === 'PATCH') { if (options.hold) await options.hold; Object.assign(record, body); return reply({ success: true, data: record }); }
    if (method === 'DELETE') { if (options.hold) await options.hold; records.splice(records.indexOf(record), 1); return reply({ success: true }); }
    return reply({ success: true, data: record });
  });
  await page.addInitScript(() => localStorage.setItem('campustel_admin_token', 'content-fixture-token'));
  await page.goto(config.path);
  await expect(page.getByRole('heading', { name: config.title, exact: true })).toBeVisible();
  return { calls, records };
}

test('all nine content routes require authentication', async ({ page }) => {
  for (const config of configs) for (const suffix of ['', '/new', '/123/edit']) {
    await page.goto(config.path + suffix); await expect(page).toHaveURL(/\/login$/);
  }
});
for (const config of configs) {
  test(config.title + ' server pagination, search and filters', async ({ page }) => {
    const { calls } = await setup(page, config);
    await expect(page.getByText('Page 1 of 2')).toBeVisible();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(page.getByText('Page 2 of 2')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
    await page.getByLabel('Search', { exact: true }).fill('Demo content 0');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByText('1 results', { exact: true })).toBeVisible(); expect(calls.at(-1).query.page).toBe('1');
    await page.getByLabel('Search', { exact: true }).fill('');
    await page.getByLabel('Status', { exact: true }).selectOption('false');
    await page.getByLabel(cap(config.category), { exact: true }).selectOption(config.value);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByText('6 results', { exact: true })).toBeVisible();
    expect(calls.at(-1).query.isActive).toBe('false'); expect(calls.at(-1).query[config.category]).toBe(config.value);
    await page.getByLabel('Search', { exact: true }).fill('nonexistent content');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'No content found.' })).toBeVisible();
  });
  test(config.title + (config.path === '/announcements' ? ' create, edit and publish within scope' : ' create, edit, deactivate, restore and confirmed delete'), async ({ page }) => {
    const options = {}; const { calls } = await setup(page, config, options);
    await page.getByRole('link', { name: 'Create ' + config.singular, exact: true }).click();
    await page.getByRole('button', { name: 'Create ' + config.singular, exact: true }).click();
    expect(calls.filter(call => call.method === 'POST')).toHaveLength(0);
    await page.getByLabel('Title', { exact: true }).fill('Demo student guidance');
    await page.getByLabel(cap(config.category), { exact: true }).selectOption(config.value);
    await page.getByLabel(cap(config.field), { exact: true }).fill('Students should follow the department guidance.');
    if (config.field === 'description') await page.getByLabel('Deadline', { exact: true }).fill('2028-10-30');
    let release; options.hold = new Promise(resolve => { release = resolve; });
    await page.getByRole('button', { name: 'Create ' + config.singular, exact: true }).click();
    await expect(page.getByRole('button', { name: 'Saving…' })).toBeDisabled(); expect(calls.filter(call => call.method === 'POST')).toHaveLength(1);
    release(); options.hold = null;
    await expect(page.getByRole('status')).toHaveText(config.singular + ' created successfully.');
    await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Demo student guidance');
    await page.getByLabel('Title', { exact: true }).fill('Updated student guidance');
    await page.getByLabel('Active', { exact: true }).uncheck();
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByRole('status')).toHaveText(config.singular + ' updated successfully.');
    expect(calls.findLast(call => call.method === 'PATCH').body.isActive).toBe(false);
    await page.reload(); await expect(page.getByLabel('Active', { exact: true })).not.toBeChecked();
    await page.getByRole('link', { name: 'Back to ' + config.title.toLowerCase(), exact: true }).click();
    if (config.path === '/announcements') {
      await page.getByRole('button', { name: 'Manage My Announcements' }).click();
      const row = page.getByRole('row').filter({ hasText: 'Updated student guidance' });
      await expect(row.getByText('draft', { exact: true })).toBeVisible();
      await row.getByRole('button', { name: 'Publish' }).click();
      await expect(page.getByText('Announcement published.', { exact: true })).toBeVisible();
      await expect(row.getByRole('button', { name: 'Unpublish' })).toBeVisible();
      expect(calls.filter(call => call.method === 'DELETE')).toHaveLength(0);
      return;
    }
    const row = page.getByRole('row').filter({ hasText: 'Updated student guidance' });
    await expect(row.getByText('Inactive', { exact: true })).toBeVisible();
    await row.getByRole('button', { name: 'Delete Updated student guidance' }).click();
    const dialog = page.getByRole('dialog'); await expect(dialog).toContainText('This action cannot be undone.');
    await expect(dialog.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
    await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0);
    expect(calls.filter(call => call.method === 'DELETE')).toHaveLength(0);
    await row.getByRole('button', { name: 'Delete Updated student guidance' }).click();
    options.hold = new Promise(resolve => { release = resolve; });
    await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Deleting…' })).toBeDisabled();
    await page.keyboard.press('Escape'); await expect(dialog).toBeVisible();
    release(); options.hold = null;
    await expect(page.getByRole('status').filter({ hasText: 'deleted successfully.' })).toHaveText(config.singular + ' deleted successfully.');
    expect(calls.filter(call => call.method === 'DELETE')).toHaveLength(1);
    await expect(page.getByText('Updated student guidance', { exact: true })).toHaveCount(0);
  });
  test(config.title + (config.path === '/announcements' ? ' errors, mobile forms and navigation' : ' errors, mobile forms, modal and navigation'), async ({ page }) => {
    const options = {}; await setup(page, config, options);
    await page.goto(config.path + '/missing/edit');
    await expect(page.getByRole('heading', { name: config.singular + ' not found.' })).toBeVisible();
    options.failure = 500; await page.goto(config.path);
    await expect(page.getByRole('alert')).toContainText('temporarily unavailable');
    await expect(page.getByText('Sensitive database error')).toHaveCount(0);
    options.failure = null; await page.getByRole('button', { name: 'Retry' }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await page.getByRole('link', { name: config.title, exact: true }).click();
    await expect(page.locator('.sidebar--open')).toHaveCount(0);
    if (config.path === '/announcements') await page.getByRole('button', { name: 'Manage My Announcements' }).click();
    await page.getByRole('link', { name: 'Edit Demo content 0', exact: true }).click();
    await expect(page.getByLabel('Title', { exact: true })).toHaveValue('Demo content 0');
    options.failure = config.field === 'content' ? 409 : 400;
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByRole('alert')).toContainText(config.field === 'content' ? 'already has active information' : 'required fields');
    options.failure = null; await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByRole('status')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: 'test-results/' + config.path.slice(1) + '-mobile-form.png', fullPage: true });
    await page.getByRole('link', { name: 'Back to ' + config.title.toLowerCase(), exact: true }).click();
    if (config.path === '/announcements') {
      await page.getByRole('button', { name: 'Manage My Announcements' }).click();
      await expect(page.getByRole('button', { name: 'Unpublish', exact: true }).first()).toBeVisible();
      return;
    }
    if (config.field === 'description') await expect(page.getByText('Expired', { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Delete Demo content 0', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.screenshot({ path: 'test-results/' + config.path.slice(1) + '-mobile-delete.png', fullPage: true });
    options.failure = 500; await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText('temporarily unavailable');
    options.failure = null; await page.getByRole('dialog').getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.screenshot({ path: 'test-results/' + config.path.slice(1) + '-desktop-list.png', fullPage: true });
    options.expired = true; await page.reload(); await expect(page).toHaveURL(/\/login$/);
  });
}
