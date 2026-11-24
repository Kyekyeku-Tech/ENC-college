import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "@playwright/test";

const root = fileURLToPath(new URL("../", import.meta.url));
const origin = "http://127.0.0.1:5178";
const output = new URL("../.verification/pwa/", import.meta.url);
mkdirSync(output, { recursive: true });
assert.ok(
  !readFileSync(new URL("../dist/sw.js", import.meta.url), "utf8").includes(
    "__PWA_REVISION__",
  ),
  "Run the production build before testing the PWA",
);
const browserProfile = mkdtempSync(
  fileURLToPath(new URL("edge-profile-", output)),
);

const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "preview",
    "--host",
    "127.0.0.1",
    "--port",
    "5178",
    "--strictPort",
  ],
  { cwd: root, windowsHide: true, stdio: "pipe" },
);
let serverOutput = "";
server.stdout.on("data", (chunk) => (serverOutput += chunk));
server.stderr.on("data", (chunk) => (serverOutput += chunk));
let browser;
const runtimeErrors = [];

async function newPage(context) {
  const page = await context.newPage();
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  page.setDefaultTimeout(15000);
  return page;
}

async function waitForApp(page, path = "/portal") {
  await page.goto(`${origin}${path}`, { waitUntil: "domcontentloaded" });
  await page
    .getByRole("complementary", { name: "Install Enc College" })
    .waitFor();
  if (path === "/portal") {
    await page
      .getByRole("heading", { name: "Sign in.", exact: true })
      .waitFor();
  }
}

async function checkLayout(page, label) {
  const layout = await page.evaluate(() => {
    const banner = document
      .querySelector(".install-app")
      .getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth > innerWidth,
      bannerLeft: banner.left,
      bannerRight: banner.right,
      viewportWidth: innerWidth,
    };
  });
  assert.equal(layout.overflow, false, `${label} has no horizontal overflow`);
  assert.ok(
    layout.bannerLeft >= 0,
    `${label} install control starts on screen`,
  );
  assert.ok(
    layout.bannerRight <= layout.viewportWidth,
    `${label} install control fits the screen`,
  );
}

async function screenshot(page, name) {
  await page.screenshot({
    path: fileURLToPath(new URL(`${name}.png`, output)),
    animations: "disabled",
  });
}

async function suppressNativePrompt(context) {
  // Deterministically exercise guidance browsers that cannot show a native prompt.
  await context.addInitScript(() => {
    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    });
  });
}

async function checkCaches(page) {
  const cached = await page.evaluate(async () => {
    const names = await caches.keys();
    const entries = [];
    for (const name of names) {
      for (const request of await (await caches.open(name)).keys()) {
        entries.push({ name, url: request.url });
      }
    }
    return { names, entries };
  });
  assert.equal(cached.names.length, 1, "Only the public offline cache exists");
  assert.match(cached.names[0], /^enc-college-offline-[a-f0-9]+$/);
  const paths = cached.entries.map(({ url }) => {
    const parsed = new URL(url);
    assert.equal(parsed.origin, origin, "Cached assets belong to this site");
    assert.equal(parsed.search, "", "Cached assets have no query parameters");
    assert.ok(
      parsed.pathname === "/offline.html" ||
        /^\/icons\/[a-z0-9-]+\.png$/.test(parsed.pathname),
      "App pages, code, account APIs and student data stay out of offline caches",
    );
    return parsed.pathname;
  });
  assert.deepEqual(paths.sort(), [
    "/icons/apple-touch-icon.png",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/icons/icon-maskable-512.png",
    "/offline.html",
  ]);
}

try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server.exitCode !== null) break;
    try {
      if ((await fetch(origin, { signal: AbortSignal.timeout(1000) })).ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.ok(ready, `PWA preview started: ${serverOutput}`);
  // A persistent profile avoids Chromium's incognito installation restriction.
  const context = await chromium.launchPersistentContext(browserProfile, {
    channel: "msedge",
    headless: true,
    viewport: { width: 1366, height: 900 },
    reducedMotion: "reduce",
  });
  browser = context.browser();
  await context.addInitScript(() => {
    window.__pwaNativePromptAvailable = false;
    window.__pwaPromptCalls = 0;
    window.addEventListener("beforeinstallprompt", (event) => {
      window.__pwaNativePromptAvailable = true;
      const nativePrompt = event.prompt.bind(event);
      event.prompt = () => {
        window.__pwaPromptCalls++;
        return nativePrompt();
      };
    });
  });
  const page = await newPage(context);
  await waitForApp(page);
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    if (!link) throw new Error("No manifest linked from the application");
    const response = await fetch(link.href);
    if (!response.ok) throw new Error("Manifest failed to load");
    return response.json();
  });
  assert.equal(manifest.name, "Enc College");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/admin");
  assert.equal(manifest.scope, "/");
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
  for (const icon of manifest.icons) {
    const dimensions = await page.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, icon.src);
    assert.equal(dimensions, icon.sizes, "Manifest icon dimensions match");
  }
  const appleSize = await page.evaluate(async () => {
    const icon = document.querySelector('link[rel="apple-touch-icon"]');
    if (!icon) throw new Error("Missing Apple touch icon");
    const image = new Image();
    image.src = icon.href;
    await image.decode();
    return `${image.naturalWidth}x${image.naturalHeight}`;
  });
  assert.equal(appleSize, "180x180");
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    if (!registration.active) throw new Error("No active service worker");
  });
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await checkCaches(page);

  const cdp = await context.newCDPSession(page);
  let installability = "not exposed by this browser";
  try {
    const result = await cdp.send("Page.getInstallabilityErrors");
    assert.deepEqual(
      result.installabilityErrors,
      [],
      "Browser installability checks pass",
    );
    installability = "passed Chromium installability checks";
  } catch (error) {
    if (
      !/wasn't found|not found|unknown method|not supported/i.test(
        error.message,
      )
    ) {
      throw error;
    }
  }

  await context.setOffline(true);
  await page.goto(`${origin}/portal`, { waitUntil: "domcontentloaded" });
  await page
    .getByRole("heading", { name: "Connect to open your portal" })
    .waitFor();
  const offlineIconLoaded = await page
    .getByRole("img", { name: "Enc College" })
    .evaluate((image) => image.complete && image.naturalWidth === 192);
  assert.equal(
    offlineIconLoaded,
    true,
    "Reconnect screen icon is available offline",
  );
  const offlineApiFailed = await page.evaluate(async () => {
    try {
      await fetch("/api/functions/studentSignIn", {
        method: "GET",
        cache: "no-store",
      });
      return false;
    } catch {
      return true;
    }
  });
  assert.equal(
    offlineApiFailed,
    true,
    "Account API requests cannot get an offline response",
  );
  await checkCaches(page);
  await screenshot(page, "offline-portal");
  await context.setOffline(false);
  await page.getByRole("link", { name: "Try again" }).click();
  await page
    .getByRole("complementary", { name: "Install Enc College" })
    .waitFor();
  await waitForApp(page, "/");
  await page
    .getByRole("main")
    .getByRole("button", { name: "Student portal", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Sign in.", exact: true })
    .waitFor();
  await waitForApp(page, "/");
  await page.locator(".floating-contact").waitFor();
  await checkLayout(page, "1366px desktop public site");
  await screenshot(page, "install-desktop");
  await checkCaches(page);

  const nativePromptAvailable = await page.evaluate(
    () => window.__pwaNativePromptAvailable,
  );
  if (!nativePromptAvailable) {
    await page.evaluate(() => {
      const event = new Event("beforeinstallprompt", { cancelable: true });
      event.prompt = async () => {
        window.__pwaPromptCalls++;
      };
      event.userChoice = Promise.resolve({
        outcome: "accepted",
        platform: "web",
      });
      window.dispatchEvent(event);
    });
  }
  await page
    .getByRole("complementary", { name: "Install Enc College" })
    .getByRole("button", { name: "Install app", exact: true })
    .click();
  await page.waitForFunction(() => window.__pwaPromptCalls === 1);
  if (!nativePromptAvailable) {
    await page.locator(".install-app").waitFor({ state: "detached" });
  }

  const desktopContext = await browser.newContext({
    viewport: { width: 1366, height: 900 },
    reducedMotion: "reduce",
  });
  await suppressNativePrompt(desktopContext);
  const desktop = await newPage(desktopContext);
  await waitForApp(desktop);
  await checkLayout(desktop, "1366px desktop portal");
  const installButton = desktop.getByRole("button", {
    name: "Install app",
    exact: true,
  });
  await installButton.click();
  const desktopHelp = desktop.getByRole("dialog", {
    name: "Install Enc College",
  });
  await desktopHelp.waitFor();
  assert.match(await desktopHelp.innerText(), /Chrome or Microsoft Edge/);
  assert.equal(
    await desktopHelp.evaluate((dialog) =>
      dialog.contains(document.activeElement),
    ),
    true,
    "Install guidance receives keyboard focus",
  );
  await screenshot(desktop, "install-desktop-guidance");
  await desktop.keyboard.press("Escape");
  await desktopHelp.waitFor({ state: "detached" });
  assert.equal(
    await installButton.evaluate((button) => button === document.activeElement),
    true,
  );

  const iosContext = await browser.newContext({
    ...devices["iPhone 13"],
    reducedMotion: "reduce",
  });
  await suppressNativePrompt(iosContext);
  const iphone = await newPage(iosContext);
  await waitForApp(iphone);
  for (const width of [320, 390]) {
    await iphone.setViewportSize({ width, height: 844 });
    await checkLayout(iphone, `${width}px iPhone portal`);
    await screenshot(iphone, `install-iphone-${width}`);
  }
  await waitForApp(iphone, "/");
  await iphone.locator(".floating-contact").waitFor();
  await checkLayout(iphone, "390px iPhone public site");
  const contact = await iphone.locator(".floating-contact").boundingBox();
  const invitation = await iphone.locator(".install-app").boundingBox();
  assert.ok(
    invitation.y + invitation.height <= contact.y,
    "Mobile invitation sits above the public contact button",
  );
  await screenshot(iphone, "install-public-390");
  await waitForApp(iphone);
  await iphone
    .getByRole("button", { name: "Install app", exact: true })
    .click();
  const iosHelp = iphone.getByRole("dialog", { name: "Install Enc College" });
  await iosHelp.waitFor();
  assert.match(await iosHelp.innerText(), /On iPhone or iPad/);
  assert.match(await iosHelp.innerText(), /Safari/);
  assert.match(await iosHelp.innerText(), /Share/);
  assert.match(await iosHelp.innerText(), /Add to Home Screen/);
  await screenshot(iphone, "install-iphone-guidance");
  await iosHelp
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await iphone
    .getByRole("button", { name: "Dismiss install invitation" })
    .click();
  await iphone.locator(".install-app-banner").waitFor({ state: "detached" });
  await iphone.locator(".install-app-shortcut").waitFor();
  await iphone.reload({ waitUntil: "load" });
  await iphone.locator(".install-app-shortcut").waitFor();
  assert.equal(await iphone.locator(".install-app-banner").count(), 0);
  await iphone.locator(".install-app-shortcut").click();
  await iosHelp.waitFor();
  await iphone.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await iphone.locator(".install-app").waitFor({ state: "detached" });
  await iosHelp.waitFor({ state: "detached" });

  const standaloneContext = await browser.newContext({
    ...devices["iPhone 13"],
  });
  await standaloneContext.addInitScript(() => {
    const nativeMatchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const media = nativeMatchMedia(query);
      if (query === "(display-mode: standalone)") {
        Object.defineProperty(media, "matches", { value: true });
      }
      return media;
    };
  });
  const standalone = await newPage(standaloneContext);
  await standalone.goto(`${origin}/portal`, { waitUntil: "domcontentloaded" });
  await standalone.waitForFunction(
    () => document.querySelector("#root")?.children.length > 0,
  );
  await standalone.waitForFunction(
    () => navigator.serviceWorker.controller !== null,
  );
  assert.equal(
    await standalone.locator(".install-app").count(),
    0,
    "Installed app hides installation controls",
  );
  await standalone.evaluate(() =>
    navigator.serviceWorker.dispatchEvent(new Event("controllerchange")),
  );
  const updateNotice = standalone.getByRole("status");
  await updateNotice.waitFor();
  await updateNotice.getByRole("button", { name: "Dismiss update notice" }).click();
  await updateNotice.waitFor({ state: "detached" });
  await standalone.evaluate(() =>
    navigator.serviceWorker.dispatchEvent(new Event("controllerchange")),
  );
  await updateNotice.waitFor();
  await Promise.all([
    standalone.waitForNavigation({ waitUntil: "load" }),
    updateNotice.getByRole("button", { name: "Refresh" }).click(),
  ]);
  await updateNotice.waitFor({ state: "detached" });

  const androidContext = await browser.newContext({ ...devices["Pixel 5"] });
  await suppressNativePrompt(androidContext);
  const android = await newPage(androidContext);
  await waitForApp(android);
  await android
    .getByRole("button", { name: "Install app", exact: true })
    .click();
  const androidHelp = android.getByRole("dialog", {
    name: "Install Enc College",
  });
  await androidHelp.waitFor();
  assert.match(await androidHelp.innerText(), /On Android/);
  assert.match(await androidHelp.innerText(), /Add to Home screen/);

  assert.deepEqual(runtimeErrors, [], "No browser runtime errors");
  console.log(
    `PASS: production manifest and icons; ${installability}; active controlling service worker; public-only offline cache; offline reconnect with icon; offline account API bypass; desktop and 320/390px layouts; desktop/iPhone/Android guidance; keyboard focus; session dismissal; standalone/appinstalled hiding; ${nativePromptAvailable ? "real browser prompt invoked" : "synthetic prompt click flow (headless browser emitted no native prompt)"}.`,
  );
} finally {
  await browser?.close();
  server.kill();
  const outputDirectory = resolve(fileURLToPath(output));
  const profileDirectory = resolve(browserProfile);
  assert.ok(
    profileDirectory.startsWith(`${outputDirectory}${sep}edge-profile-`),
  );
  rmSync(profileDirectory, {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 200,
  });
}
