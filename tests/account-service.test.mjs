import assert from "node:assert/strict";
import { test } from "node:test";
import { requestAccountFunction } from "../src/account-service.ts";

test("account operations send the data envelope and Firebase session to the same origin", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, options });
    return Response.json({ result: { ok: true } });
  });
  assert.deepEqual(
    await requestAccountFunction(
      "updateStaffAccess",
      { uid: "fixture" },
      "fixture-id-token",
    ),
    { ok: true },
  );
  assert.equal(requests[0].url, "/api/functions/updateStaffAccess");
  assert.equal(
    requests[0].options.headers.Authorization,
    "Bearer fixture-id-token",
  );
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    data: { uid: "fixture" },
  });
  assert.equal(requests[0].options.credentials, "same-origin");
});

test("public login sends no administrator or bearer credentials", async (t) => {
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.equal(Object.hasOwn(options.headers, "Authorization"), false);
    return Response.json({ result: { email: "fixture@example.test" } });
  });
  assert.deepEqual(
    await requestAccountFunction(
      "staffSignIn",
      { staffId: "INVALID!", password: "fixture" },
      null,
    ),
    { email: "fixture@example.test" },
  );
});

test("account permission failures preserve the safe server message and error code", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      {
        error: {
          status: "PERMISSION_DENIED",
          message: "Your role does not allow this action.",
        },
      },
      { status: 403 },
    ),
  );
  await assert.rejects(
    requestAccountFunction("createStaffAccount", {}, "fixture"),
    (error) =>
      error.code === "permission-denied" &&
      error.message === "Your role does not allow this action.",
  );
});

test("an HTML SPA fallback is rejected instead of being treated as a successful account response", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response("<!doctype html><html>app</html>", { status: 200 }),
  );
  await assert.rejects(
    requestAccountFunction("studentSignIn", {}, null),
    /account service is unavailable/,
  );
});

test("a successful response without the account result envelope is rejected", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ data: { ok: true } }),
  );
  await assert.rejects(
    requestAccountFunction("studentSignIn", {}, null),
    /account service is unavailable/,
  );
});

test("network errors do not reveal fetch or credential context", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("fixture-private-context");
  });
  await assert.rejects(
    requestAccountFunction("studentSignIn", {}, null),
    (error) =>
      error.message.includes("Check your connection") &&
      !error.message.includes("fixture-private-context"),
  );
});
