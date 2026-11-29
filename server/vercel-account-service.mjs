import { isIP } from "node:net";

const MAX_BODY_BYTES = 16 * 1024;
const PUBLIC_OPERATIONS = new Set(["staffSignIn", "studentSignIn"]);
export const ACCOUNT_OPERATIONS = Object.freeze([
  "staffSignIn",
  "studentSignIn",
  "createStaffAccount",
  "createStudentAccount",
  "allocateStudentIdentity",
  "updateStaffAccess",
  "resetStudentPassword",
  "classCoordinatorRoster",
]);
const OPERATIONS = new Set(ACCOUNT_OPERATIONS);
const HTTP_STATUS = Object.freeze({
  "invalid-argument": 400,
  unauthenticated: 401,
  "permission-denied": 403,
  "not-found": 404,
  "already-exists": 409,
  "failed-precondition": 400,
  "resource-exhausted": 429,
  internal: 500,
  unavailable: 503,
  "deadline-exceeded": 504,
});

class RequestError extends Error {
  constructor(code, message, httpStatus = HTTP_STATUS[code]) {
    super(message);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

// Service account values are read only by the Node backend. Never use CLI
// credentials, local caches or application-default credentials on Vercel.
export function readFirebaseServerConfig(env = process.env) {
  const projectId = env.FIREBASE_PROJECT_ID?.trim();
  const browserProjectId = env.VITE_FIREBASE_PROJECT_ID?.trim();
  const clientEmail = env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  const webApiKey = (
    env.FIREBASE_WEB_API_KEY || env.VITE_FIREBASE_API_KEY
  )?.trim();
  if (
    !projectId ||
    !browserProjectId ||
    projectId !== browserProjectId ||
    !clientEmail ||
    !/^[^\s@]+@[^\s@]+\.iam\.gserviceaccount\.com$/.test(clientEmail) ||
    !privateKey?.startsWith("-----BEGIN PRIVATE KEY-----") ||
    !privateKey.endsWith("-----END PRIVATE KEY-----") ||
    !webApiKey ||
    env.FIREBASE_AUTH_EMULATOR_HOST ||
    env.FIRESTORE_EMULATOR_HOST
  ) {
    throw new RequestError(
      "unavailable",
      "The account server is not configured. Please contact the administrator.",
    );
  }
  return { projectId, clientEmail, privateKey, webApiKey };
}

async function loadAccountServices(env) {
  const { projectId, clientEmail, privateKey, webApiKey } =
    readFirebaseServerConfig(env);
  const { initializeApp, getApps, cert } = await import("firebase-admin/app");
  const appName = "enc-vercel-accounts";
  const app =
    getApps().find((candidate) => candidate.name === appName) ||
    initializeApp(
      {
        credential: cert({ projectId, clientEmail, privateKey }),
        projectId,
      },
      appName,
    );
  if (app.options.projectId !== projectId)
    throw new RequestError("unavailable", "Account services are unavailable.");
  const { getAuth } = await import("firebase-admin/auth");
  const { getFirestore } = await import("firebase-admin/firestore");
  const auth = getAuth(app);
  const db = getFirestore(app);
  const { createAccountHandlers, AccountServiceError } =
    await import("../functions/account-handlers.mjs");
  return {
    auth,
    handlers: createAccountHandlers({ auth, db, projectId, webApiKey }),
    AccountServiceError,
  };
}

function header(req, name) {
  const value = req.headers?.[name];
  return typeof value === "string" ? value : undefined;
}

function checkOrigin(req, env) {
  const origin = header(req, "origin");
  // Server clients have no Origin. Every protected operation still requires
  // a verified Firebase bearer token; browsers must use this site's origin.
  if (origin === undefined && req.headers?.origin === undefined) return;
  try {
    const host = header(req, "host");
    if (!host || /[\s,/@\\]/.test(host)) throw new Error();
    const scheme = env.VERCEL || req.socket?.encrypted ? "https" : "http";
    const expected = new URL(`${scheme}://${host}`);
    const supplied = new URL(origin);
    if (
      supplied.origin !== expected.origin ||
      origin !== supplied.origin ||
      supplied.username ||
      supplied.password
    )
      throw new Error();
  } catch {
    throw new RequestError(
      "permission-denied",
      "This request origin is not allowed.",
    );
  }
}

function requestIp(req, env) {
  // Vercel overwrites this platform header. X-Forwarded-For is user-controlled
  // and must never let clients choose a different login rate-limit bucket.
  if (env.VERCEL) {
    const forwarded = header(req, "x-vercel-forwarded-for");
    if (forwarded && isIP(forwarded.trim())) return forwarded.trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

function operationName(req) {
  if (req.query?.name !== undefined)
    return typeof req.query.name === "string" ? req.query.name : undefined;
  try {
    const path = new URL(req.url, "http://localhost").pathname;
    const match = /^\/api\/functions\/([^/]+)$/.exec(path);
    return match ? decodeURIComponent(match[1]) : undefined;
  } catch {
    return undefined;
  }
}

function bearerToken(req) {
  const value = header(req, "authorization");
  const match =
    /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(
      value || "",
    );
  if (!match || match[1].length > 8192)
    throw new RequestError("unauthenticated", "Please sign in.");
  return match[1];
}

function readStream(req) {
  return new Promise((resolve, reject) => {
    let bytes = 0;
    const chunks = [];
    const cleanup = () => {
      req.off("data", onData);
      req.off("end", onEnd);
      req.off("error", onError);
      req.off("aborted", onAborted);
    };
    const onError = () => {
      cleanup();
      reject(
        new RequestError("invalid-argument", "Unable to read the request."),
      );
    };
    const onAborted = () => onError();
    const onEnd = () => {
      cleanup();
      resolve(Buffer.concat(chunks, bytes).toString("utf8"));
    };
    const onData = (chunk) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      if (bytes > MAX_BODY_BYTES) {
        cleanup();
        req.resume();
        reject(
          new RequestError(
            "invalid-argument",
            "The request is too large.",
            413,
          ),
        );
      } else chunks.push(buffer);
    };
    req.on("error", onError);
    req.on("aborted", onAborted);
    req.on("end", onEnd);
    req.on("data", onData);
  });
}

function jsonObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function requestData(req) {
  const contentType = header(req, "content-type");
  if (
    !/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/i.test(
      contentType || "",
    )
  )
    throw new RequestError("invalid-argument", "Send a JSON request.", 415);
  const contentLength = header(req, "content-length");
  if (
    contentLength !== undefined &&
    (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_BODY_BYTES)
  )
    throw new RequestError(
      "invalid-argument",
      "The request is too large.",
      413,
    );
  let body = req.body;
  if (body === undefined) body = await readStream(req);
  if (Buffer.isBuffer(body)) body = body.toString("utf8");
  let serialized;
  try {
    serialized = typeof body === "string" ? body : JSON.stringify(body);
    if (Buffer.byteLength(serialized, "utf8") > MAX_BODY_BYTES)
      throw new RequestError(
        "invalid-argument",
        "The request is too large.",
        413,
      );
    body = JSON.parse(serialized);
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError("invalid-argument", "Send a valid JSON request.");
  }
  if (
    !jsonObject(body) ||
    Object.keys(body).length !== 1 ||
    !Object.hasOwn(body, "data") ||
    !jsonObject(body.data)
  )
    throw new RequestError(
      "invalid-argument",
      "Send a JSON object containing data.",
    );
  return body.data;
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

export function createVercelAccountHandler({
  getServices = loadAccountServices,
  env = process.env,
} = {}) {
  let pendingServices;
  const services = () => {
    if (!pendingServices)
      pendingServices = Promise.resolve()
        .then(() => getServices(env))
        .catch((error) => {
          pendingServices = undefined;
          throw error;
        });
    return pendingServices;
  };

  return async function accountHandler(req, res) {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("X-Content-Type-Options", "nosniff");
    let loaded;
    try {
      const name = operationName(req);
      if (!OPERATIONS.has(name))
        throw new RequestError("not-found", "Account operation not found.");
      if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        throw new RequestError(
          "invalid-argument",
          "Use POST for this operation.",
          405,
        );
      }
      checkOrigin(req, env);
      const token = PUBLIC_OPERATIONS.has(name) ? undefined : bearerToken(req);
      const data = await requestData(req);
      loaded = await services();
      let auth;
      if (token) {
        try {
          const decoded = await loaded.auth.verifyIdToken(token, true);
          if (typeof decoded.uid !== "string" || !decoded.uid)
            throw new Error();
          auth = { uid: decoded.uid, token: decoded };
        } catch {
          throw new RequestError("unauthenticated", "Please sign in again.");
        }
      }
      const result = await loaded.handlers[name]({
        data,
        auth,
        rawRequest: { ip: requestIp(req, env) },
      });
      sendJson(res, 200, { result });
    } catch (error) {
      const publicError =
        error instanceof RequestError ||
        (loaded?.AccountServiceError &&
          error instanceof loaded.AccountServiceError);
      const knownCode = publicError && Object.hasOwn(HTTP_STATUS, error.code);
      const code = knownCode ? error.code : "internal";
      const message = knownCode
        ? error.message
        : "Account services are temporarily unavailable. Please try again.";
      sendJson(res, knownCode ? error.httpStatus || HTTP_STATUS[code] : 500, {
        error: { status: code.replaceAll("-", "_").toUpperCase(), message },
      });
    }
  };
}
