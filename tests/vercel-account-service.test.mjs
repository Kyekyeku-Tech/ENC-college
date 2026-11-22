import assert from "node:assert/strict";
import { test } from "node:test";
import { Readable } from "node:stream";
import {
  ACCOUNT_OPERATIONS,
  createVercelAccountHandler,
  readFirebaseServerConfig,
} from "../server/vercel-account-service.mjs";

const token = "fixtureHeader.fixturePayload.fixtureSignature";
const site = "https://enccollege.vercel.app";

class FakeAccountServiceError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function fixture(options = {}) {
  const requests = [];
  const verifications = [];
  let loads = 0;
  const auth = {
    async verifyIdToken(value, checkRevoked) {
      verifications.push({ value, checkRevoked });
      if (options.verifyError) throw options.verifyError;
      return options.decoded || { uid: "staff-fixture", role: "Super Admin" };
    },
  };
  const handlers = Object.fromEntries(
    ACCOUNT_OPERATIONS.map((name) => [
      name,
      async (request) => {
        requests.push({ name, request });
        if (options.operationError) throw options.operationError;
        return { ok: true, operation: name };
      },
    ]),
  );
  const handler = createVercelAccountHandler({
    env: options.env || { VERCEL: "1" },
    getServices: async () => {
      loads++;
      if (options.loadError) throw options.loadError;
      return { auth, handlers, AccountServiceError: FakeAccountServiceError };
    },
  });
  return {
    handler,
    requests,
    verifications,
    get loads() {
      return loads;
    },
  };
}

async function invoke(handler, options = {}) {
  const req = Readable.from(options.streamChunks || []);
  req.method = options.method || "POST";
  req.url = options.url || "/api/functions/staffSignIn";
  if (options.query !== undefined) req.query = options.query;
  req.headers = {
    host: "enccollege.vercel.app",
    origin: site,
    "content-type": "application/json",
    ...options.headers,
  };
  req.socket = { remoteAddress: "198.51.100.9" };
  if (!options.streamChunks)
    req.body =
      options.body === undefined
        ? { data: { staffId: "ENC-STAFF-001" } }
        : options.body;
  const headers = {};
  let body;
  const res = {
    statusCode: 200,
    setHeader: (key, value) => {
      headers[key.toLowerCase()] = value;
    },
    end: (value) => {
      body = JSON.parse(value);
    },
  };
  await handler(req, res);
  return { status: res.statusCode, headers, body };
}

test("public sign-in reaches the shared handler with a no-store callable response", async () => {
  const service = fixture();
  const result = await invoke(service.handler);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, {
    result: { ok: true, operation: "staffSignIn" },
  });
  assert.match(result.headers["cache-control"], /no-store/);
  assert.equal(result.headers["x-content-type-options"], "nosniff");
  assert.equal(result.headers["access-control-allow-origin"], undefined);
  assert.equal(service.verifications.length, 0);
  assert.equal(service.requests[0].request.auth, undefined);
});

test("all seven operations use the single route and protected handlers receive verified identity", async () => {
  const service = fixture();
  for (const name of ACCOUNT_OPERATIONS) {
    const result = await invoke(service.handler, {
      url: `/api/functions/${name}`,
      query: { name },
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(result.status, 200, name);
  }
  assert.equal(service.loads, 1);
  assert.equal(service.requests.length, 7);
  assert.equal(service.verifications.length, 5);
  assert.ok(
    service.verifications.every((request) => request.checkRevoked === true),
  );
  assert.ok(service.verifications.every((request) => request.value === token));
  for (const { name, request } of service.requests) {
    if (["staffSignIn", "studentSignIn"].includes(name)) continue;
    assert.equal(request.auth.uid, "staff-fixture");
    assert.equal(request.auth.token.uid, "staff-fixture");
  }
});

test("unknown operations and online admin setup never load the privileged services", async () => {
  const service = fixture();
  for (const name of [
    "setup",
    "firstAdmin",
    "createFirstAdmin",
    "__proto__",
    "constructor",
  ]) {
    const response = await invoke(service.handler, { query: { name } });
    assert.equal(response.status, 404);
  }
  assert.equal(
    (await invoke(service.handler, { query: { name: ["staffSignIn"] } }))
      .status,
    404,
  );
  assert.equal(service.loads, 0);
});

test("GET and cross-origin preflight are rejected before initialization without CORS headers", async () => {
  const service = fixture();
  for (const method of ["GET", "OPTIONS", "PUT"]) {
    const response = await invoke(service.handler, { method });
    assert.equal(response.status, 405);
    assert.equal(response.headers.allow, "POST");
    assert.equal(response.headers["access-control-allow-origin"], undefined);
  }
  assert.equal(service.loads, 0);
});

test("browsers cannot call the account endpoints from another origin", async () => {
  const service = fixture();
  for (const origin of [
    "https://attacker.example",
    "null",
    "http://enccollege.vercel.app",
    `${site}/portal`,
    [site],
  ]) {
    const response = await invoke(service.handler, {
      headers: {
        origin,
        "x-forwarded-host": "attacker.example",
        "x-forwarded-proto": "http",
      },
    });
    assert.equal(response.status, 403);
  }
  assert.equal(service.loads, 0);
});

test("server clients may omit Origin while protected writes still require a bearer token", async () => {
  const service = fixture();
  assert.equal(
    (await invoke(service.handler, { headers: { origin: undefined } })).status,
    200,
  );
  assert.equal(
    (
      await invoke(service.handler, {
        query: { name: "createStaffAccount" },
        headers: { origin: undefined },
      })
    ).status,
    401,
  );
  assert.equal(
    (
      await invoke(service.handler, {
        query: { name: "createStaffAccount" },
        headers: { origin: undefined, authorization: `Bearer ${token}` },
      })
    ).status,
    200,
  );
  assert.equal(service.requests.length, 2);
});

test("missing, malformed and oversized protected bearer tokens fail before loading Firebase", async () => {
  const service = fixture();
  for (const authorization of [
    undefined,
    "Basic credentials",
    "Bearer no-jwt",
    `Bearer ${token} extra`,
    [`Bearer ${token}`],
    `Bearer ${"a".repeat(9000)}.b.c`,
  ]) {
    const response = await invoke(service.handler, {
      query: { name: "resetStudentPassword" },
      headers: { authorization },
    });
    assert.equal(response.status, 401);
    assert.equal(response.body.error.status, "UNAUTHENTICATED");
  }
  assert.equal(service.loads, 0);
});

test("revoked sessions never reach a protected handler and SDK errors stay private", async () => {
  const service = fixture({
    verifyError: new Error("auth/id-token-revoked secret-fixture-value"),
  });
  const response = await invoke(service.handler, {
    query: { name: "updateStaffAccess" },
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 401);
  assert.deepEqual(response.body, {
    error: { status: "UNAUTHENTICATED", message: "Please sign in again." },
  });
  assert.equal(service.verifications[0].checkRevoked, true);
  assert.equal(service.requests.length, 0);
});

test("a decoded token without a Firebase uid cannot authorize an operation", async () => {
  const service = fixture({ decoded: { sub: "fixture-only" } });
  const response = await invoke(service.handler, {
    query: { name: "createStudentAccount" },
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 401);
  assert.equal(service.requests.length, 0);
});

test("only JSON callable envelopes are accepted before privileged services load", async () => {
  const service = fixture();
  for (const body of [
    "{",
    "null",
    "[]",
    { data: [] },
    { data: null },
    { data: {}, auth: { uid: "forged" } },
    { password: "fixture" },
  ]) {
    assert.equal((await invoke(service.handler, { body })).status, 400);
  }
  for (const contentType of [
    undefined,
    "text/plain",
    "application/x-www-form-urlencoded",
    "application/json; charset=utf-16",
  ]) {
    assert.equal(
      (
        await invoke(service.handler, {
          headers: { "content-type": contentType },
        })
      ).status,
      415,
    );
  }
  assert.equal(service.loads, 0);
});

test("body limit covers declared size, parsed objects, UTF-8 strings and streamed chunked data", async () => {
  const service = fixture();
  const tooLarge = { data: { password: "a".repeat(16 * 1024) } };
  const payloads = [
    { headers: { "content-length": String(16 * 1024 + 1) } },
    { body: tooLarge },
    { body: JSON.stringify({ data: { password: "é".repeat(9000) } }) },
    {
      streamChunks: [
        Buffer.from('{"data":{"password":"'),
        Buffer.from("a".repeat(16 * 1024)),
        Buffer.from('"}}'),
      ],
    },
  ];
  for (const options of payloads)
    assert.equal((await invoke(service.handler, options)).status, 413);
  assert.equal(service.loads, 0);
});

test("valid streamed JSON works when the platform has not parsed the request body", async () => {
  const service = fixture();
  const response = await invoke(service.handler, {
    streamChunks: [
      Buffer.from('{"data":'),
      Buffer.from('{"staffId":"ENC-STAFF-001"}}'),
    ],
  });
  assert.equal(response.status, 200);
  assert.equal(service.requests[0].request.data.staffId, "ENC-STAFF-001");
});

test("login rate limiting uses the trusted Vercel address instead of user-controlled proxy headers", async () => {
  const service = fixture();
  await invoke(service.handler, {
    headers: {
      "x-vercel-forwarded-for": "203.0.113.7",
      "x-forwarded-for": "192.0.2.8",
    },
  });
  await invoke(service.handler, {
    headers: {
      "x-vercel-forwarded-for": "invalid,203.0.113.7",
      "x-forwarded-for": "192.0.2.9",
    },
  });
  assert.equal(service.requests[0].request.rawRequest.ip, "203.0.113.7");
  assert.equal(service.requests[1].request.rawRequest.ip, "198.51.100.9");
  const local = fixture({ env: {} });
  await invoke(local.handler, {
    headers: {
      host: "localhost:5173",
      origin: "http://localhost:5173",
      "x-vercel-forwarded-for": "192.0.2.1",
    },
  });
  assert.equal(local.requests[0].request.rawRequest.ip, "198.51.100.9");
});

test("core role failures retain their safe messages and HTTP status", async () => {
  const service = fixture({
    operationError: new FakeAccountServiceError(
      "permission-denied",
      "Your role does not allow this action.",
    ),
  });
  const response = await invoke(service.handler, {
    query: { name: "createStaffAccount" },
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 403);
  assert.deepEqual(response.body, {
    error: {
      status: "PERMISSION_DENIED",
      message: "Your role does not allow this action.",
    },
  });
});

test("SDK and initialization failures never expose credentials or internal exception messages", async () => {
  for (const options of [
    { loadError: new Error("private_key=secret-fixture-value") },
    { operationError: new Error("SDK internal secret-fixture-value") },
    {
      operationError: Object.assign(
        new Error("fake public message secret-fixture-value"),
        { code: "invalid-argument" },
      ),
    },
  ]) {
    const response = await invoke(fixture(options).handler);
    assert.equal(response.status, 500);
    assert.equal(response.body.error.status, "INTERNAL");
    assert.ok(!JSON.stringify(response.body).includes("secret-fixture-value"));
  }
});

test("Firebase server configuration normalizes escaped key newlines without exposing its values", () => {
  const env = {
    FIREBASE_PROJECT_ID: "fixture-school",
    VITE_FIREBASE_PROJECT_ID: "fixture-school",
    FIREBASE_CLIENT_EMAIL: "fixture@fixture-school.iam.gserviceaccount.com",
    FIREBASE_PRIVATE_KEY:
      "-----BEGIN PRIVATE KEY-----\\nfixture-only\\n-----END PRIVATE KEY-----",
    VITE_FIREBASE_API_KEY: "fixture-public-web-key",
  };
  const config = readFirebaseServerConfig(env);
  assert.equal(
    config.privateKey,
    "-----BEGIN PRIVATE KEY-----\nfixture-only\n-----END PRIVATE KEY-----",
  );
  assert.equal(config.webApiKey, env.VITE_FIREBASE_API_KEY);
  for (const invalid of [
    { FIREBASE_PROJECT_ID: undefined },
    { VITE_FIREBASE_PROJECT_ID: undefined },
    { VITE_FIREBASE_PROJECT_ID: "other-school" },
    { FIREBASE_CLIENT_EMAIL: undefined },
    { FIREBASE_PRIVATE_KEY: undefined },
    { FIREBASE_PRIVATE_KEY: "fixture-only" },
    { VITE_FIREBASE_API_KEY: undefined },
    { FIREBASE_AUTH_EMULATOR_HOST: "localhost:9099" },
    { FIRESTORE_EMULATOR_HOST: "localhost:8080" },
  ]) {
    assert.throws(
      () => readFirebaseServerConfig({ ...env, ...invalid }),
      (error) => {
        assert.equal(error.code, "unavailable");
        assert.ok(!error.message.includes("fixture-only"));
        return true;
      },
    );
  }
});
