import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { createAccountHandlers } from "../functions/account-handlers.mjs";

const uid = "legacy-staff-fixture",
  staffId = "ENC-STAFF-001",
  email = "legacy-admin-fixture@example.org",
  password = "FixturePasswordOnly1!";
const denied = {
  code: "unauthenticated",
  message: "The staff ID or password is incorrect.",
};

function fixture(t, options = {}) {
  const profile = {
      name: "Legacy Fixture Admin",
      email,
      staffId,
      role: "Super Admin",
      active: true,
      ...options.profile,
    },
    user = { uid, email, disabled: false, ...options.user },
    docs = new Map([[`staff/${uid}`, structuredClone(profile)]]),
    created = [],
    collectionReads = {};
  if (options.identity)
    docs.set(`accounts/${uid}`, structuredClone(options.identity));
  if (options.index)
    docs.set(
      `staffIdentifiers/${createHash("sha256")
        .update("STAFF:" + staffId)
        .digest("hex")}`,
      { uid, email, staffId },
    );
  const snapshot = (path) => ({
    id: path.split("/").at(-1),
    exists: docs.has(path),
    data: () => structuredClone(docs.get(path)),
  });
  const collectionSnapshot = (name) => ({
    docs: [...docs.keys()]
      .filter((path) => path.startsWith(`${name}/`))
      .map(snapshot),
  });
  const db = {
    doc: (path) => ({
      path,
      get: async () => snapshot(path),
      delete: async () => docs.delete(path),
    }),
    collection: (name) => ({
      name,
      get: async () => {
        collectionReads[name] = (collectionReads[name] || 0) + 1;
        return collectionSnapshot(name);
      },
    }),
    runTransaction: async (operation) => {
      const writes = [];
      const result = await operation({
        get: async (ref) =>
          ref.path ? snapshot(ref.path) : collectionSnapshot(ref.name),
        set: (ref, value) =>
          writes.push(() => docs.set(ref.path, structuredClone(value))),
        create: (ref, value) => {
          assert.equal(docs.has(ref.path), false);
          writes.push(() => {
            docs.set(ref.path, structuredClone(value));
            created.push(ref.path);
          });
        },
      });
      writes.forEach((write) => write());
      return result;
    },
  };
  const auth = { getUser: async () => structuredClone(user) };
  const handlers = createAccountHandlers({
    auth,
    db,
    projectId: "demo-enc-academy",
    webApiKey: "public-fixture-key",
  });
  t.mock.method(globalThis, "fetch", async (_url, request) => {
    const data = JSON.parse(request.body);
    const ok = data.email === email && data.password === password;
    if (ok) await options.afterPassword?.(docs);
    return Response.json(
      ok
        ? { localId: uid, email, ...options.passwordResult }
        : { error: { message: "INVALID_LOGIN_CREDENTIALS" } },
      { status: ok ? 200 : 400 },
    );
  });
  return {
    docs,
    created,
    collectionReads,
    profile,
    createStaffAccount: handlers.createStaffAccount,
    login: (candidate = password, identifier = staffId) =>
      handlers.staffSignIn({
        data: { staffId: identifier, password: candidate },
        rawRequest: { ip: "127.0.0.1" },
      }),
  };
}

test("verified legacy staff credentials restore and index their private identity", async (t) => {
  const state = fixture(t);
  assert.deepEqual(await state.login(password, " enc-staff-001 "), {
    email,
    projectId: "demo-enc-academy",
  });

  assert.deepEqual(state.docs.get(`accounts/${uid}`), {
    kind: "staff",
    name: state.profile.name,
    email,
    staffId,
    active: true,
  });
  assert.deepEqual(state.docs.get(`staff/${uid}`), state.profile);
  assert.equal(state.created.includes(`accounts/${uid}`), true);
  assert.equal(
    state.created.filter((path) => path.startsWith("staffIdentifiers/")).length,
    1,
  );
  await state.login();
  assert.equal(
    state.created.filter((path) => path.startsWith("staffIdentifiers/")).length,
    1,
  );
});

test("indexed staff sign-in avoids scanning the staff collection", async (t) => {
  const state = fixture(t, {
    index: true,
    identity: {
      kind: "staff",
      name: "Legacy Fixture Admin",
      email,
      staffId,
      active: true,
    },
  });
  assert.deepEqual(await state.login(), {
    email,
    projectId: "demo-enc-academy",
  });
  assert.equal(state.collectionReads.staff || 0, 0);
});

test("class coordinator roster returns only student names and class statuses", async () => {
  const profiles = {
      coordinator: { role: "Class Coordinator", active: true },
      accountant: { role: "Accountant", active: true },
    },
    studentDocuments = [
      {
        id: "student-1",
        firstName: "Ama",
        middleName: "",
        lastName: "Owusu",
        programme: "wassce",
        year: "2026",
        registrationStatus: "Registered",
        attending: true,
        paidCents: 50000,
        totalFees: 1000,
      },
    ],
    db = {
      doc: (path) => ({
        get: async () => {
          const value = profiles[path.slice("staff/".length)];
          return {
            exists: Boolean(value),
            data: () => value,
          };
        },
      }),
      collection: () => ({
        get: async () => ({
          docs: studentDocuments.map((student) => ({
            id: student.id,
            data: () => student,
          })),
        }),
      }),
    };
  const handlers = createAccountHandlers({ auth: {}, db });
  assert.deepEqual(
    await handlers.classCoordinatorRoster({ auth: { uid: "coordinator" } }),
    {
      students: [
        {
          id: "student-1",
          firstName: "Ama",
          middleName: "",
          lastName: "Owusu",
          programme: "wassce",
          year: "2026",
          registrationStatus: "Registered",
          attending: true,
        },
      ],
    },
  );
  await assert.rejects(
    handlers.classCoordinatorRoster({ auth: { uid: "accountant" } }),
    { code: "permission-denied" },
  );
});

test("wrong legacy passwords and unknown IDs cannot create a private identity", async (t) => {
  const state = fixture(t);
  await assert.rejects(state.login("WrongFixturePassword"), denied);
  await assert.rejects(state.login(password, "ENC-UNKNOWN"), denied);
  assert.equal(state.docs.has(`accounts/${uid}`), false);
  assert.deepEqual(state.created, []);
});

test("legacy linking requires an active named staff profile with a recognised role and matching Auth account", async (t) => {
  for (const [name, options] of [
    ["inactive", { profile: { active: false } }],
    ["unknown role", { profile: { role: "Student" } }],
    ["missing name", { profile: { name: "" } }],
    ["profile email", { profile: { email: "other@example.org" } }],
    ["disabled Auth", { user: { disabled: true } }],
    ["Auth email", { user: { email: "other@example.org" } }],
    ["Auth UID", { user: { uid: "other-fixture" } }],
    ["password UID", { passwordResult: { localId: "other-fixture" } }],
  ]) {
    await t.test(name, async (subtest) => {
      const state = fixture(subtest, options);
      await assert.rejects(state.login(), denied);
      assert.equal(state.docs.has(`accounts/${uid}`), false);
      assert.deepEqual(state.created, []);
    });
  }
});

test("existing incompatible private identities are rejected and preserved", async (t) => {
  for (const change of [
    { kind: "student" },
    { active: false },
    { email: "other@example.org" },
    { staffId: "ENC-OTHER" },
  ]) {
    await t.test(Object.keys(change)[0], async (subtest) => {
      const identity = {
        kind: "staff",
        email,
        staffId,
        active: true,
        ...change,
      };
      const state = fixture(subtest, { identity });
      await assert.rejects(state.login(), denied);
      assert.deepEqual(state.docs.get(`accounts/${uid}`), identity);
      assert.deepEqual(state.created, []);
    });
  }
});

test("password verification cannot link staff access changed concurrently", async (t) => {
  for (const [name, mutation] of [
    [
      "deactivated",
      (docs) => {
        docs.get(`staff/${uid}`).active = false;
      },
    ],
    [
      "changed role",
      (docs) => {
        docs.get(`staff/${uid}`).role = "Accountant";
      },
    ],
    [
      "changed email",
      (docs) => {
        docs.get(`staff/${uid}`).email = "other@example.org";
      },
    ],
    [
      "deleted profile",
      (docs) => {
        docs.delete(`staff/${uid}`);
      },
    ],
    [
      "duplicate ID",
      (docs) => {
        docs.set("staff/duplicate", {
          staffId: "enc-staff-001",
          active: false,
        });
      },
    ],
    [
      "incompatible identity",
      (docs) => {
        docs.set(`accounts/${uid}`, { kind: "student", active: true });
      },
    ],
  ]) {
    await t.test(name, async (subtest) => {
      const state = fixture(subtest, { afterPassword: mutation });
      await assert.rejects(state.login(), denied);
      assert.deepEqual(state.created, []);
      if (name === "incompatible identity")
        assert.deepEqual(state.docs.get(`accounts/${uid}`), {
          kind: "student",
          active: true,
        });
      else assert.equal(state.docs.has(`accounts/${uid}`), false);
    });
  }
});

test("linking a legacy accountant retains their existing role and rejects privileged operations", async (t) => {
  const state = fixture(t, { profile: { role: "Accountant" } });
  await state.login();
  assert.equal(state.docs.get(`staff/${uid}`).role, "Accountant");
  assert.equal(Object.hasOwn(state.docs.get(`accounts/${uid}`), "role"), false);
  await assert.rejects(state.createStaffAccount({ auth: { uid }, data: {} }), {
    code: "permission-denied",
  });
});
