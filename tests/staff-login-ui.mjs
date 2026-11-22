import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
mkdirSync('.verification/ui', { recursive: true });
const errors = [];

const fixtureStore = `
import { defaultSettings, defaultProgrammes } from '/src/defaults.ts';
export const DEMO_ENABLED = false;
const user = { id: 'fixture-staff', name: 'Staff Reviewer', email: 'verified.staff@example.org', role: 'Super Admin', active: true, staffId: 'ENC-STAFF-001' };
const state = { students: [], payments: [], programmes: defaultProgrammes, classes: [], enquiries: [], activities: [], settings: defaultSettings, users: [user], permissions: ['students','payments','receipts','programmes','classes','enquiries','reports','staff','settings'] };
let session;
export async function request(path, body) {
  if (path === '/session') { if (!session) throw new Error('Please sign in.'); return session; }
  if (path === '/login') {
    window.__staffLoginCalls.push({ kind: body.kind, identifier: body.identifier });
    if (body.kind !== 'staff' || body.identifier !== user.staffId || window.__staffLoginError) throw new Error('Incorrect staff ID or password.');
    return session = { user, demo: false };
  }
  if (path === '/state') return state;
  if (path === '/logout') { session = undefined; return {}; }
  if (path === '/public') return { settings: defaultSettings, programmes: defaultProgrammes, demoAvailable: false };
  throw new Error('Unexpected fixture API operation.');
}
`;

async function open(viewport, path = '/admin') {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  await context.addInitScript(() => {
    window.__staffLoginCalls = [];
    window.__staffLoginError = false;
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname !== 'localhost' || request.method() !== 'GET') {
      await route.abort();
      return;
    }
    await route.continue();
  });
  await context.route('**/src/store.ts*', route => route.fulfill({ contentType: 'application/javascript', body: fixtureStore }));
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://localhost:5173' + path);
  await page.getByRole('heading', { name: 'Sign in.', exact: true }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

async function verifyEye(page) {
  const input = page.locator('.password-input input');
  for (const type of ['password', 'text', 'password']) {
    if (type === 'text') await page.getByRole('button', { name: 'Show password', exact: true }).click();
    else if (await page.getByRole('button', { name: 'Hide password', exact: true }).count()) await page.getByRole('button', { name: 'Hide password', exact: true }).click();
    assert.equal(await input.getAttribute('type'), type);
    const inputBox = await input.boundingBox();
    const eyeBox = await page.locator('.password-input button svg').boundingBox();
    assert.ok(Math.abs(inputBox.y + inputBox.height / 2 - eyeBox.y - eyeBox.height / 2) <= 1);
  }
}

try {
  for (const viewport of [{ width: 1366, height: 600 }, { width: 1440, height: 700 }, { width: 721, height: 800 }]) {
    const { context, page } = await open(viewport);
    const staffId = page.getByLabel('Staff ID');
    const signIn = page.getByRole('button', { name: 'Sign in', exact: true });
    await staffId.waitFor();
    assert.equal(await staffId.getAttribute('type'), 'text');
    assert.equal(await page.getByLabel('Email address').count(), 0);
    assert.equal(await page.getByRole('tab').count(), 2);
    await staffId.fill('invalid staff');
    assert.equal(await staffId.evaluate(el => el.validity.patternMismatch), true);
    await page.locator('.password-input input').fill('FixturePassword7!');
    await signIn.click();
    assert.equal(await page.evaluate(() => window.__staffLoginCalls.length), 0);
    await staffId.fill('staff@example.org');
    assert.equal(await staffId.evaluate(el => el.validity.patternMismatch), true, 'Email cannot be used as a staff login ID');
    await staffId.fill('ENC-STAFF-001');
    await verifyEye(page);
    const buttonBox = await signIn.boundingBox();
    assert.ok(buttonBox.y >= 0 && buttonBox.y + buttonBox.height <= viewport.height, 'Sign in button stays in the initial viewport');
    await page.evaluate(() => { window.__staffLoginError = true; });
    await signIn.click();
    await page.getByRole('alert').filter({ hasText: 'Incorrect staff ID or password.' }).waitFor();
    assert.equal(await staffId.inputValue(), 'ENC-STAFF-001');
    await page.evaluate(() => { window.__staffLoginError = false; });
    await signIn.click();
    await page.waitForURL('**/admin');
    await page.getByRole('heading', { name: /Welcome back, Staff/ }).waitFor();
    await page.locator('.sidebar-user').click();
    await page.getByRole('dialog', { name: 'Your staff account' }).waitFor();
    assert.ok(await page.getByText('verified.staff@example.org', { exact: true }).isVisible(), 'Authenticated profile keeps the verified Firebase email');
    assert.deepEqual(await page.evaluate(() => window.__staffLoginCalls), [
      { kind: 'staff', identifier: 'ENC-STAFF-001' },
      { kind: 'staff', identifier: 'ENC-STAFF-001' },
    ]);
    console.log(`PASS ${viewport.width}x${viewport.height}: staff ID validation, eye alignment, error and mocked verified-email session.`);
    await context.close();
  }
  for (const viewport of [{ width: 375, height: 667 }, { width: 320, height: 568 }, { width: 720, height: 800 }]) {
    for (const path of ['/admin', '/portal']) {
      const { context, page } = await open(viewport, path);
      await page.getByLabel('Index number').waitFor();
      assert.equal(await page.getByRole('tab').count(), 0);
      assert.equal(await page.getByLabel('Staff ID').count(), 0);
      assert.equal(await page.getByLabel('Email address').count(), 0);
      await verifyEye(page);
      const box = await page.getByRole('button', { name: 'Sign in', exact: true }).boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height <= viewport.height);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.equal(await page.evaluate(() => window.__staffLoginCalls.length), 0);
      await context.close();
    }
  }
  {
    const { context, page } = await open({ width: 1366, height: 600 });
    await page.getByLabel('Staff ID').fill('ENC-STAFF-001');
    await page.locator('.password-input input').fill('FixturePassword7!');
    await page.getByRole('button', { name: 'Show password', exact: true }).click();
    await page.setViewportSize({ width: 375, height: 667 });
    const index = page.getByLabel('Index number');
    await index.waitFor();
    assert.equal(await index.inputValue(), '');
    assert.equal(await page.locator('.password-input input').inputValue(), '');
    assert.equal(await page.locator('.password-input input').getAttribute('type'), 'password');
    await page.setViewportSize({ width: 1366, height: 600 });
    await page.getByRole('tab', { name: 'Staff portal', exact: true }).click();
    assert.equal(await page.getByLabel('Staff ID').inputValue(), '');
    assert.equal(await page.evaluate(() => window.__staffLoginCalls.length), 0);
    await page.screenshot({ path: '.verification/ui/staff-id-login.png', fullPage: true });
    await context.close();
  }
  assert.deepEqual(errors, [], 'No runtime errors');
  console.log('PASS mobile student-only login and cleared staff credentials on resize. All authentication requests were fixtures.');
} finally {
  await browser.close();
}
