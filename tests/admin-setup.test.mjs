import assert from "node:assert/strict";
import { test } from "node:test";
import { Readable } from "node:stream";
import { createRequire } from "node:module";
import { defaultSettings, defaultProgrammes } from "../src/defaults.ts";
import { createFirstAdminService } from "../server/first-admin.mjs";
import { createDevAdminMiddleware } from "../server/dev-admin.mjs";
import {
  AccountServiceError,
  createAccountHandlers,
} from "../functions/account-handlers.mjs";

const requireFunctions = createRequire(
  new URL("../functions/index.js", import.meta.url),
);

const validAdmin = {
  name: "Abena Mensah",
  email: "abena@example.org",
  password: "FixturesOnly7!q",
  staffId: "ENC-STAFF-001",
};

function fakeFirebase(seed = {}) {
  const documents = new Map(
    Object.entries(seed).map(([path, data]) => [path, structuredClone(data)]),
  );
  const users = new Map();
  const createdUsers = [];
  const deletedUsers = [];
  const writes = [];
  let transactionTail = Promise.resolve();
  let failNextCommit = false;
  let beforeNextTransaction;

  const snapshot = (path) => ({
    id: path.split("/").at(-1),
    exists: documents.has(path),
    data: () => structuredClone(documents.get(path)),
  });
  const ref = (path) => ({
    path,
    id: path.split("/").at(-1),
    get: async () => snapshot(path),
  });
  const collection = (name, count = Infinity, filters = []) => ({
    name,
    limit: (limit) => collection(name, limit, filters),
    where: (field, operator, value) =>
      collection(name, count, [...filters, [field, operator, value]]),
    doc: (id) => ref(`${name}/${id}`),
    get: async () => {
      const docs = [...documents.entries()]
        .filter(([path, data]) => {
          if (!path.startsWith(`${name}/`) || path.split("/").length !== 2)
            return false;
          return filters.every(([field, operator, value]) => {
            assert.equal(operator, "==", "Unsupported fixture query operator");
            return data[field] === value;
          });
        })
        .slice(0, count)
        .map(([path]) => snapshot(path));
      return { empty: docs.length === 0, size: docs.length, docs };
    },
  });

  const db = {
    doc: ref,
    collection,
    async runTransaction(callback) {
      const pending = transactionTail.then(async () => {
        if (beforeNextTransaction) {
          const mutate = beforeNextTransaction;
          beforeNextTransaction = undefined;
          mutate(documents);
        }
        const changes = [];
        const tx = {
          get: (target) => target.get(),
          getAll: (...targets) =>
            Promise.all(targets.map((target) => target.get())),
          set: (target, data, options) => {
            changes.push({ path: target.path, data, options });
            return tx;
          },
          create: (target, data) => {
            if (documents.has(target.path)) throw new Error("Already exists");
            changes.push({ path: target.path, data });
            return tx;
          },
        };
        const result = await callback(tx);
        if (failNextCommit) {
          failNextCommit = false;
          throw new Error("Fixture transaction failure");
        }
        for (const { path, data, options } of changes) {
          documents.set(
            path,
            structuredClone(
              options?.merge ? { ...documents.get(path), ...data } : data,
            ),
          );
          writes.push(path);
        }
        return result;
      });
      transactionTail = pending.catch(() => {});
      return pending;
    },
  };
  const auth = {
    async createUser(input) {
      if ([...users.values()].some((user) => user.email === input.email)) {
        const error = new Error("Email already exists");
        error.code = "auth/email-already-exists";
        throw error;
      }
      const user = { ...input, uid: `fixture-uid-${createdUsers.length + 1}` };
      createdUsers.push(user);
      users.set(user.uid, user);
      return { ...user };
    },
    async deleteUser(uid) {
      deletedUsers.push(uid);
      users.delete(uid);
    },
    async getUserByEmail(email) {
      const user = [...users.values()].find(
        (candidate) => candidate.email === email,
      );
      if (user) return { ...user };
      const error = new Error("Email was not found");
      error.code = "auth/user-not-found";
      throw error;
    },
    async setCustomUserClaims(uid, claims) {
      const user = users.get(uid);
      assert.ok(user, "Claims require an existing fixture user");
      user.customClaims = claims;
    },
  };
  return {
    auth,
    db,
    documents,
    users,
    createdUsers,
    deletedUsers,
    writes,
    failCommit() {
      failNextCommit = true;
    },
    mutateBeforeTransaction(callback) {
      beforeNextTransaction = callback;
    },
  };
}

function setupFixture(seed) {
  const firebase = fakeFirebase(seed);
  const service = createFirstAdminService({
    auth: firebase.auth,
    db: firebase.db,
    defaultSettings: structuredClone(defaultSettings),
    defaultProgrammes: structuredClone(defaultProgrammes),
  });
  return { ...firebase, service };
}

test("fresh setup is available without creating any account or school data", async () => {
  const fixture = setupFixture();
  assert.deepEqual(await fixture.service.status(), {
    available: true,
    completed: false,
  });
  assert.equal(fixture.createdUsers.length, 0);
  assert.equal(fixture.documents.size, 0);
});

test("any existing staff record, staff account or permanent lock closes setup", async (t) => {
  for (const [label, seed] of [
    [
      "active staff",
      { "staff/existing": { role: "Accountant", active: true } },
    ],
    [
      "inactive staff",
      { "staff/existing": { role: "Super Admin", active: false } },
    ],
    [
      "staff account without profile",
      { "accounts/existing": { kind: "staff" } },
    ],
    [
      "permanent bootstrap lock",
      { "internalBootstrap/firstAdmin": { completed: true } },
    ],
  ]) {
    await t.test(label, async () => {
      const fixture = setupFixture(seed);
      assert.deepEqual(await fixture.service.status(), {
        available: false,
        completed: true,
      });
      await assert.rejects(fixture.service.create(validAdmin), {
        code: "failed-precondition",
      });
      assert.equal(fixture.createdUsers.length, 0);
      assert.deepEqual(Object.fromEntries(fixture.documents), seed);
    });
  }
});

test("existing student accounts do not prevent the first staff administrator", async () => {
  const fixture = setupFixture({
    "accounts/student": { kind: "student", active: true },
  });
  assert.equal((await fixture.service.status()).available, true);
  await fixture.service.create(validAdmin);
  assert.deepEqual(fixture.documents.get("accounts/student"), {
    kind: "student",
    active: true,
  });
});

test("bootstrap links the real normalized email and UID to one Super Admin", async () => {
  const fixture = setupFixture();
  const result = await fixture.service.create({
    ...validAdmin,
    name: "  Abena Mensah  ",
    email: "  Abena@Example.ORG  ",
    staffId: "  enc-staff-001  ",
    role: "Accountant",
  });
  assert.deepEqual(result, { created: true, email: validAdmin.email });
  assert.equal(fixture.createdUsers.length, 1);
  const user = fixture.createdUsers[0];
  assert.equal(user.email, validAdmin.email);
  assert.equal(user.displayName, validAdmin.name);
  assert.equal(user.disabled, false);
  assert.deepEqual(fixture.documents.get(`accounts/${user.uid}`), {
    kind: "staff",
    name: validAdmin.name,
    email: validAdmin.email,
    staffId: validAdmin.staffId,
    active: true,
  });
  assert.deepEqual(fixture.documents.get(`staff/${user.uid}`), {
    name: validAdmin.name,
    email: validAdmin.email,
    staffId: validAdmin.staffId,
    role: "Super Admin",
    active: true,
  });
  assert.equal(
    fixture.documents.get("internalBootstrap/firstAdmin").uid,
    user.uid,
  );
  const activities = [...fixture.documents.entries()].filter(([path]) =>
    path.startsWith("activities/"),
  );
  assert.equal(activities.length, 1);
  assert.equal(activities[0][1].userId, user.uid);
  assert.equal(activities[0][1].action, "Initial administrator created");
  assert.ok(!JSON.stringify(result).includes(validAdmin.password));
});

test("new programmes start with zero fees without mutating the supplied defaults", async () => {
  const originalDefaults = structuredClone(defaultProgrammes);
  const fixture = setupFixture();
  await fixture.service.create(validAdmin);
  assert.deepEqual(fixture.documents.get("settings/school"), defaultSettings);
  for (const programme of defaultProgrammes) {
    assert.deepEqual(fixture.documents.get(`programmes/${programme.id}`), {
      ...programme,
      registrationFee: 0,
      classFee: 0,
    });
  }
  assert.deepEqual(defaultProgrammes, originalDefaults);
});

test("existing school details and programme fees survive bootstrap unchanged", async () => {
  const seed = {
    "settings/school": {
      name: "ENC Academy",
      phone: "+233 20 000 0000",
      faqs: [],
    },
    "programmes/wassce": {
      id: "wassce",
      name: "Configured WASSCE",
      registrationFee: 812.35,
      classFee: 1275,
      active: false,
    },
  };
  const fixture = setupFixture(seed);
  await fixture.service.create(validAdmin);
  for (const [path, data] of Object.entries(seed)) {
    assert.deepEqual(fixture.documents.get(path), data);
    assert.ok(!fixture.writes.includes(path));
  }
  assert.equal(fixture.documents.get("programmes/novdec").registrationFee, 0);
});

test("the permanent lock prevents a second administrator even after staff documents are removed", async () => {
  const fixture = setupFixture();
  await fixture.service.create(validAdmin);
  const firstUid = fixture.createdUsers[0].uid;
  fixture.documents.delete(`staff/${firstUid}`);
  fixture.documents.delete(`accounts/${firstUid}`);
  await assert.rejects(
    fixture.service.create({ ...validAdmin, email: "second@example.org" }),
    { code: "failed-precondition" },
  );
  assert.equal(fixture.createdUsers.length, 1);
  assert.equal(fixture.deletedUsers.length, 0);
});

test("concurrent bootstrap attempts grant only one administrator and remove the losing Auth user", async () => {
  const fixture = setupFixture();
  const otherService = createFirstAdminService({
    auth: fixture.auth,
    db: fixture.db,
    defaultSettings,
    defaultProgrammes,
  });
  const results = await Promise.allSettled([
    fixture.service.create(validAdmin),
    otherService.create({ ...validAdmin, email: "second@example.org" }),
  ]);
  assert.equal(
    results.filter((result) => result.status === "fulfilled").length,
    1,
  );
  const rejected = results.find((result) => result.status === "rejected");
  assert.equal(rejected.reason.code, "failed-precondition");
  assert.equal(fixture.createdUsers.length, 2);
  assert.equal(fixture.deletedUsers.length, 1);
  assert.equal(fixture.users.size, 1);
  const staff = [...fixture.documents.entries()].filter(([path]) =>
    path.startsWith("staff/"),
  );
  assert.equal(staff.length, 1);
  const winningUid = fixture.documents.get("internalBootstrap/firstAdmin").uid;
  assert.ok(fixture.users.has(winningUid));
  assert.equal(
    fixture.documents.get(`staff/${winningUid}`).role,
    "Super Admin",
  );
  assert.ok(!fixture.users.has(fixture.deletedUsers[0]));
  assert.ok(!fixture.documents.has(`accounts/${fixture.deletedUsers[0]}`));
});

test("a staff record appearing after the initial check denies the transaction and cleans up Auth", async () => {
  const fixture = setupFixture();
  fixture.mutateBeforeTransaction((documents) => {
    documents.set("accounts/racing-staff", { kind: "staff", active: false });
  });
  await assert.rejects(fixture.service.create(validAdmin), {
    code: "failed-precondition",
  });
  assert.equal(fixture.createdUsers.length, 1);
  assert.deepEqual(fixture.deletedUsers, [fixture.createdUsers[0].uid]);
  assert.equal(fixture.users.size, 0);
  assert.equal(fixture.writes.length, 0);
  assert.ok(!fixture.documents.has("internalBootstrap/firstAdmin"));
});

test("a failed Firestore commit leaves no partial administrator and permits a clean retry", async () => {
  const seed = { "programmes/wassce": { registrationFee: 321, classFee: 654 } };
  const fixture = setupFixture(seed);
  fixture.failCommit();
  await assert.rejects(fixture.service.create(validAdmin), {
    code: "unavailable",
  });
  assert.equal(fixture.users.size, 0);
  assert.deepEqual(fixture.deletedUsers, [fixture.createdUsers[0].uid]);
  assert.deepEqual(Object.fromEntries(fixture.documents), seed);
  assert.equal(fixture.writes.length, 0);
  assert.equal((await fixture.service.status()).available, true);
  assert.deepEqual(await fixture.service.create(validAdmin), {
    created: true,
    email: validAdmin.email,
  });
  assert.equal(fixture.users.size, 1);
});

test("failed Auth rollback returns an explicit recovery error without claiming setup succeeded", async () => {
  const fixture = setupFixture();
  fixture.failCommit();
  fixture.auth.deleteUser = async () => {
    throw new Error("Fixture cleanup failure");
  };
  await assert.rejects(fixture.service.create(validAdmin), {
    code: "internal",
  });
  assert.equal(fixture.writes.length, 0);
  assert.ok(!fixture.documents.has("internalBootstrap/firstAdmin"));
});

test("an existing Firebase email cannot be taken over or deleted by bootstrap", async () => {
  const fixture = setupFixture();
  const existingUser = await fixture.auth.createUser({
    email: validAdmin.email,
    password: "ExistingFixtureOnly9!",
  });
  await assert.rejects(fixture.service.create(validAdmin), {
    code: "already-exists",
  });
  assert.ok(fixture.users.has(existingUser.uid));
  assert.equal(fixture.deletedUsers.length, 0);
  assert.equal(fixture.documents.size, 0);
});

test("invalid administrator input is rejected before Auth or Firestore mutations", async (t) => {
  for (const [label, patch] of [
    ["missing name", { name: " " }],
    ["oversized name", { name: "a".repeat(151) }],
    ["malformed email", { email: "not-an-email" }],
    ["multiple email separators", { email: "a@@example.org" }],
    ["email containing whitespace", { email: "a b@example.org" }],
    ["invalid staff ID", { staffId: "staff id" }],
    ["short password", { password: "short" }],
    ["oversized password", { password: "a".repeat(129) }],
    ["non-string password", { password: true }],
  ]) {
    await t.test(label, async () => {
      const fixture = setupFixture();
      await assert.rejects(
        fixture.service.create({ ...validAdmin, ...patch }),
        {
          code: "invalid-argument",
        },
      );
      assert.equal(fixture.createdUsers.length, 0);
      assert.equal(fixture.documents.size, 0);
    });
  }
});

test("Firebase password policy denial and SDK failures do not leave school data or leak SDK context", async (t) => {
  for (const [label, code, expected] of [
    ["invalid password", "auth/invalid-password", "invalid-argument"],
    [
      "configured password policy",
      "auth/password-does-not-meet-requirements",
      "invalid-argument",
    ],
    ["SDK failure", "auth/internal-error", "unavailable"],
  ]) {
    await t.test(label, async () => {
      const fixture = setupFixture();
      fixture.auth.createUser = async () => {
        const error = new Error("Fixture sensitive SDK request context");
        error.code = code;
        throw error;
      };
      await assert.rejects(fixture.service.create(validAdmin), (error) => {
        assert.equal(error.code, expected);
        assert.ok(!error.message.includes("sensitive SDK"));
        return true;
      });
      assert.equal(fixture.documents.size, 0);
      assert.equal(fixture.deletedUsers.length, 0);
    });
  }
});

const setupNonce = "fixture-only-setup-nonce-123456789";

function middlewareFixture(seed) {
  const fixture = setupFixture(seed);
  const calls = { services: 0, tokens: [], callables: [] };
  const callables = Object.fromEntries(
    [
      "studentSignIn",
      "staffSignIn",
      "createStaffAccount",
      "createStudentAccount",
      "allocateStudentIdentity",
      "updateStaffAccess",
      "resetStudentPassword",
    ].map((name) => [
      name,
      async (request) => {
        calls.callables.push({ name, request });
        return { fixtureOperation: name };
      },
    ]),
  );
  fixture.auth.verifyIdToken = async (token, checkRevoked) => {
    calls.tokens.push({ token, checkRevoked });
    if (token !== "fixture-verified-token")
      throw new Error("Invalid fixture token");
    return { uid: "verified-staff-uid", role: "untrusted-token-role" };
  };
  const middleware = createDevAdminMiddleware({
    nonce: setupNonce,
    getServices: async () => {
      calls.services++;
      return {
        firstAdmin: fixture.service,
        auth: fixture.auth,
        callables,
        AccountServiceError,
      };
    },
  });
  return { ...fixture, calls, callables, middleware };
}

async function invokeMiddleware(middleware, options = {}) {
  const rawBody = options.rawBody ?? JSON.stringify(options.body ?? validAdmin);
  const req = Readable.from([Buffer.from(rawBody)]);
  req.url = options.path ?? "/api/setup/status";
  req.method = options.method ?? "GET";
  req.socket = {
    remoteAddress: options.remoteAddress ?? "127.0.0.1",
    localPort: options.localPort ?? 5173,
  };
  req.headers = {
    host: "127.0.0.1:5173",
    origin: "http://127.0.0.1:5173",
    "content-type": "application/json",
    ...options.headers,
  };
  const result = { next: false };
  const res = {
    writeHead(status, headers) {
      result.status = status;
      result.headers = headers;
    },
    end(body) {
      result.body = JSON.parse(body);
    },
  };
  await middleware(req, res, () => {
    result.next = true;
  });
  return result;
}

test("local status and a valid CSRF token bootstrap once, then stop exposing the token", async () => {
  const fixture = middlewareFixture();
  const status = await invokeMiddleware(fixture.middleware);
  assert.equal(status.status, 200);
  assert.deepEqual(status.body, {
    available: true,
    completed: false,
    csrfToken: setupNonce,
  });
  assert.equal(status.headers["Cache-Control"], "no-store");
  const created = await invokeMiddleware(fixture.middleware, {
    path: "/api/setup/admin",
    method: "POST",
    headers: { "x-enc-setup-token": setupNonce },
  });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, { created: true, email: validAdmin.email });
  const closed = await invokeMiddleware(fixture.middleware);
  assert.deepEqual(closed.body, { available: false, completed: true });
  const repeated = await invokeMiddleware(fixture.middleware, {
    path: "/api/setup/admin",
    method: "POST",
    headers: { "x-enc-setup-token": setupNonce },
    body: { ...validAdmin, email: "second@example.org" },
  });
  assert.equal(repeated.status, 409);
  assert.equal(repeated.body.error.code, "failed-precondition");
  assert.equal(fixture.createdUsers.length, 1);
});

test("setup rejects remote clients, rebinding hosts, mismatched ports and cross-origin requests before loading Firebase", async (t) => {
  for (const [label, options] of [
    ["remote client", { remoteAddress: "192.0.2.123" }],
    [
      "DNS rebinding host",
      {
        headers: {
          host: "attacker.example:5173",
          origin: "http://attacker.example:5173",
        },
      },
    ],
    [
      "mismatched local port",
      { headers: { host: "127.0.0.1:5174", origin: "http://127.0.0.1:5174" } },
    ],
    [
      "cross-origin request",
      { headers: { origin: "https://attacker.example" } },
    ],
    ["cross-site fetch", { headers: { "sec-fetch-site": "cross-site" } }],
    [
      "same-site different origin",
      { headers: { "sec-fetch-site": "same-site" } },
    ],
    [
      "POST without Origin",
      {
        method: "POST",
        path: "/api/setup/admin",
        headers: { origin: undefined, "x-enc-setup-token": setupNonce },
      },
    ],
  ]) {
    await t.test(label, async () => {
      const fixture = middlewareFixture();
      const response = await invokeMiddleware(fixture.middleware, options);
      assert.equal(response.status, 403);
      assert.equal(response.body.error.code, "permission-denied");
      assert.equal(fixture.calls.services, 0);
      assert.equal(fixture.createdUsers.length, 0);
    });
  }
});

test("valid localhost and IPv6 loopback requests can read setup status", async (t) => {
  for (const [label, options] of [
    [
      "localhost",
      { headers: { host: "localhost:5173", origin: "http://localhost:5173" } },
    ],
    [
      "IPv6 loopback",
      {
        remoteAddress: "::1",
        headers: { host: "[::1]:5173", origin: "http://[::1]:5173" },
      },
    ],
    ["IPv4 mapped loopback", { remoteAddress: "::ffff:127.0.0.1" }],
  ]) {
    await t.test(label, async () => {
      const fixture = middlewareFixture();
      const response = await invokeMiddleware(fixture.middleware, options);
      assert.equal(response.status, 200);
      assert.equal(response.body.available, true);
    });
  }
});

test("missing, short and same-length incorrect CSRF tokens cannot create an administrator", async (t) => {
  for (const [label, token] of [
    ["missing token", undefined],
    ["short token", "wrong"],
    ["same-length wrong token", "x".repeat(setupNonce.length)],
  ]) {
    await t.test(label, async () => {
      const fixture = middlewareFixture();
      const response = await invokeMiddleware(fixture.middleware, {
        path: "/api/setup/admin",
        method: "POST",
        headers: { "x-enc-setup-token": token },
      });
      assert.equal(response.status, 403);
      assert.equal(fixture.calls.services, 0);
      assert.equal(fixture.documents.size, 0);
      assert.equal(fixture.createdUsers.length, 0);
    });
  }
});

test("setup rejects non-JSON, malformed and oversized bodies before loading Firebase", async (t) => {
  for (const [label, options] of [
    [
      "form submission",
      { headers: { "content-type": "application/x-www-form-urlencoded" } },
    ],
    ["invalid JSON", { rawBody: "{" }],
    ["array body", { body: [] }],
    ["null body", { rawBody: "null" }],
    ["oversized body", { rawBody: " ".repeat(16385) }],
  ]) {
    await t.test(label, async () => {
      const fixture = middlewareFixture();
      const response = await invokeMiddleware(fixture.middleware, {
        path: "/api/setup/admin",
        method: "POST",
        ...options,
        headers: { "x-enc-setup-token": setupNonce, ...options.headers },
      });
      assert.equal(response.status, 400);
      assert.equal(fixture.calls.services, 0);
      assert.equal(fixture.createdUsers.length, 0);
    });
  }
});

test("staff and student account creation require a verified, non-revoked staff session", async (t) => {
  for (const name of [
    "createStaffAccount",
    "createStudentAccount",
    "allocateStudentIdentity",
  ]) {
    for (const [label, authorization] of [
      ["no staff session", undefined],
      ["invalid staff token", "Bearer fixture-invalid-token"],
    ]) {
      await t.test(`${name}: ${label}`, async () => {
        const fixture = middlewareFixture();
        const response = await invokeMiddleware(fixture.middleware, {
          path: `/api/functions/${name}`,
          method: "POST",
          headers: { authorization },
          body: { ...validAdmin, auth: { uid: "forged-super-admin" } },
        });
        assert.equal(response.status, 401);
        assert.equal(response.body.error.code, "unauthenticated");
        assert.equal(fixture.calls.callables.length, 0);
        assert.ok(
          fixture.calls.tokens.every((call) => call.checkRevoked === true),
        );
      });
    }
  }
});

test("the verified token supplies callable identity and callable role denials are preserved", async () => {
  const fixture = middlewareFixture();
  const body = {
    studentId: "ENC-STUDENT-001",
    auth: { uid: "forged-super-admin" },
  };
  const response = await invokeMiddleware(fixture.middleware, {
    path: "/api/functions/createStudentAccount",
    method: "POST",
    headers: { authorization: "Bearer fixture-verified-token" },
    body,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(fixture.calls.tokens, [
    { token: "fixture-verified-token", checkRevoked: true },
  ]);
  assert.equal(
    fixture.calls.callables[0].request.auth.uid,
    "verified-staff-uid",
  );
  assert.equal(fixture.calls.callables[0].request.rawRequest.ip, "127.0.0.1");
  assert.deepEqual(fixture.calls.callables[0].request.data, body);
  fixture.callables.createStaffAccount = async () => {
    throw new AccountServiceError(
      "permission-denied",
      "Your role does not allow this action.",
    );
  };
  const denied = await invokeMiddleware(fixture.middleware, {
    path: "/api/functions/createStaffAccount",
    method: "POST",
    headers: { authorization: "Bearer fixture-verified-token" },
  });
  assert.equal(denied.status, 403);
  assert.equal(denied.body.error.code, "permission-denied");
});

test("unknown callable operations are denied and unrelated website routes pass through", async () => {
  const fixture = middlewareFixture();
  const unknown = await invokeMiddleware(fixture.middleware, {
    path: "/api/functions/deleteEverything",
    method: "POST",
  });
  assert.equal(unknown.status, 404);
  assert.equal(fixture.calls.services, 0);
  const unrelated = await invokeMiddleware(fixture.middleware, {
    path: "/about",
  });
  assert.equal(unrelated.next, true);
  assert.equal(unrelated.status, undefined);
});

test("staff ID sign-in reaches the callable without an existing Firebase session", async () => {
  const fixture = middlewareFixture();
  const response = await invokeMiddleware(fixture.middleware, {
    path: "/api/functions/staffSignIn",
    method: "POST",
    body: { staffId: "ENC-STAFF-001", password: "FixturePasswordOnly1!" },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(response.body, { fixtureOperation: "staffSignIn" });
  assert.equal(fixture.calls.tokens.length, 0);
  assert.equal(fixture.calls.callables[0].request.auth, undefined);
});

test("unexpected SDK exceptions return a sanitized unavailable response", async () => {
  const middleware = createDevAdminMiddleware({
    getServices: async () => {
      throw new Error("Fixture sensitive credential/request details");
    },
    nonce: setupNonce,
  });
  const response = await invokeMiddleware(middleware);
  assert.equal(response.status, 503);
  assert.equal(response.body.error.code, "unavailable");
  assert.ok(!JSON.stringify(response.body).includes("sensitive credential"));
});

test("actual callable account creation denies anonymous, inactive and insufficient-role users before any Auth creation", async (t) => {
  const { initializeApp, getApps } = requireFunctions("firebase-admin/app");
  if (!getApps().length)
    initializeApp({ projectId: "demo-enc-admin-setup-tests" });
  const db = requireFunctions("firebase-admin/firestore").getFirestore();
  const auth = requireFunctions("firebase-admin/auth").getAuth();
  const callables = createAccountHandlers({ auth, db });
  let authCreations = 0;
  const staff = new Map([
    ["inactive-super-admin", { active: false, role: "Super Admin" }],
    ["accountant", { active: true, role: "Accountant" }],
    ["registrar", { active: true, role: "Registration Officer" }],
  ]);
  t.mock.method(db, "doc", (path) => {
    assert.ok(
      path.startsWith("staff/"),
      "Denied calls must stop at the staff role check",
    );
    const data = staff.get(path.slice(6));
    return { get: async () => ({ exists: !!data, data: () => data }) };
  });
  t.mock.method(auth, "createUser", async () => {
    authCreations++;
    assert.fail("Unauthorized calls must not create Firebase Auth users");
  });
  for (const [label, callable, uid, code] of [
    [
      "anonymous staff creation",
      "createStaffAccount",
      undefined,
      "unauthenticated",
    ],
    [
      "anonymous student creation",
      "createStudentAccount",
      undefined,
      "unauthenticated",
    ],
    [
      "student claiming administrator role",
      "createStaffAccount",
      "student",
      "permission-denied",
    ],
    [
      "inactive Super Admin",
      "createStaffAccount",
      "inactive-super-admin",
      "permission-denied",
    ],
    [
      "accountant creating staff",
      "createStaffAccount",
      "accountant",
      "permission-denied",
    ],
    [
      "registrar creating staff",
      "createStaffAccount",
      "registrar",
      "permission-denied",
    ],
    [
      "accountant creating students",
      "createStudentAccount",
      "accountant",
      "permission-denied",
    ],
  ]) {
    await t.test(label, async () => {
      await assert.rejects(
        callables[callable]({
          data: { ...validAdmin, role: "Super Admin" },
          ...(uid ? { auth: { uid, token: { role: "Super Admin" } } } : {}),
        }),
        { code },
      );
      assert.equal(authCreations, 0);
    });
  }
});
