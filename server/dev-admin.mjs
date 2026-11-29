import { createRequire } from "node:module";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { stat } from "node:fs/promises";
import { getLocalFirebaseCredential } from "../scripts/firebase-cli-credential.mjs";
import { getFirebaseProjectId } from "../scripts/firebase-env.mjs";
import { createFirstAdminService, SetupError } from "./first-admin.mjs";
import { defaultSettings, defaultProgrammes } from "../src/defaults.ts";

const requireFunctions = createRequire(
  new URL("../functions/index.js", import.meta.url),
);
const callableNames = new Set([
  "studentSignIn",
  "staffSignIn",
  "createStaffAccount",
  "createStudentAccount",
  "allocateStudentIdentity",
  "updateStaffAccess",
  "resetStudentPassword",
  "classCoordinatorRoster",
]);

let servicesPromise;
export async function getDevServices() {
  if (!servicesPromise) {
    servicesPromise = (async () => {
      const projectId = getFirebaseProjectId();
      const adminApp = requireFunctions("firebase-admin/app");
      const adminFirestore = requireFunctions("firebase-admin/firestore");
      const adminAuth = requireFunctions("firebase-admin/auth");
      const existingApp = adminApp
        .getApps()
        .find((a) => a.name === "[DEFAULT]");
      const credentials = existingApp
        ? undefined
        : await getLocalFirebaseCredential(
            adminApp.applicationDefault,
            projectId,
          );
      const app =
        existingApp ||
        adminApp.initializeApp({
          projectId,
          credential: credentials.credential,
        });
      const db = adminFirestore.getFirestore(app);
      if (credentials?.firestoreAuth)
        db.settings({ auth: credentials.firestoreAuth });
      const auth = adminAuth.getAuth(app);
      process.env.GCLOUD_PROJECT ||= projectId;
      if (
        !process.env.FIREBASE_WEB_API_KEY &&
        process.env.VITE_FIREBASE_API_KEY
      )
        process.env.FIREBASE_WEB_API_KEY = process.env.VITE_FIREBASE_API_KEY;
      const firstAdmin = createFirstAdminService({
        auth,
        db,
        defaultSettings,
        defaultProgrammes,
        serverTimestamp: () => adminFirestore.FieldValue.serverTimestamp(),
      });
      // Resolve at runtime so Vite's config bundler cannot rewrite account
      // service imports to a different firebase-admin installation.
      const callableModuleUrl = new URL(
        "../functions/account-handlers.mjs",
        import.meta.url,
      );
      // A Vite config reload preserves Node's Admin SDK app and ESM cache.
      // Reload changed account source while retaining its configured client.
      const modified = await stat(callableModuleUrl);
      callableModuleUrl.searchParams.set("version", String(modified.mtimeMs));
      const { createAccountHandlers, AccountServiceError } = await import(
        callableModuleUrl.href
      );
      const callables = createAccountHandlers({
        auth,
        db,
        projectId,
        webApiKey: process.env.FIREBASE_WEB_API_KEY,
        authEmulatorHost: process.env.FIREBASE_AUTH_EMULATOR_HOST,
      });
      return { auth, firstAdmin, callables, AccountServiceError };
    })().catch((error) => {
      servicesPromise = undefined;
      throw error;
    });
  }
  return servicesPromise;
}

const isLoopback = (address) =>
  ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(address);
export function checkLocalRequest(req) {
  if (!isLoopback(req.socket.remoteAddress))
    throw new SetupError(
      "permission-denied",
      "This setup service is available only on this computer.",
    );
  let expected;
  try {
    expected = new URL(`http://${req.headers.host}`);
  } catch {
    throw new SetupError(
      "permission-denied",
      "Invalid development server host.",
    );
  }
  if (
    !["127.0.0.1", "localhost", "[::1]"].includes(expected.hostname) ||
    Number(expected.port || 80) !== req.socket.localPort
  )
    throw new SetupError(
      "permission-denied",
      "Use the local development server address.",
    );
  const origin = req.headers.origin;
  if (
    (origin && origin !== expected.origin) ||
    (req.method !== "GET" && !origin) ||
    ["cross-site", "same-site"].includes(req.headers["sec-fetch-site"])
  )
    throw new SetupError(
      "permission-denied",
      "Open setup directly from this development server.",
    );
}

async function readJson(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || ""))
    throw new SetupError("invalid-argument", "Send this request as JSON.");
  let bytes = 0;
  const chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 16384)
      throw new SetupError("invalid-argument", "This request is too large.");
    chunks.push(chunk);
  }
  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new SetupError("invalid-argument", "Enter a valid form request.");
  }
  if (!data || typeof data !== "object" || Array.isArray(data))
    throw new SetupError("invalid-argument", "Enter a valid form request.");
  return data;
}

function send(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(JSON.stringify(body));
}

function publicError(error, AccountServiceError) {
  const statusCodes = {
    "invalid-argument": 400,
    unauthenticated: 401,
    "permission-denied": 403,
    "not-found": 404,
    "already-exists": 409,
    "failed-precondition": 409,
    "resource-exhausted": 429,
    unavailable: 503,
    internal: 500,
  };
  if (
    (error instanceof SetupError ||
      (AccountServiceError && error instanceof AccountServiceError)) &&
    statusCodes[error.code]
  )
    return {
      status: statusCodes[error.code],
      error: { code: error.code, message: error.message },
    };
  // Internal SDK errors may contain request context. Do not return or log them.
  const message =
    /^(The configured Firebase|Local setup needs|Sign in to the Firebase CLI|Firebase CLI authorization)/.test(
      error?.message || "",
    )
      ? error.message
      : "Firebase setup is unavailable. Check the local server's Firebase credentials and access to ENC SCHOOL, then retry.";
  return { status: 503, error: { code: "unavailable", message } };
}

export function createDevAdminMiddleware({
  getServices = getDevServices,
  nonce = randomBytes(32).toString("base64url"),
} = {}) {
  return async (req, res, next) => {
    const path = req.url?.split("?")[0];
    const callableName = path?.startsWith("/api/functions/")
      ? path.slice(15)
      : undefined;
    if (
      path !== "/api/setup/status" &&
      path !== "/api/setup/admin" &&
      !callableName
    )
      return next();
    let AccountError;
    try {
      checkLocalRequest(req);
      if (path === "/api/setup/status" && req.method === "GET") {
        const { firstAdmin } = await getServices();
        const state = await firstAdmin.status();
        send(res, 200, {
          ...state,
          ...(state.available ? { csrfToken: nonce } : {}),
        });
        return;
      }
      if (req.method !== "POST") {
        send(res, 405, {
          error: {
            code: "invalid-argument",
            message: "Use the required request method.",
          },
        });
        return;
      }
      if (path === "/api/setup/admin") {
        const provided = Buffer.from(
          String(req.headers["x-enc-setup-token"] || ""),
        );
        const expected = Buffer.from(nonce);
        if (
          provided.length !== expected.length ||
          !timingSafeEqual(provided, expected)
        )
          throw new SetupError(
            "permission-denied",
            "Refresh the setup page before submitting this form.",
          );
        const data = await readJson(req);
        const { firstAdmin } = await getServices();
        send(res, 201, await firstAdmin.create(data));
        return;
      }
      if (!callableNames.has(callableName))
        throw new SetupError(
          "not-found",
          "This account operation is unavailable.",
        );
      const data = await readJson(req);
      const { auth, callables, AccountServiceError } = await getServices();
      AccountError = AccountServiceError;
      let caller;
      if (!["studentSignIn", "staffSignIn"].includes(callableName)) {
        const bearer = /^Bearer (\S+)$/i.exec(req.headers.authorization || "");
        if (!bearer) throw new SetupError("unauthenticated", "Please sign in.");
        let token;
        try {
          token = await auth.verifyIdToken(bearer[1], true);
        } catch {
          throw new SetupError(
            "unauthenticated",
            "Your staff session has expired. Sign in again.",
          );
        }
        caller = { uid: token.uid, token };
      }
      send(
        res,
        200,
        await callables[callableName]({
          data,
          auth: caller,
          rawRequest: { ip: req.socket.remoteAddress },
        }),
      );
    } catch (error) {
      const result = publicError(error, AccountError);
      send(res, result.status, { error: result.error });
    }
  };
}

export default function localAdminSetup() {
  return {
    name: "enc-local-admin-setup",
    apply: "serve",
    configureServer(server) {
      // apply:serve also matches preview, but configureServer is never used by
      // preview or hosting builds. No bootstrap endpoint ships to production.
      server.middlewares.use(createDevAdminMiddleware());
    },
  };
}
