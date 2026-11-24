import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { transformSync } from 'esbuild';
import * as defaults from '../src/defaults.ts';
import * as business from '../src/business.ts';
import * as identity from '../functions/student-identity.mjs';

function fixture() {
  const records = new Map([
    ['accounts/fixture-staff', { kind: 'staff', active: true }],
    ['staff/fixture-staff', { name: 'Fixture Administrator', role: 'Super Admin', active: true }],
    ...defaults.defaultProgrammes.map(programme => ['programmes/' + programme.id, structuredClone(programme)]),
  ]);
  const allocations = new Map(), calls = [];
  const auth = { currentUser: { uid: 'fixture-staff' }, authStateReady: async () => {} };
  const snapshot = ref => ({ id: ref.id, exists: () => records.has(ref.path), data: () => structuredClone(records.get(ref.path)) });
  const firestoreSdk = {
    doc: (_db, ...parts) => ({ path: parts.join('/'), id: parts.at(-1) }),
    getDoc: async ref => snapshot(ref),
    serverTimestamp: () => 'fixture-server-time',
    async runTransaction(_db, callback) {
      const writes = [];
      const tx = {
        get: async ref => snapshot(ref),
        set: (ref, value) => writes.push([ref.path, structuredClone(value)]),
        update: (ref, value) => writes.push([ref.path, { ...records.get(ref.path), ...structuredClone(value) }]),
      };
      const result = await callback(tx);
      for (const [path, value] of writes) records.set(path, value);
      return result;
    },
  };
  const firebase = {
    auth,
    firestore: {},
    async callFunction(name, data) {
      calls.push({ name, data: structuredClone(data) });
      assert.equal(name, 'allocateStudentIdentity');
      if (!allocations.has(data.studentId)) {
        const sequence = allocations.size + 1;
        const base = identity.studentEmailBase(data.firstName, data.lastName);
        const email = [...allocations.values()].some(entry => entry.email === base)
          ? base.replace('@', `${sequence}@`) : base;
        allocations.set(data.studentId, { indexNumber: identity.formatStudentIndex(new Date().getFullYear(), sequence), email });
      }
      return structuredClone(allocations.get(data.studentId));
    },
  };
  const modules = {
    'firebase/auth': {},
    'firebase/firestore': firestoreSdk,
    './firebase': firebase,
    '../functions/student-identity.mjs': identity,
    './defaults': defaults,
    './business': business,
  };
  const source = readFileSync(new URL('../src/store.ts', import.meta.url), 'utf8')
    .replaceAll('import.meta.env', '({ VITE_ENABLE_DEMO: "false" })');
  const code = transformSync(source, { loader: 'ts', format: 'cjs', target: 'es2022' }).code;
  const module = { exports: {} };
  vm.runInNewContext(code, {
    module, exports: module.exports, crypto: globalThis.crypto,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    require: name => { assert.ok(modules[name], `Unexpected store dependency: ${name}`); return modules[name]; },
    fetch: () => { throw new Error('Live requests are forbidden in this fixture.'); },
  });
  return { request: module.exports.request, records, allocations, calls };
}

function registration(studentId, overrides = {}) {
  return {
    programme: 'wassce', year: String(new Date().getFullYear()),
    middleName: '', gender: '', dob: '', whatsapp: '', address: '',
    guardianName: '', guardianPhone: '', classType: 'Morning', subjects: [],
    registrationStatus: 'Pending', registrationReference: '', previousExam: '',
    attending: true, discount: 0, notes: '',
    studentId, firstName: 'Abena', lastName: 'Mensah', phone: '+233 24 000 0000',
    email: '', contactEmail: 'contact@example.org', totalFees: 3000,
    registrationFee: 1200, classFee: 1800, initialPayment: 1500,
    paymentMethod: 'Cash', paymentDate: new Date().toISOString().slice(0, 10),
    ...overrides,
  };
}

test('registration trusts allocated index/email and preserves internal payment links on retries', async () => {
  const f = fixture();
  await f.request('/session');
  const first = await f.request('/students', registration('fixture-student-first'));
  assert.equal(first.id, 'fixture-student-first');
  assert.equal(first.indexNumber, identity.formatStudentIndex(new Date().getFullYear(), 1));
  assert.equal(first.email, 'abena.mensah@enccollege.site');
  assert.equal(first.contactEmail, 'contact@example.org');
  const stored = f.records.get('students/' + first.id);
  assert.equal(stored.paidCents, 150000);
  const payment = [...f.records.entries()].find(([path]) => path.startsWith('payments/'))[1];
  assert.equal(payment.studentId, first.id);
  assert.equal(payment.studentSnapshot.indexNumber, first.indexNumber);
  assert.equal(payment.studentSnapshot.email, 'contact@example.org', 'Receipt email is the real contact address');
  await f.request('/students', registration('fixture-student-first'));
  assert.equal(f.calls.length, 1, 'An already saved student must not allocate again');
  assert.equal([...f.records.keys()].filter(path => path.startsWith('payments/')).length, 1);
  const duplicateName = await f.request('/students', registration('fixture-student-second', { initialPayment: 0 }));
  assert.equal(duplicateName.indexNumber, identity.formatStudentIndex(new Date().getFullYear(), 2));
  assert.equal(duplicateName.email, 'abena.mensah2@enccollege.site', 'Persist the server collision suffix instead of the preview alias');
});

test('failed financial save retries the same allocated identity, and enquiry conversion preserves contact email', async () => {
  const f = fixture();
  await f.request('/session');
  f.records.get('programmes/wassce').active = false;
  await assert.rejects(f.request('/students', registration('fixture-retry', { initialPayment: 0 })), /active programme/);
  assert.equal(f.records.has('students/fixture-retry'), false);
  const reserved = structuredClone(f.allocations.get('fixture-retry'));
  f.records.get('programmes/wassce').active = true;
  const saved = await f.request('/students', registration('fixture-retry', { initialPayment: 0 }));
  assert.equal(saved.indexNumber, reserved.indexNumber);
  assert.equal(saved.email, reserved.email);
  f.records.set('enquiries/fixture-enquiry', {
    name: 'Efua Boateng', phone: '+233 24 000 0000', whatsapp: '',
    email: 'efua.contact@example.org', programme: 'wassce', year: String(new Date().getFullYear()),
    attending: true, message: 'Fixture enquiry', status: 'New',
  });
  const converted = await f.request('/enquiries/fixture-enquiry/convert', {});
  assert.equal(converted.id, 'ENC-ENQUIRY-fixture-enquiry');
  assert.ok(!converted.id.includes('/'));
  assert.equal(converted.indexNumber, identity.formatStudentIndex(new Date().getFullYear(), 2));
  assert.equal(converted.email, 'efua.boateng@enccollege.site');
  assert.equal(converted.contactEmail, 'efua.contact@example.org');
  assert.equal(f.records.get('enquiries/fixture-enquiry').studentId, converted.id);
  const before = f.calls.length;
  await assert.rejects(f.request('/enquiries/fixture-enquiry/convert', {}), /already been converted/);
  assert.equal(f.calls.length, before, 'Duplicate conversion must not allocate another identity');
});
