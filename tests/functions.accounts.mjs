import assert from "node:assert/strict";
import { before, beforeEach, after, test } from "node:test";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { createAccountHandlers } from "../functions/account-handlers.mjs";

// These tests create fixtures only inside local demo-project emulators.
if (
  !/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || "") ||
  !/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST || "")
)
  throw new Error(
    "Account security tests require local Firestore and Auth emulators.",
  );
process.env.GCLOUD_PROJECT = "demo-enc-academy";
const requireFunctions = createRequire(
  new URL("../functions/index.js", import.meta.url),
);
const { initializeApp, getApps, deleteApp } =
  requireFunctions("firebase-admin/app");
const { getAuth } = requireFunctions("firebase-admin/auth");
const { getFirestore } = requireFunctions("firebase-admin/firestore");
const app =
  getApps().find((a) => a.name === "[DEFAULT]") ||
  initializeApp({ projectId: process.env.GCLOUD_PROJECT });
const auth = getAuth(app),
  db = getFirestore(app);
const {
  resetStudentPassword,
  staffSignIn,
  createStaffAccount,
  allocateStudentIdentity,
  createStudentAccount,
  studentSignIn,
} = createAccountHandlers({
  auth,
  db,
  projectId: process.env.GCLOUD_PROJECT,
  authEmulatorHost: process.env.FIREBASE_AUTH_EMULATOR_HOST,
});
const studentId = "ENC-TEST-001",
  indexNumber = "ENC-INDEX-001",
  email = "student-fixture@example.org";
const password = "FixturePasswordOnly1!";
const mappingKey = createHash("sha256")
  .update("STUDENT:" + indexNumber)
  .digest("hex");
let adminUser, studentUser, staffUser;

async function clear() {
  for (const name of [
    "staff",
    "accounts",
    "students",
    "activities",
    "loginIdentifiers",
    "staffIdentifiers",
    "loginAttempts",
    "studentIdentityReservations",
    "studentIdentityCounters",
    "studentEmailCounters",
    "studentEmailClaims",
  ])
    await db.recursiveDelete(db.collection(name));
  const users = await auth.listUsers();
  if (users.users.length)
    await auth.deleteUsers(users.users.map((user) => user.uid));
}
before(async () => {
  assert.equal(app.options.projectId, "demo-enc-academy");
});
beforeEach(async () => {
  await clear();
  adminUser = await auth.createUser({
    email: "admin-fixture@example.org",
    password,
  });
  studentUser = await auth.createUser({ email, password });
  staffUser = await auth.createUser({
    email: "staff-fixture@example.org",
    password,
  });
  await db.doc(`staff/${adminUser.uid}`).set({
    name: "Fixture Admin",
    email: adminUser.email,
    staffId: "ENC-STAFF-001",
    role: "Super Admin",
    active: true,
  });
  await db.doc(`accounts/${adminUser.uid}`).set({
    kind: "staff",
    email: adminUser.email,
    staffId: "ENC-STAFF-001",
    active: true,
  });
  await db.doc(`staff/${staffUser.uid}`).set({
    name: "Protected Staff",
    email: staffUser.email,
    staffId: "ENC-STAFF-002",
    role: "Super Admin",
    active: true,
  });
  await db.doc(`accounts/${staffUser.uid}`).set({
    kind: "staff",
    email: staffUser.email,
    staffId: "ENC-STAFF-002",
    active: true,
  });
  await db
    .doc(`accounts/${studentUser.uid}`)
    .set({ kind: "student", studentId, email, indexNumber, active: true });
  await db
    .doc(`students/${studentId}`)
    .set({ id: studentId, accountUid: studentUser.uid, email, indexNumber });
  await db
    .doc(`loginIdentifiers/${mappingKey}`)
    .set({ uid: studentUser.uid, studentId, email, indexNumber });
});
after(async () => {
  await clear();
  await db.terminate();
  await deleteApp(app);
});
const reset = (replacement) =>
  resetStudentPassword({
    data: {
      studentId,
      ...(replacement === undefined ? {} : { password: replacement }),
    },
    auth: { uid: adminUser.uid },
  });
async function passwordWorks(accountEmail, candidate) {
  const response = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fixture`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: accountEmail,
        password: candidate,
        returnSecureToken: true,
      }),
    },
  );
  return response.ok;
}
async function denied() {
  await assert.rejects(reset(), { code: "failed-precondition" });
  assert.equal(await passwordWorks(email, password), true);
  assert.equal(await passwordWorks(staffUser.email, password), true);
  assert.equal((await db.collection("activities").get()).size, 0);
}

test("valid reset changes only the correctly linked student password and writes an audit", async () => {
  const result = await reset();
  assert.equal(result.email, email);
  assert.equal(result.indexNumber, indexNumber);
  assert.ok(result.password.length >= 12);
  assert.equal(await passwordWorks(email, password), false);
  assert.equal(await passwordWorks(email, result.password), true);
  assert.equal(await passwordWorks(staffUser.email, password), true);
  const events = await db.collection("activities").get();
  assert.equal(events.size, 1);
  assert.equal(events.docs[0].data().studentId, studentId);
  assert.equal(events.docs[0].data().action, "Student password reset");
});
test("a forged student profile cannot reset a staff account", async () => {
  await db
    .doc(`students/${studentId}`)
    .update({ accountUid: staffUser.uid, email: staffUser.email });
  await denied();
});
test("a student account belonging to a different record cannot be reset", async () => {
  await db
    .doc(`accounts/${studentUser.uid}`)
    .update({ studentId: "ENC-OTHER" });
  await denied();
});
test("an orphan account link cannot reset any Firebase user", async () => {
  await db.doc(`accounts/${studentUser.uid}`).delete();
  await denied();
});
test("an inactive student account cannot be reset", async () => {
  await db.doc(`accounts/${studentUser.uid}`).update({ active: false });
  await denied();
});
test("profile email and index must match the authoritative account", async (t) => {
  for (const [field, value] of [
    ["email", "wrong@example.org"],
    ["indexNumber", "OTHER-INDEX"],
  ]) {
    await t.test(field, async () => {
      await db.doc(`students/${studentId}`).update({ [field]: value });
      await denied();
      await db
        .doc(`students/${studentId}`)
        .update({ [field]: field === "email" ? email : indexNumber });
    });
  }
});
test("private index mapping must identify the same student UID", async () => {
  await db.doc(`loginIdentifiers/${mappingKey}`).update({ uid: staffUser.uid });
  await denied();
});
test("the Firebase Auth email must match the authoritative student account", async () => {
  await auth.updateUser(studentUser.uid, {
    email: "different-auth@example.org",
  });
  await assert.rejects(reset(), { code: "failed-precondition" });
  assert.equal(
    await passwordWorks("different-auth@example.org", password),
    true,
  );
  assert.equal(await passwordWorks(staffUser.email, password), true);
  assert.equal((await db.collection("activities").get()).size, 0);
});
test("an anonymous caller cannot request a student password reset", async () => {
  await assert.rejects(resetStudentPassword({ data: { studentId } }), {
    code: "unauthenticated",
  });
  assert.equal(await passwordWorks(email, password), true);
});

test("registration officers cannot reset passwords", async () => {
  await db
    .doc(`staff/${adminUser.uid}`)
    .update({ role: "Registration Officer" });
  await assert.rejects(reset(), { code: "permission-denied" });
  assert.equal(await passwordWorks(email, password), true);
  assert.equal((await db.collection("activities").get()).size, 0);
});

test("a disabled Firebase account stays disabled and cannot be reset", async () => {
  await auth.updateUser(studentUser.uid, { disabled: true });
  await assert.rejects(reset(), { code: "failed-precondition" });
  assert.equal((await auth.getUser(studentUser.uid)).disabled, true);
  assert.equal(await passwordWorks(staffUser.email, password), true);
  assert.equal((await db.collection("activities").get()).size, 0);
});

const staffLogin = (staffId = "ENC-STAFF-001", candidate = password) =>
  staffSignIn({
    data: { staffId, password: candidate },
    rawRequest: { ip: "127.0.0.1" },
  });
const invalidStaff = {
  code: "unauthenticated",
  message: "The staff ID or password is incorrect.",
};
const createStaff = (staffId, accountEmail) =>
  createStaffAccount({
    auth: { uid: adminUser.uid },
    data: {
      name: "Fixture Accountant",
      email: accountEmail,
      staffId,
      role: "Accountant",
      password,
    },
  });

test("the existing first-admin account can sign in by normalized staff ID without migration", async () => {
  const before = (await db.doc(`staff/${adminUser.uid}`).get()).data();
  assert.deepEqual(await staffLogin("  enc-staff-001  "), {
    email: adminUser.email,
    projectId: "demo-enc-academy",
  });
  assert.deepEqual(
    (await db.doc(`staff/${adminUser.uid}`).get()).data(),
    before,
  );
  assert.equal((await db.collection("staffIdentifiers").get()).size, 0);
  assert.equal((await db.collection("loginAttempts").get()).size, 0);
});
test("staff IDs stored in mixed case resolve to the same authoritative account", async () => {
  await db.doc(`staff/${adminUser.uid}`).update({ staffId: "enc-Staff-001" });
  await db
    .doc(`accounts/${adminUser.uid}`)
    .update({ staffId: "Enc-staff-001" });
  assert.equal((await staffLogin()).email, adminUser.email);
});
test("unknown staff IDs and wrong passwords have the same generic error and reveal no email", async () => {
  await assert.rejects(staffLogin("ENC-UNKNOWN"), invalidStaff);
  await assert.rejects(
    staffLogin("ENC-STAFF-001", "WrongFixturePassword"),
    invalidStaff,
  );
});
test("duplicate normalized staff IDs fail closed even when a duplicate is inactive", async () => {
  await db
    .doc(`staff/${staffUser.uid}`)
    .update({ staffId: "enc-staff-001", active: false });
  await assert.rejects(staffLogin(), invalidStaff);
  assert.equal(await passwordWorks(adminUser.email, password), true);
});
test("inactive staff profiles and accounts cannot sign in", async (t) => {
  for (const collectionName of ["staff", "accounts"]) {
    await t.test(collectionName, async () => {
      await db
        .doc(`${collectionName}/${adminUser.uid}`)
        .update({ active: false });
      await assert.rejects(staffLogin(), invalidStaff);
      await db
        .doc(`${collectionName}/${adminUser.uid}`)
        .update({ active: true });
    });
  }
});
test("a valid legacy staff password links a missing identity without changing the staff role", async () => {
  const accountRef = db.doc(`accounts/${adminUser.uid}`),
    staffRef = db.doc(`staff/${adminUser.uid}`),
    profile = (await staffRef.get()).data();
  await accountRef.delete();
  assert.equal((await staffLogin(" enc-staff-001 ")).email, adminUser.email);
  assert.deepEqual((await accountRef.get()).data(), {
    kind: "staff",
    name: profile.name,
    email: adminUser.email,
    staffId: "ENC-STAFF-001",
    active: true,
  });
  assert.deepEqual((await staffRef.get()).data(), profile);
  assert.equal((await db.collection("staffIdentifiers").get()).size, 0);
  assert.equal((await db.collection("loginAttempts").get()).size, 0);
});

test("a wrong password never creates a missing legacy staff identity", async () => {
  const accountRef = db.doc(`accounts/${adminUser.uid}`);
  await accountRef.delete();
  await assert.rejects(
    staffLogin("ENC-STAFF-001", "WrongFixturePassword"),
    invalidStaff,
  );
  assert.equal((await accountRef.get()).exists, false);
  assert.equal(await passwordWorks(adminUser.email, password), true);
});

test("legacy staff linking rejects inactive, unrecognised and mismatched profiles", async (t) => {
  const accountRef = db.doc(`accounts/${adminUser.uid}`),
    staffRef = db.doc(`staff/${adminUser.uid}`),
    profile = (await staffRef.get()).data();
  await accountRef.delete();
  for (const change of [
    { active: false },
    { role: "Student" },
    { email: studentUser.email },
    { name: "" },
  ]) {
    await t.test(Object.keys(change)[0], async () => {
      await staffRef.set({ ...profile, ...change });
      await assert.rejects(staffLogin(), invalidStaff);
      assert.equal((await accountRef.get()).exists, false);
    });
  }
});

test("linking a legacy accountant identity never grants administrator privileges", async () => {
  const accountRef = db.doc(`accounts/${adminUser.uid}`),
    staffRef = db.doc(`staff/${adminUser.uid}`);
  await accountRef.delete();
  await staffRef.update({ role: "Accountant" });
  assert.equal((await staffLogin()).email, adminUser.email);
  assert.equal((await staffRef.get()).data().role, "Accountant");
  assert.equal(Object.hasOwn((await accountRef.get()).data(), "role"), false);
  await assert.rejects(createStaff("ENC-OTHER", "other-fixture@example.org"), {
    code: "permission-denied",
  });
});

test("an existing wrong-kind authoritative account denies staff sign-in without overwriting it", async () => {
  const accountRef = db.doc(`accounts/${adminUser.uid}`),
    identity = (await accountRef.get()).data();
  await accountRef.set({ ...identity, kind: "student" });
  await assert.rejects(staffLogin(), invalidStaff);
  assert.deepEqual((await accountRef.get()).data(), {
    ...identity,
    kind: "student",
  });
});

test("legacy staff linking rechecks concurrent profile and identity changes after password verification", async (t) => {
  const realFetch = globalThis.fetch,
    accountRef = db.doc(`accounts/${adminUser.uid}`),
    staffRef = db.doc(`staff/${adminUser.uid}`),
    profile = (await staffRef.get()).data(),
    identity = (await accountRef.get()).data();
  for (const [name, change] of [
    ["deactivated profile", () => staffRef.update({ active: false })],
    ["changed staff email", () => staffRef.update({ email: staffUser.email })],
    ["changed staff role", () => staffRef.update({ role: "Accountant" })],
    [
      "duplicate staff ID",
      () =>
        db.doc(`staff/${staffUser.uid}`).update({ staffId: "enc-staff-001" }),
    ],
    [
      "incompatible identity",
      () => accountRef.set({ ...identity, kind: "student" }),
    ],
  ]) {
    await t.test(name, async (subtest) => {
      await staffRef.set(profile);
      await db
        .doc(`staff/${staffUser.uid}`)
        .update({ staffId: "ENC-STAFF-002" });
      await accountRef.delete();
      subtest.mock.method(globalThis, "fetch", async (...args) => {
        const response = await realFetch(...args);
        if (
          response.ok &&
          String(args[0]).includes("accounts:signInWithPassword")
        )
          await change();
        return response;
      });
      await assert.rejects(staffLogin(), invalidStaff);
      if (name === "incompatible identity")
        assert.deepEqual((await accountRef.get()).data(), {
          ...identity,
          kind: "student",
        });
      else assert.equal((await accountRef.get()).exists, false);
    });
  }
});
test("staff sign-in rejects mismatched account email, staff ID and Firebase UID", async (t) => {
  for (const [field, value] of [
    ["email", "wrong@example.org"],
    ["staffId", "ENC-OTHER"],
  ]) {
    await t.test(field, async () => {
      const accountRef = db.doc(`accounts/${adminUser.uid}`);
      await accountRef.update({ [field]: value });
      await assert.rejects(staffLogin(), invalidStaff);
      await accountRef.update({
        [field]: field === "email" ? adminUser.email : "ENC-STAFF-001",
      });
    });
  }
  await db.doc(`staff/${adminUser.uid}`).update({ email: studentUser.email });
  await assert.rejects(staffLogin(), invalidStaff);
});
test("disabled Firebase users cannot sign in by staff ID", async () => {
  await auth.updateUser(adminUser.uid, { disabled: true });
  await assert.rejects(staffLogin(), invalidStaff);
});
test("repeated failed staff login attempts are rate limited", async () => {
  for (let i = 0; i < 15; i++)
    await assert.rejects(staffLogin("ENC-UNKNOWN"), invalidStaff);
  await assert.rejects(staffLogin("ENC-UNKNOWN"), {
    code: "resource-exhausted",
  });
});
test("new staff accounts use normalized unique IDs and can sign in with them", async () => {
  const result = await createStaff("  enc-new-003  ", "new-staff@example.org");
  assert.equal(result.staffId, "ENC-NEW-003");
  const newUser = await auth.getUserByEmail(result.email);
  assert.equal(
    (await db.doc(`staff/${newUser.uid}`).get()).data().staffId,
    "ENC-NEW-003",
  );
  assert.equal(
    (await db.doc(`accounts/${newUser.uid}`).get()).data().staffId,
    "ENC-NEW-003",
  );
  assert.equal((await staffLogin("enc-new-003")).email, result.email);
});
test("staff creation cannot duplicate the existing bootstrap ID and removes the unused Auth user", async () => {
  await assert.rejects(
    createStaff(" enc-staff-001 ", "duplicate-staff@example.org"),
    { code: "already-exists" },
  );
  await assert.rejects(auth.getUserByEmail("duplicate-staff@example.org"), {
    code: "auth/user-not-found",
  });
  assert.equal((await db.collection("staff").get()).size, 2);
  assert.equal((await db.collection("staffIdentifiers").get()).size, 0);
});
test("concurrent staff provisioning grants only one account for a normalized ID", async () => {
  const results = await Promise.allSettled([
    createStaff("ENC-NEW-004", "new-a@example.org"),
    createStaff("enc-new-004", "new-b@example.org"),
  ]);
  assert.equal(
    results.filter((result) => result.status === "fulfilled").length,
    1,
  );
  assert.equal(
    results.find((result) => result.status === "rejected").reason.code,
    "already-exists",
  );
  assert.equal((await db.collection("staff").get()).size, 3);
  assert.equal((await db.collection("staffIdentifiers").get()).size, 1);
  assert.equal((await auth.listUsers()).users.length, 4);
});

const allocate = (
  sid,
  firstName = "Ama",
  lastName = "Owusu",
  uid = adminUser.uid,
) =>
  allocateStudentIdentity({
    auth: { uid },
    data: { studentId: sid, firstName, lastName },
  });
const createStudent = (sid, extra = {}) =>
  createStudentAccount({
    auth: { uid: adminUser.uid },
    data: { studentId: sid, ...extra },
  });
const currentYear = () => new Date().getUTCFullYear();
const emailClaimKey = (value) =>
  createHash("sha256")
    .update("EMAIL:" + value.toLowerCase())
    .digest("hex");
const indexClaimKey = (value) =>
  createHash("sha256")
    .update("STUDENT:" + value)
    .digest("hex");
async function savedReservation(sid, firstName = "Ama", lastName = "Owusu") {
  const identity = await allocate(sid, firstName, lastName);
  await db.doc(`students/${sid}`).set({
    id: sid,
    firstName: identity.firstName,
    lastName: identity.lastName,
    indexNumber: identity.indexNumber,
    email: identity.email,
    year: "2031",
  });
  return identity;
}

test("concurrent student reservations assign unique sequential indexes and duplicate-name emails", async () => {
  const identities = await Promise.all(
    ["opaque-a", "opaque-b", "opaque-c", "opaque-d"].map((sid) =>
      allocate(sid),
    ),
  );
  assert.deepEqual(
    identities.map((i) => i.indexNumber).sort(),
    [1, 2, 3, 4].map(
      (n) => `ENC/${currentYear()}/${String(n).padStart(3, "0")}`,
    ),
  );
  assert.deepEqual(
    identities.map((i) => i.email).sort(),
    [
      "ama.owusu@enccollege.site",
      "ama.owusu.2@enccollege.site",
      "ama.owusu.3@enccollege.site",
      "ama.owusu.4@enccollege.site",
    ].sort(),
  );
  assert.equal(
    (await db.collection("studentIdentityReservations").get()).size,
    4,
  );
  assert.equal((await db.collection("studentEmailClaims").get()).size, 4);
  assert.equal((await db.collection("students").get()).size, 1);
  assert.equal((await auth.listUsers()).users.length, 3);
});
test("same opaque ID and trimmed-name retries reuse a single reservation and counter", async () => {
  const first = await allocate("opaque-retry", "  Ama ", " Owusu  ");
  const repeated = await Promise.all([
    allocate("opaque-retry"),
    allocate("opaque-retry"),
  ]);
  repeated.forEach((identity) => assert.deepEqual(identity, first));
  const record = (
    await db.doc("studentIdentityReservations/opaque-retry").get()
  ).data();
  assert.equal(record.reservedBy, adminUser.uid);
  assert.ok(record.reservedAt.toDate() instanceof Date);
  assert.equal(
    (await db.doc(`studentIdentityCounters/${currentYear()}`).get()).data()
      .sequence,
    1,
  );
});
test("the reserving staff member can correct an unused name without consuming another index", async () => {
  const first = await allocate("opaque-rename"),
    changed = await allocate("opaque-rename", "Esi", "Mensah");
  assert.equal(changed.indexNumber, first.indexNumber);
  assert.equal(changed.email, "esi.mensah@enccollege.site");
  assert.equal(
    (await db.doc(`studentEmailClaims/${emailClaimKey(first.email)}`).get())
      .exists,
    false,
  );
  assert.equal((await db.collection("studentEmailClaims").get()).size, 1);
  await assert.rejects(
    allocate("opaque-rename", "Esi", "Mensah", staffUser.uid),
    { code: "permission-denied" },
  );
});
test("allocation rejects an existing student profile and preserves linked identities", async () => {
  const identity = await savedReservation("opaque-created");
  await assert.rejects(allocate("opaque-created"), { code: "already-exists" });
  await assert.rejects(allocate(studentId), { code: "already-exists" });
  assert.equal(
    (await db.doc(`students/${studentId}`).get()).data().email,
    email,
  );
  assert.deepEqual(
    (await db.doc("studentIdentityReservations/opaque-created").get()).data()
      .email,
    identity.email,
  );
});
test("server admission year counters skip existing login mappings and do not wrap at 1000", async () => {
  const year = currentYear();
  await db.doc(`studentIdentityCounters/${year}`).set({ sequence: 999 });
  await db.doc(`studentIdentityCounters/${year - 1}`).set({ sequence: 123 });
  await db
    .doc(`loginIdentifiers/${indexClaimKey(`ENC/${year}/1000`)}`)
    .set({ uid: studentUser.uid, indexNumber: `ENC/${year}/1000` });
  const identity = await allocate("opaque-year");
  assert.equal(identity.year, year);
  assert.equal(identity.indexNumber, `ENC/${year}/1001`);
  assert.equal(
    (await db.doc(`studentIdentityCounters/${year - 1}`).get()).data().sequence,
    123,
  );
});
test("email allocation skips existing Auth users and private claims", async () => {
  await auth.createUser({ email: "ama.owusu@enccollege.site", password });
  await db
    .doc(`studentEmailClaims/${emailClaimKey("ama.owusu.2@enccollege.site")}`)
    .set({ studentId: "legacy-claim", email: "ama.owusu.2@enccollege.site" });
  assert.equal(
    (await allocate("opaque-collision")).email,
    "ama.owusu.3@enccollege.site",
  );
});
test("allocation requires an active registrar role and accepts no caller-controlled year", async (t) => {
  for (const role of [
    "Super Admin",
    "Administrator",
    "Registration Officer",
    "Accountant",
    "Class Coordinator",
  ]) {
    await t.test(role, async () => {
      await db.doc(`staff/${adminUser.uid}`).update({ role });
      if (["Accountant", "Class Coordinator"].includes(role))
        await assert.rejects(allocate("opaque-role"), {
          code: "permission-denied",
        });
      else
        assert.equal(
          (
            await allocateStudentIdentity({
              auth: { uid: adminUser.uid },
              data: {
                studentId: "opaque-role",
                firstName: "Ama",
                lastName: "Owusu",
                year: 2031,
              },
            })
          ).year,
          currentYear(),
        );
    });
  }
  await db.doc(`staff/${adminUser.uid}`).update({ active: false });
  await assert.rejects(allocate("opaque-inactive"), {
    code: "permission-denied",
  });
  await assert.rejects(
    allocateStudentIdentity({
      data: {
        studentId: "opaque-anonymous",
        firstName: "Ama",
        lastName: "Owusu",
      },
    }),
    { code: "unauthenticated" },
  );
});
test("invalid student IDs and names cannot mutate counters", async () => {
  for (const [sid, first, last] of [
    ["ENC/2026/001", "Ama", "Owusu"],
    ["opaque-empty", " ", "Owusu"],
    ["opaque-long", "a".repeat(100), "Owusu"],
    ["opaque-last", "Ama", ""],
  ])
    await assert.rejects(allocate(sid, first, last), {
      code: "invalid-argument",
    });
  assert.equal((await db.collection("studentIdentityCounters").get()).size, 0);
});
test("reserved student accounts use trusted automatic identity and supplied passwords", async () => {
  const identity = await savedReservation("opaque-account"),
    replacement = "SpecifiedStudentPassword1!";
  const result = await createStudent("opaque-account", {
    password: replacement,
  });
  assert.equal(result.indexNumber, identity.indexNumber);
  assert.equal(result.email, identity.email);
  assert.equal(result.password, replacement);
  assert.ok(await passwordWorks(result.email, replacement));
  const profile = (await db.doc("students/opaque-account").get()).data();
  assert.equal(profile.year, "2031");
  assert.equal(
    profile.accountUid,
    (await auth.getUserByEmail(result.email)).uid,
  );
  assert.equal(profile.password, undefined);
  assert.deepEqual(
    await studentSignIn({
      data: { indexNumber: result.indexNumber, password: replacement },
      rawRequest: { ip: "127.0.0.1" },
    }),
    { email: result.email, projectId: "demo-enc-academy" },
  );
});
test("legacy unlinked students receive automatic aliases while preserving their contact email", async () => {
  await db.doc("students/opaque-legacy").set({
    id: "opaque-legacy",
    firstName: "Kofi",
    lastName: "Mensah",
    email: "kofi.personal@example.org",
    year: "2031",
  });
  const result = await createStudent("opaque-legacy");
  assert.equal(result.email, "kofi.mensah@enccollege.site");
  assert.equal(result.indexNumber, `ENC/${currentYear()}/001`);
  assert.ok(result.password.length >= 12 && result.password.length <= 128);
  const profile = (await db.doc("students/opaque-legacy").get()).data();
  assert.equal(profile.contactEmail, "kofi.personal@example.org");
  assert.equal(profile.year, "2031");
  assert.ok(await passwordWorks(result.email, result.password));
});
test("legacy alias allocation preserves an existing contact email and all linked accounts", async () => {
  await db.doc("students/opaque-contact").set({
    id: "opaque-contact",
    firstName: "Kofi",
    lastName: "Mensah",
    email: "old@example.org",
    contactEmail: "current@example.org",
  });
  await createStudent("opaque-contact");
  assert.equal(
    (await db.doc("students/opaque-contact").get()).data().contactEmail,
    "current@example.org",
  );
  await assert.rejects(createStudent(studentId), { code: "already-exists" });
  assert.equal(
    (await db.doc(`students/${studentId}`).get()).data().indexNumber,
    indexNumber,
  );
  assert.ok(await passwordWorks(email, password));
});
test("a reserved alias occupied in Auth before account creation gets a suffix with the same index", async () => {
  const identity = await savedReservation("opaque-race");
  const occupied = await auth.createUser({ email: identity.email, password });
  const result = await createStudent("opaque-race");
  assert.equal(result.indexNumber, identity.indexNumber);
  assert.equal(result.email, "ama.owusu.2@enccollege.site");
  assert.ok(await passwordWorks(identity.email, password));
  assert.equal((await auth.getUserByEmail(identity.email)).uid, occupied.uid);
  assert.equal(
    (await db.doc("students/opaque-race").get()).data().email,
    result.email,
  );
});
test("client email/index overrides and invalid passwords are rejected before account mutation", async () => {
  await savedReservation("opaque-reject");
  for (const patch of [
    { email: "attacker@example.org" },
    { indexNumber: "FORGED" },
    { password: "" },
    { password: "short" },
    { password: "a".repeat(129) },
    { password: null },
  ])
    await assert.rejects(createStudent("opaque-reject", patch), {
      code: "invalid-argument",
    });
  assert.equal((await auth.listUsers()).users.length, 3);
  assert.equal(
    (await db.doc("students/opaque-reject").get()).data().accountUid,
    undefined,
  );
});
test("a supplied replacement password resets the linked student without changing identity", async () => {
  const replacement = "SpecifiedResetPassword1!",
    result = await reset(replacement);
  assert.equal(result.password, replacement);
  assert.equal(result.indexNumber, indexNumber);
  assert.equal(result.email, email);
  assert.ok(await passwordWorks(email, replacement));
  assert.equal(await passwordWorks(email, password), false);
  assert.equal(
    (await db.doc(`accounts/${studentUser.uid}`).get()).data().password,
    undefined,
  );
});
test("invalid replacement passwords preserve Auth password and audit history", async () => {
  for (const candidate of ["", "short", "a".repeat(129), null, 12])
    await assert.rejects(reset(candidate), { code: "invalid-argument" });
  assert.ok(await passwordWorks(email, password));
  assert.equal((await db.collection("activities").get()).size, 0);
});

test("account creation keeps a reserved alias after ordinary student name edits", async () => {
  const identity = await savedReservation("opaque-name-edit");
  await db
    .doc("students/opaque-name-edit")
    .update({ firstName: "Ama Rose", lastName: "Mensah" });
  const result = await createStudent("opaque-name-edit");
  assert.equal(result.email, identity.email);
  assert.equal(result.indexNumber, identity.indexNumber);
  assert.equal(
    (await auth.getUserByEmail(result.email)).displayName,
    "Ama Rose Mensah",
  );
});
test("account creation rejects a corrupted reservation before creating any Auth user", async () => {
  await savedReservation("opaque-corrupted");
  await db
    .doc("students/opaque-corrupted")
    .update({ email: "forged@example.org" });
  await assert.rejects(createStudent("opaque-corrupted"), {
    code: "failed-precondition",
  });
  assert.equal((await auth.listUsers()).users.length, 3);
  assert.equal((await db.collection("activities").get()).size, 0);
});
test("an index mapping collision during account creation rolls back its unused Auth user", async () => {
  const identity = await savedReservation("opaque-map-collision");
  await db.doc(`loginIdentifiers/${indexClaimKey(identity.indexNumber)}`).set({
    uid: staffUser.uid,
    email: staffUser.email,
    studentId: "protected-other",
    indexNumber: identity.indexNumber,
  });
  await assert.rejects(createStudent("opaque-map-collision"), {
    code: "already-exists",
  });
  await assert.rejects(auth.getUserByEmail(identity.email), {
    code: "auth/user-not-found",
  });
  assert.equal(
    (await db.doc("students/opaque-map-collision").get()).data().accountUid,
    undefined,
  );
  assert.equal((await db.collection("activities").get()).size, 0);
  assert.ok(await passwordWorks(staffUser.email, password));
});

test("legacy account creation can retry a transient Auth failure with the same reserved identity", async () => {
  const sid = "opaque-transient";
  await db.doc(`students/${sid}`).set({
    id: sid,
    firstName: "Kofi",
    lastName: "Mensah",
    email: "kofi.personal@example.org",
  });
  const originalCreateUser = auth.createUser;
  try {
    auth.createUser = async () => {
      throw { code: "auth/internal-error" };
    };
    await assert.rejects(createStudent(sid), { code: "internal" });
  } finally {
    auth.createUser = originalCreateUser;
  }
  const pending = (await db.doc(`students/${sid}`).get()).data();
  assert.equal(pending.accountUid, undefined);
  assert.equal(pending.email, "kofi.mensah@enccollege.site");
  assert.equal(pending.contactEmail, "kofi.personal@example.org");
  const result = await createStudent(sid);
  assert.equal(result.email, pending.email);
  assert.equal(result.indexNumber, pending.indexNumber);
  assert.equal(
    (await db.doc(`studentIdentityCounters/${currentYear()}`).get()).data()
      .sequence,
    1,
  );
  assert.ok(await passwordWorks(result.email, result.password));
});
test("account creation can retry an Auth failure after a reserved email collision", async () => {
  const sid = "opaque-collision-retry",
    identity = await savedReservation(sid);
  await auth.createUser({ email: identity.email, password });
  const originalCreateUser = auth.createUser;
  try {
    auth.createUser = async (data) => {
      if (data.email !== identity.email) throw { code: "auth/internal-error" };
      return originalCreateUser.call(auth, data);
    };
    await assert.rejects(createStudent(sid), { code: "internal" });
  } finally {
    auth.createUser = originalCreateUser;
  }
  const pending = (await db.doc(`students/${sid}`).get()).data();
  assert.equal(pending.email, "ama.owusu.2@enccollege.site");
  assert.equal(pending.accountUid, undefined);
  const result = await createStudent(sid);
  assert.equal(result.email, pending.email);
  assert.equal(result.indexNumber, identity.indexNumber);
  assert.ok(await passwordWorks(result.email, result.password));
  assert.ok(await passwordWorks(identity.email, password));
});
