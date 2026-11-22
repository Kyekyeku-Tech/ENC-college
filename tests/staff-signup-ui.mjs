import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const screenshots = '.verification/ui';
mkdirSync(screenshots, { recursive: true });
const errors = [];
const externalPosts = [];

// Replace only this browser's store module. Account creation, sign-in and data
// reads are fixtures; no Firebase account or production record is touched.
const fixtureStore = `
import { defaultSettings, defaultProgrammes } from '/src/defaults.ts';
export const DEMO_ENABLED = false;
const user = { id: 'fixture-admin', name: 'Signup Reviewer', email: 'signup-review@example.org', role: 'Super Admin', active: true, staffId: 'ENC-STAFF-001' };
const state = { students: [], payments: [], programmes: defaultProgrammes, classes: [], enquiries: [], activities: [], settings: defaultSettings, users: [user], permissions: ['students','payments','receipts','programmes','classes','enquiries','reports','staff','settings'] };
let session;
export async function request(path, body) {
  window.__fixtureApiCalls.push({ path, identifier: path === '/login' ? body.identifier : undefined });
  if (path === '/login') {
    if (body.kind !== 'staff' || body.identifier !== 'ENC-STAFF-001') throw new Error('Signup must sign in using its staff ID.');
    if (window.__fixtureLoginError) throw new Error('Fixture sign-in unavailable.');
    return session = { user, demo: false };
  }
  if (path === '/session') { if (!session) throw new Error('Please sign in.'); return session; }
  if (path === '/state') return state;
  if (path === '/public') return { settings: defaultSettings, programmes: defaultProgrammes, demoAvailable: false };
  if (path === '/logout') { session = undefined; return {}; }
  throw new Error('Unexpected fixture API operation.');
}
`;

async function open(viewport, overrides = {}) {
  const fixture = { createCalls: 0, statusError: false, completed: false, createError: false, ...overrides };
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    window.__fixtureApiCalls = [];
    window.__fixtureLoginError = false;
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname === '/api/setup/status') {
      await route.fulfill({ status: fixture.statusError ? 503 : 200, json: fixture.statusError
        ? { error: { code: 'unavailable', message: 'Fixture setup status unavailable.' } }
        : { available: !fixture.completed, completed: fixture.completed, csrfToken: 'fixture-csrf' } });
      return;
    }
    if (url.pathname === '/api/setup/admin') {
      assert.equal(request.method(), 'POST');
      assert.equal(request.headers()['x-enc-setup-token'], 'fixture-csrf');
      fixture.createCalls++;
      await route.fulfill({ status: fixture.createError ? 409 : 200, json: fixture.createError
        ? { error: { code: 'already-exists', message: 'An account with this email already exists.' } }
        : { created: true, email: 'signup-review@example.org', staffId: 'ENC-STAFF-001' } });
      return;
    }
    if (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1') {
      if (request.method() === 'POST') externalPosts.push(url.hostname);
      await route.abort();
      return;
    }
    if (request.method() !== 'GET') {
      assert.fail('Unexpected non-fixture mutation request.');
    }
    await route.continue();
  });
  await context.route('**/src/store.ts*', route => route.fulfill({ contentType: 'application/javascript', body: fixtureStore }));
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://localhost:5173/staff-signup');
  await page.locator('.setup-form').waitFor();
  await page.evaluate(() => document.fonts.ready);
  return { page, context, fixture };
}

async function fill(page) {
  await page.getByLabel('Full name').fill('Signup Reviewer');
  await page.getByLabel('Email address').fill('signup-review@example.org');
  await page.locator('.setup-password-row input').nth(0).fill('FixturePassword7!');
  await page.locator('.setup-password-row input').nth(1).fill('FixturePassword7!');
}

try {
  for (const viewport of [{ width: 1440, height: 700 }, { width: 375, height: 667 }, { width: 320, height: 568 }]) {
    const { page, context, fixture } = await open(viewport);
    const create = page.getByRole('button', { name: 'Create administrator account', exact: true });
    await create.waitFor();
    assert.equal(await page.locator('.setup-form input').count(), 5);
    const layout = await page.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth }));
    assert.ok(layout.documentWidth <= viewport.width && layout.bodyWidth <= viewport.width);
    await create.click();
    assert.equal(fixture.createCalls, 0, 'Required fields block empty submission');
    await fill(page);
    await page.getByLabel('Email address').fill('invalid-email');
    await create.click();
    assert.equal(await page.getByLabel('Email address').evaluate(el => el.validity.typeMismatch), true);
    assert.equal(fixture.createCalls, 0);
    await page.getByLabel('Email address').fill('signup-review@example.org');
    await page.getByLabel('Staff ID').fill('INVALID STAFF');
    assert.equal(await page.getByLabel('Staff ID').evaluate(el => el.validity.patternMismatch), true, 'Staff ID pattern must reject whitespace');
    await create.click();
    assert.equal(await page.getByLabel('Staff ID').evaluate(el => el.validity.patternMismatch), true);
    assert.equal(fixture.createCalls, 0);
    await page.getByLabel('Staff ID').fill('ENC-STAFF-001');
    await page.locator('.setup-password-row input').nth(0).fill('Short7!');
    await create.click();
    assert.equal(await page.locator('.setup-password-row input').nth(0).evaluate(el => el.validity.tooShort), true);
    assert.equal(fixture.createCalls, 0);
    await page.locator('.setup-password-row input').nth(0).fill('FixturePassword7!');
    await page.locator('.setup-password-row input').nth(1).fill('DifferentPassword7!');
    await create.click();
    await page.getByRole('alert').filter({ hasText: 'The passwords do not match.' }).waitFor();
    assert.equal(fixture.createCalls, 0, 'Mismatch is checked before creation');
    for (const label of ['password', 'confirm password']) {
      await page.getByRole('button', { name: `Show ${label}`, exact: true }).click();
      const input = page.locator('.setup-password-row input').nth(label === 'password' ? 0 : 1);
      assert.equal(await input.getAttribute('type'), 'text');
      await page.getByRole('button', { name: `Hide ${label}`, exact: true }).click();
      assert.equal(await input.getAttribute('type'), 'password');
    }
    await page.screenshot({ path: `${screenshots}/staff-signup-${viewport.width}.png`, fullPage: true });
    await page.locator('.setup-password-row input').nth(1).fill('FixturePassword7!');
    await create.click();
    await page.waitForURL('**/admin');
    await page.getByRole('heading', { name: /Welcome back, Signup/ }).waitFor();
    assert.equal(fixture.createCalls, 1, 'Successful signup creates exactly once');
    console.log(`PASS ${viewport.width}x${viewport.height}: layout, native validation, mismatch, eye toggles and mocked successful signup.`);
    await context.close();
  }
  {
    const { page, context, fixture } = await open({ width: 1440, height: 700 }, { createError: true });
    await page.getByRole('button', { name: 'Create administrator account', exact: true }).waitFor();
    await fill(page);
    await page.getByRole('button', { name: 'Create administrator account', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'An account with this email already exists.' }).waitFor();
    assert.equal(fixture.createCalls, 1);
    assert.equal(await page.getByLabel('Email address').inputValue(), 'signup-review@example.org');
    assert.ok(await page.getByRole('button', { name: 'Create administrator account', exact: true }).isEnabled());
    await context.close();
  }
  {
    const { page, context, fixture } = await open({ width: 375, height: 667 });
    await page.getByRole('button', { name: 'Create administrator account', exact: true }).waitFor();
    await fill(page);
    await page.evaluate(() => { window.__fixtureLoginError = true; });
    await page.getByRole('button', { name: 'Create administrator account', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Fixture sign-in unavailable.' }).waitFor();
    assert.equal(fixture.createCalls, 1);
    for (const label of ['Full name', 'Email address', 'Staff ID']) assert.equal(await page.getByLabel(label).getAttribute('readonly'), '');
    await page.evaluate(() => { window.__fixtureLoginError = false; });
    await page.getByRole('button', { name: 'Open admin portal', exact: true }).click();
    await page.waitForURL('**/admin');
    await page.getByRole('heading', { name: /Welcome back, Signup/ }).waitFor();
    assert.equal(fixture.createCalls, 1, 'Sign-in retry must not create another account');
    await context.close();
  }
  {
    const { page, context, fixture } = await open({ width: 375, height: 667 }, { statusError: true });
    await page.getByRole('alert').filter({ hasText: 'Fixture setup status unavailable.' }).waitFor();
    fixture.statusError = false;
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await page.getByRole('button', { name: 'Create administrator account', exact: true }).waitFor();
    assert.equal(fixture.createCalls, 0);
    await context.close();
  }
  {
    const { page, context, fixture } = await open({ width: 1440, height: 700 }, { completed: true });
    await page.getByRole('heading', { name: 'Setup is complete.', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Create administrator account', exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Go to staff sign-in', exact: true }).click();
    await page.waitForURL('**/admin');
    await page.getByLabel('Staff ID').waitFor();
    assert.equal(fixture.createCalls, 0);
    await context.close();
  }
  assert.deepEqual(errors, [], 'No browser runtime errors');
  assert.deepEqual(externalPosts, [], 'No external account/sign-in requests');
  console.log('PASS: creation error, setup retry, completed setup, and sign-in retry without duplicate creation; no live account requests.');
} finally {
  await browser.close();
}
