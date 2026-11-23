import assert from "node:assert/strict";
import { readFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import pwaPlugin from "../scripts/pwa-plugin.mjs";

const site = "https://enccollege.vercel.app";
const worker = await readFile(
  new URL("../public/sw.js", import.meta.url),
  "utf8",
);

function fixture({ offline = false, missingFallback = false } = {}) {
  const handlers = {};
  const precached = [];
  const network = [];
  const deleted = [];
  let claimed = false;
  const cache = {
    async addAll(requests) {
      precached.push(...requests);
    },
    async match(path) {
      if (missingFallback) return undefined;
      return new Response(
        path === "/offline.html" ? "Public offline screen" : "Public icon",
      );
    },
  };
  class SiteRequest extends Request {
    constructor(path, options) {
      super(new URL(path, site), options);
    }
  }
  runInNewContext(worker, {
    self: {
      location: { origin: site },
      addEventListener: (name, handler) => {
        handlers[name] = handler;
      },
      skipWaiting: async () => {},
      clients: {
        claim: async () => {
          claimed = true;
        },
      },
    },
    caches: {
      open: async () => cache,
      keys: async () => [
        "enc-college-offline-old",
        "enc-college-offline-__PWA_REVISION__",
        "another-app-cache",
      ],
      delete: async (name) => {
        deleted.push(name);
      },
    },
    fetch: async (request) => {
      network.push(request.url);
      if (offline) throw new TypeError("Network unavailable");
      return new Response("Latest online response");
    },
    URL,
    Request: SiteRequest,
    Response,
  });
  return {
    precached,
    network,
    deleted,
    get claimed() {
      return claimed;
    },
    async lifecycle(name) {
      let promise;
      handlers[name]({
        waitUntil: (value) => {
          promise = value;
        },
      });
      await promise;
    },
    async request(path, { method = "GET", mode = "cors", headers = {} } = {}) {
      let response;
      const event = {
        request: {
          url: new URL(path, site).href,
          method,
          mode,
          headers: new Headers(headers),
        },
        respondWith: (value) => {
          response = value;
        },
      };
      handlers.fetch(event);
      return response ? await response : undefined;
    },
  };
}

test("installation caches only the offline screen and public icons, without credentials", async () => {
  const app = fixture();
  await app.lifecycle("install");
  assert.deepEqual(
    app.precached.map((request) => new URL(request.url).pathname),
    [
      "/offline.html",
      "/icons/icon-192.png",
      "/icons/icon-512.png",
      "/icons/icon-maskable-512.png",
      "/icons/apple-touch-icon.png",
    ],
  );
  assert.ok(
    app.precached.every(
      (request) => request.credentials === "omit" && request.cache === "reload",
    ),
  );
});

test("API, Firebase, authenticated requests and application data bypass offline handling", async () => {
  const app = fixture({ offline: true });
  for (const [path, options] of [
    ["/api/functions/studentSignIn", { method: "POST" }],
    ["/api/functions/createStudentAccount", {}],
    ["/api", { mode: "navigate" }],
    ["/api/functions/staffSignIn", { mode: "navigate" }],
    [
      "https://firestore.googleapis.com/v1/projects/school/databases/(default)/documents",
      {},
    ],
    [
      "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword",
      { method: "POST" },
    ],
    [
      "/portal",
      { mode: "navigate", headers: { Authorization: "Bearer test-session" } },
    ],
    ["/student-records.json", {}],
    ["/assets/app.js", {}],
    ["/icons/icon-192.png?private=1", {}],
    ["/icons/icon-192.png", { headers: { Range: "bytes=0-10" } }],
  ]) {
    assert.equal(
      await app.request(path, options),
      undefined,
      `${path} bypasses the service worker`,
    );
  }
  assert.equal(
    app.network.length,
    0,
    "Bypassed requests are left to the browser",
  );
  assert.equal(app.precached.length, 0, "No runtime responses are saved");
});

test("online portal navigation always gets a fresh response without writing a cache", async () => {
  const app = fixture();
  for (const path of ["/portal", "/admin/students", "/"]) {
    const response = await app.request(path, { mode: "navigate" });
    assert.equal(await response.text(), "Latest online response");
  }
  assert.equal(app.network.length, 3);
  assert.equal(app.precached.length, 0);
});

test("offline private navigation receives only the generic reconnect screen", async () => {
  const app = fixture({ offline: true });
  const response = await app.request("/admin/students/student-123", {
    mode: "navigate",
  });
  assert.equal(await response.text(), "Public offline screen");
  assert.equal(app.precached.length, 0);
  const missing = fixture({ offline: true, missingFallback: true });
  const fallback = await missing.request("/portal", { mode: "navigate" });
  assert.equal(fallback.status, 503);
  assert.match(await fallback.text(), /Connect to the internet/);
});

test("worker updates delete only obsolete Enc College caches", async () => {
  const app = fixture();
  await app.lifecycle("activate");
  assert.deepEqual(app.deleted, ["enc-college-offline-old"]);
  assert.equal(app.claimed, true);
});

test("each change to offline assets gives the built worker a new cache revision", async () => {
  const directory = await mkdtemp(join(tmpdir(), "enc-college-pwa-"));
  try {
    await mkdir(join(directory, "icons"));
    await writeFile(
      join(directory, "offline.html"),
      "Offline screen version one",
    );
    for (const name of [
      "icon-192.png",
      "icon-512.png",
      "icon-maskable-512.png",
      "apple-touch-icon.png",
    ]) {
      await writeFile(join(directory, "icons", name), "fixture-icon");
    }
    const plugin = pwaPlugin();
    plugin.configResolved({ root: directory, build: { outDir: "." } });
    await writeFile(join(directory, "sw.js"), worker);
    await plugin.closeBundle();
    const first = await readFile(join(directory, "sw.js"), "utf8");
    assert.doesNotMatch(first, /__PWA_REVISION__/);
    await writeFile(
      join(directory, "offline.html"),
      "Offline screen version two",
    );
    await writeFile(join(directory, "sw.js"), worker);
    await plugin.closeBundle();
    const second = await readFile(join(directory, "sw.js"), "utf8");
    assert.notEqual(first, second);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
