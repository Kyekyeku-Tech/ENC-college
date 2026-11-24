import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
const fixtureFirebase = `
import { studentEmailBase, formatStudentIndex } from '/functions/student-identity.mjs';
export const auth = {}, firestore = {};
export async function callFunction(name, data) {
  window.__identityCalls.push({ name, data: structuredClone(data) });
  if (name === 'allocateStudentIdentity') {
    if (!window.__reservations[data.studentId]) window.__reservations[data.studentId] = {
      indexNumber: formatStudentIndex(new Date().getFullYear(), Object.keys(window.__reservations).length + 1),
      email: studentEmailBase(data.firstName, data.lastName).replace('@', '2@'),
    };
    return structuredClone(window.__reservations[data.studentId]);
  }
  if (!['createStudentAccount','resetStudentPassword'].includes(name)) throw new Error('Unexpected fixture callable.');
  if (window.__callableFailure) throw new Error('Fixture account service unavailable.');
  const student = window.__fixtureState.students.find(student => student.id === data.studentId);
  if (!student) throw new Error('Fixture student missing.');
  if (name === 'createStudentAccount') student.accountUid = 'fixture-student-account';
  return { email: student.email, indexNumber: student.indexNumber, password: data.password || 'FixtureGenerated7!' };
}
`;
const fixtureStore = `
import { defaultSettings, defaultProgrammes } from '/src/defaults.ts';
import { calculateStudent } from '/src/business.ts';
import { callFunction } from '/src/firebase.ts';
export const DEMO_ENABLED = false;
const user = { id: 'fixture-admin', name: 'Identity Reviewer', email: 'reviewer@example.org', role: window.__fixtureRole, active: true };
const state = window.__fixtureState = { students: window.__seedStudent ? [window.__seedStudent] : [], payments: [], programmes: defaultProgrammes, classes: [], enquiries: [], activities: [], settings: defaultSettings, users: [user], permissions: window.__fixtureRole === 'Registration Officer' ? ['students','enquiries'] : ['students','payments','receipts','classes','programmes','enquiries','reports','staff','settings'] };
export async function request(path, body) {
  if (path === '/session') return { user, demo: false };
  if (path === '/state') return structuredClone(state);
  if (path === '/students' && body) {
    window.__registrationIds.push(body.studentId);
    const identity = await callFunction('allocateStudentIdentity', { studentId: body.studentId, firstName: body.firstName, lastName: body.lastName });
    if (window.__failSaveOnce) { window.__failSaveOnce = false; throw new Error('Fixture financial save unavailable.'); }
    const student = calculateStudent({ ...body, ...identity, id: body.studentId, createdAt: new Date().toISOString(), paid: Number(body.initialPayment) || 0 });
    state.students.push(student);
    return structuredClone(student);
  }
  throw new Error('Unexpected fixture API operation.');
}
`;

function student(linked = false) {
  return {
    id: 'fixture-mobile-student', firstName: 'Abena', middleName: '', lastName: 'Mensah',
    indexNumber: `ENC/${new Date().getFullYear()}/002`, email: 'abena.mensah2@enccollege.site',
    contactEmail: 'abena.contact@example.org', phone: '+233 24 000 0000', whatsapp: '',
    gender: '', dob: '', address: '', guardianName: '', guardianPhone: '', programme: 'wassce',
    year: String(new Date().getFullYear()), registrationStatus: 'Pending', attending: true,
    classType: 'Morning', subjects: [], registrationReference: '', previousExam: '', notes: '',
    totalFees: 3000, netFees: 3000, registrationFee: 1200, classFee: 1800, discount: 0,
    paid: 0, balance: 3000, paymentStatus: 'Unpaid', createdAt: new Date().toISOString(),
    ...(linked ? { accountUid: 'fixture-existing-account' } : {}),
  };
}

async function open(path, options = {}) {
  const context = await browser.newContext({ viewport: options.viewport || { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await context.addInitScript(options => {
    window.__identityCalls = [];
    window.__registrationIds = [];
    window.__reservations = {};
    window.__seedStudent = options.seedStudent;
    window.__fixtureRole = options.role || 'Super Admin';
    window.__failSaveOnce = false;
    window.__callableFailure = false;
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async value => { window.__copiedCredentials = value; } } });
  }, options);
  await context.route('**/*', route => {
    const request = route.request();
    return new URL(request.url()).hostname === 'localhost' && request.method() === 'GET' ? route.continue() : route.abort();
  });
  await context.route('**/src/firebase.ts*', route => route.fulfill({ contentType: 'application/javascript', body: fixtureFirebase }));
  await context.route('**/src/store.ts*', route => route.fulfill({ contentType: 'application/javascript', body: fixtureStore }));
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://localhost:5173' + path);
  return { context, page };
}

async function openPortal(page, linked = false) {
  await page.getByRole('button', { name: linked ? 'Portal access' : 'Create portal account', exact: true }).click();
  await page.getByRole('dialog', { name: linked ? 'Student portal access' : 'Create student portal account', exact: true }).waitFor();
  const modal = page.getByRole('dialog');
  assert.equal(await modal.getByRole('textbox', { name: 'Index number' }).count(), 0);
  assert.equal(await modal.getByRole('textbox', { name: /email/i }).count(), 0, 'Allocated identity fields cannot be edited');
  return modal;
}

async function customPassword(page, modal, linked = false) {
  await modal.getByRole('combobox', { name: linked ? 'Reset password' : 'Initial password', exact: true }).selectOption('custom');
  const input = modal.locator('.password-input input');
  const submit = modal.getByRole('button', { name: linked ? 'Reset student password' : 'Create portal account', exact: true });
  const before = await page.evaluate(() => window.__identityCalls.length);
  await input.fill('Short7!');
  await submit.click();
  assert.equal(await input.evaluate(el => el.validity.tooShort), true);
  assert.equal(await page.evaluate(() => window.__identityCalls.length), before, 'Short custom passwords never reach account services');
  await input.fill('FixtureCustom8!');
  await modal.getByRole('button', { name: 'Show new password', exact: true }).click();
  assert.equal(await input.getAttribute('type'), 'text');
  const inputBox = await input.boundingBox(), eyeBox = await modal.locator('.password-input button svg').boundingBox();
  assert.ok(Math.abs(inputBox.y + inputBox.height / 2 - eyeBox.y - eyeBox.height / 2) <= 1);
  await modal.getByRole('button', { name: 'Hide new password', exact: true }).click();
  assert.equal(await input.getAttribute('type'), 'password');
  return submit;
}

try {
  {
    const { context, page } = await open('/admin/register');
    await page.getByLabel('First name').fill('Abena');
    await page.getByLabel('Last name').fill('Mensah');
    await page.getByLabel('Phone number', { exact: false }).fill('+233 24 000 0000');
    const preview = page.getByLabel('Student email (automatic)');
    assert.equal(await preview.getAttribute('readonly'), '');
    assert.equal(await preview.inputValue(), 'abena.mensah@enccollege.site');
    await page.getByLabel('Contact email (optional)').fill('invalid-contact');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Enter a valid contact email address or leave it blank.' }).waitFor();
    await page.getByLabel('Contact email (optional)').fill('contact@example.org');
    for (let step = 0; step < 5; step++) await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.evaluate(() => { window.__failSaveOnce = true; });
    await page.getByRole('button', { name: 'Save student', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: 'Fixture financial save unavailable.' }).waitFor();
    await page.getByRole('button', { name: 'Save student', exact: true }).click();
    await page.getByRole('heading', { name: 'Abena Mensah', exact: true }).waitFor();
    const record = await page.evaluate(() => window.__fixtureState.students[0]);
    const ids = await page.evaluate(() => window.__registrationIds);
    assert.equal(ids.length, 2);
    assert.equal(ids[0], ids[1], 'Financial retry retains the form studentId');
    assert.ok(!record.id.includes('/'));
    assert.ok(page.url().endsWith('/admin/students/' + record.id));
    assert.equal(record.indexNumber, `ENC/${new Date().getFullYear()}/001`);
    assert.equal(record.email, 'abena.mensah2@enccollege.site');
    assert.equal(record.contactEmail, 'contact@example.org');
    const modal = await openPortal(page);
    assert.ok(await modal.getByText(record.indexNumber, { exact: true }).isVisible());
    await modal.getByRole('button', { name: 'Create portal account', exact: true }).click();
    await modal.locator('.credential-password').waitFor();
    assert.equal(await modal.locator('.credential-password').textContent(), 'FixtureGenerated7!');
    await modal.getByRole('button', { name: 'Copy credentials', exact: true }).click();
    assert.ok((await page.evaluate(() => window.__copiedCredentials)).includes(record.indexNumber));
    const creation = (await page.evaluate(() => window.__identityCalls)).at(-1);
    assert.equal(creation.name, 'createStudentAccount');
    assert.deepEqual(creation.data, { studentId: record.id });
    await modal.getByRole('button', { name: 'Done', exact: true }).click();
    const reset = await openPortal(page, true);
    const submit = await customPassword(page, reset, true);
    await submit.click();
    await reset.locator('.credential-password').waitFor();
    const custom = (await page.evaluate(() => window.__identityCalls)).at(-1);
    assert.deepEqual(custom, { name: 'resetStudentPassword', data: { studentId: record.id, password: 'FixtureCustom8!' } });
    await reset.getByRole('button', { name: 'Done', exact: true }).click();
    const generatedReset = await openPortal(page, true);
    assert.equal(await generatedReset.locator('.credential-password').count(), 0, 'Old credentials disappear when the dialog is closed');
    await generatedReset.getByRole('button', { name: 'Reset student password', exact: true }).click();
    await generatedReset.locator('.credential-password').waitFor();
    assert.deepEqual((await page.evaluate(() => window.__identityCalls)).at(-1), { name: 'resetStudentPassword', data: { studentId: record.id } });
    assert.equal(await page.evaluate(() => 'password' in window.__fixtureState.students[0]), false);
    await context.close();
  }
  {
    const seed = student();
    const { context, page } = await open('/admin/students/' + seed.id, { seedStudent: seed, viewport: { width: 375, height: 667 } });
    const modal = await openPortal(page);
    const submit = await customPassword(page, modal);
    await page.evaluate(() => { window.__callableFailure = true; });
    await submit.click();
    await modal.getByRole('alert').filter({ hasText: 'Fixture account service unavailable.' }).waitFor();
    await page.evaluate(() => { window.__callableFailure = false; });
    await submit.click();
    await modal.locator('.credential-password').waitFor();
    assert.deepEqual((await page.evaluate(() => window.__identityCalls)).at(-1), { name: 'createStudentAccount', data: { studentId: seed.id, password: 'FixtureCustom8!' } });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await context.close();
  }
  {
    const seed = student(true);
    const { context, page } = await open('/admin/students/' + seed.id, { seedStudent: seed, role: 'Registration Officer' });
    const modal = await openPortal(page, true);
    assert.equal(await modal.getByRole('button', { name: 'Reset student password', exact: true }).count(), 0);
    assert.ok(await modal.getByText("Ask an administrator to reset this student's password.", { exact: true }).isVisible());
    assert.equal(await page.evaluate(() => window.__identityCalls.length), 0);
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log('PASS: automatic email preview, contact validation, stable registration retry, allocated identity display, generated/custom account creation and reset, private credential lifetime, mobile alignment, and registrar reset restriction. All account services were fixtures.');
} finally {
  await browser.close();
}
