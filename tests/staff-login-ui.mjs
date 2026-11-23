import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const baseOrigin = new URL(
  process.env.ENC_STAFF_LOGIN_URL || "http://localhost:5173",
).origin;
const browser = await chromium.launch({ channel: "msedge", headless: true });
mkdirSync(".verification/ui", { recursive: true });
const errors = [];

const fixtureStore = `
import { defaultSettings, defaultProgrammes } from '/src/defaults.ts';
export const DEMO_ENABLED = false;
const user = { id: 'fixture-staff', name: 'Safo Oppong', email: 'kyekyekutech@gmail.com', role: 'Super Admin', active: true, staffId: 'ENC-STAFF-001' };
const accountant = { id: 'fixture-accountant', name: 'Fixture Accountant', email: 'fixture.accountant@example.org', role: 'Accountant', active: true, staffId: 'ENC-STAFF-002' };
const otherAdmin = { id: 'fixture-other-admin', name: 'Fixture Additional Admin', email: 'fixture.admin@example.org', role: 'Super Admin', active: true, staffId: 'ENC-STAFF-003' };
const state = { students: [], payments: [], programmes: defaultProgrammes, classes: [], enquiries: [], activities: [], settings: defaultSettings, users: [user, accountant, otherAdmin], permissions: ['students','payments','receipts','programmes','classes','enquiries','reports','staff','settings'] };
let session;
export async function request(path, body) {
  if (path === '/session') { if (!session) throw new Error('Please sign in.'); return session; }
  if (path === '/login') {
    window.__staffLoginCalls.push({ kind: body.kind, identifier: body.identifier });
    if (body.kind !== 'staff' || body.identifier !== user.staffId || body.password !== 'FixturePassword7!' || window.__staffLoginError) throw new Error('Incorrect staff ID or password.');
    return session = { user, demo: false };
  }
  if (path === '/forgot-password') return {};
  if (path === '/password') {
    window.__passwordChangeCalls.push(body);
    if (body.currentPassword !== 'FixturePassword7!' || body.newPassword !== 'NewFixturePassword7!') throw new Error('Incorrect password change fixture.');
    return { ok: true };
  }
  if (path === '/state') return state;
  if (path === '/logout') { session = undefined; return {}; }
  if (path === '/public') return { settings: defaultSettings, programmes: defaultProgrammes, demoAvailable: false };
  throw new Error('Unexpected fixture API operation.');
}
`;

async function open(viewport, path = "/admin") {
  const context = await browser.newContext({
    viewport,
    reducedMotion: "reduce",
  });
  await context.addInitScript(() => {
    window.__staffLoginCalls = [];
    window.__staffLoginError = false;
    window.__passwordChangeCalls = [];
  });
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== baseOrigin || request.method() !== "GET") {
      await route.abort();
      return;
    }
    await route.continue();
  });
  await context.route(`${baseOrigin}/src/store.ts*`, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: fixtureStore,
    }),
  );
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(new URL(path, baseOrigin).href);
  await page.getByRole("heading", { name: "Sign in.", exact: true }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

async function verifyEye(page) {
  const input = page.locator(".password-input input");
  for (const type of ["password", "text", "password"]) {
    if (type === "text")
      await page
        .getByRole("button", { name: "Show password", exact: true })
        .click();
    else if (
      await page
        .getByRole("button", { name: "Hide password", exact: true })
        .count()
    )
      await page
        .getByRole("button", { name: "Hide password", exact: true })
        .click();
    assert.equal(await input.getAttribute("type"), type);
    const inputBox = await input.boundingBox();
    const eyeBox = await page
      .locator(".password-input button svg")
      .boundingBox();
    assert.ok(
      Math.abs(
        inputBox.y + inputBox.height / 2 - eyeBox.y - eyeBox.height / 2,
      ) <= 1,
    );
  }
}

const passwordInput = (page) => page.locator(".password-input input");
const portalTab = (page, name) =>
  page.getByRole("tab", { name: `${name} portal`, exact: true });

async function verifyTabs(page, selected) {
  assert.equal(await page.getByRole("tab").count(), 2);
  for (const name of ["Student", "Staff"]) {
    const tab = portalTab(page, name);
    assert.equal(await tab.isVisible(), true, `${name} tab is visible`);
    assert.equal(
      await tab.getAttribute("aria-selected"),
      String(name === selected),
      `${selected} portal is selected`,
    );
  }
}

async function verifyNoOverflow(page, label) {
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    `${label} has no horizontal overflow`,
  );
}

async function verifyClearedCredentials(page, label) {
  assert.equal(await page.getByLabel(label).inputValue(), "");
  assert.equal(await passwordInput(page).inputValue(), "");
  assert.equal(await passwordInput(page).getAttribute("type"), "password");
  assert.equal(
    await page
      .getByRole("button", { name: "Show password", exact: true })
      .count(),
    1,
  );
}

try {
  for (const viewport of [
    { width: 1366, height: 600 },
    { width: 1440, height: 700 },
    { width: 721, height: 800 },
  ]) {
    const { context, page } = await open(viewport);
    const staffId = page.getByLabel("Staff ID");
    const signIn = page.getByRole("button", { name: "Sign in", exact: true });
    await staffId.waitFor();
    assert.equal(await staffId.getAttribute("type"), "text");
    assert.equal(await page.getByLabel("Email address").count(), 0);
    await verifyTabs(page, "Staff");
    await staffId.fill("invalid staff");
    assert.equal(
      await staffId.evaluate((el) => el.validity.patternMismatch),
      true,
    );
    await page.locator(".password-input input").fill("FixturePassword7!");
    await signIn.click();
    assert.equal(await page.evaluate(() => window.__staffLoginCalls.length), 0);
    await staffId.fill("staff@example.org");
    assert.equal(
      await staffId.evaluate((el) => el.validity.patternMismatch),
      true,
      "Email cannot be used as a staff login ID",
    );
    await staffId.fill("ENC-STAFF-001");
    await verifyEye(page);
    const buttonBox = await signIn.boundingBox();
    assert.ok(
      buttonBox.y >= 0 && buttonBox.y + buttonBox.height <= viewport.height,
      "Sign in button stays in the initial viewport",
    );
    await page.evaluate(() => {
      window.__staffLoginError = true;
    });
    await signIn.click();
    await page
      .getByRole("alert")
      .filter({ hasText: "Incorrect staff ID or password." })
      .waitFor();
    assert.equal(await staffId.inputValue(), "ENC-STAFF-001");
    await page.evaluate(() => {
      window.__staffLoginError = false;
    });
    await signIn.click();
    await page.waitForURL("**/admin");
    await page.getByRole("heading", { name: /Welcome back, Safo/ }).waitFor();
    await page
      .getByRole("button", {
        name: "Dismiss install invitation",
        exact: true,
      })
      .waitFor();
    await page.locator(".sidebar-user").click();
    await page.getByRole("dialog", { name: "Your staff account" }).waitFor();
    assert.ok(
      await page
        .getByText("kyekyekutech@gmail.com", { exact: true })
        .isVisible(),
      "Authenticated profile keeps the verified Firebase email",
    );
    if (viewport.width === 1366) {
      const profileDialog = page.getByRole("dialog", {
        name: "Your staff account",
      });
      await profileDialog
        .getByRole("button", { name: "Change password", exact: true })
        .click();
      await profileDialog
        .getByLabel("Current password")
        .fill("FixturePassword7!");
      await profileDialog
        .getByLabel("New password")
        .fill("NewFixturePassword7!");
      await profileDialog
        .getByLabel("Confirm new password")
        .fill("NewFixturePassword7!");
      await profileDialog
        .getByRole("button", { name: "Change password", exact: true })
        .click();
      await profileDialog.waitFor({ state: "hidden" });
      assert.deepEqual(
        await page.evaluate(() => window.__passwordChangeCalls),
        [
          {
            currentPassword: "FixturePassword7!",
            newPassword: "NewFixturePassword7!",
          },
        ],
      );
      await page
        .getByRole("dialog", { name: "Your staff account" })
        .getByRole("button", { name: "Close", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Staff & users", exact: true })
        .click();
      await page.waitForURL("**/admin/staff");
      const team = page.getByRole("table").filter({
        has: page.getByRole("columnheader", { name: "STAFF ID", exact: true }),
      });
      await team.getByText("ENC-STAFF-002", { exact: true }).waitFor();
      assert.equal(await team.locator("tbody tr").count(), 2);
      for (const protectedDetail of [
        "Safo Oppong",
        "kyekyekutech@gmail.com",
        "ENC-STAFF-001",
      ]) {
        assert.equal(
          await team.getByText(protectedDetail, { exact: true }).count(),
          0,
          "The protected system administrator is omitted from the team table",
        );
      }
      assert.ok(
        await team.getByText("Fixture Accountant", { exact: true }).isVisible(),
      );
      const additionalAdmin = team.getByRole("row").filter({
        hasText: "ENC-STAFF-003",
      });
      assert.ok(
        await additionalAdmin
          .getByText("Fixture Additional Admin", { exact: true })
          .isVisible(),
      );
      assert.ok(
        await additionalAdmin
          .getByText("Super Admin", { exact: true })
          .isVisible(),
        "Other Super Admin accounts remain in the team table",
      );
      await page.getByRole("button", { name: "Open staff profile" }).click();
      const ownProfile = page.getByRole("dialog", {
        name: "Your staff account",
      });
      await ownProfile.waitFor();
      for (const ownDetail of [
        "Safo Oppong",
        "kyekyekutech@gmail.com",
        "Super Admin",
      ]) {
        assert.ok(
          await ownProfile.getByText(ownDetail, { exact: true }).isVisible(),
          "Concealing the system admin row preserves the signed-in profile and role",
        );
      }
      console.log(
        "PASS staff table hides only the protected system admin while retaining other staff and the signed-in Super Admin profile.",
      );
    }
    assert.deepEqual(await page.evaluate(() => window.__staffLoginCalls), [
      { kind: "staff", identifier: "ENC-STAFF-001" },
      { kind: "staff", identifier: "ENC-STAFF-001" },
    ]);
    console.log(
      `PASS ${viewport.width}x${viewport.height}: staff ID validation, eye alignment, error and mocked verified-email session.`,
    );
    await context.close();
  }
  for (const viewport of [
    { width: 375, height: 667 },
    { width: 320, height: 568 },
    { width: 720, height: 800 },
  ]) {
    for (const path of ["/admin", "/portal"]) {
      const { context, page } = await open(viewport, path);
      const selected = path === "/admin" ? "Staff" : "Student";
      const identifierLabel =
        selected === "Staff" ? "Staff ID" : "Index number";
      await page.getByLabel(identifierLabel).waitFor();
      await verifyTabs(page, selected);
      assert.equal(
        await page
          .getByLabel(selected === "Staff" ? "Index number" : "Staff ID")
          .count(),
        0,
      );
      assert.equal(await page.getByLabel("Email address").count(), 0);
      await verifyEye(page);
      await verifyNoOverflow(page, `${path} at ${viewport.width}px`);
      assert.equal(
        await page.evaluate(() => window.__staffLoginCalls.length),
        0,
      );

      if (selected === "Student") {
        await portalTab(page, "Staff").click();
        await page.getByLabel("Staff ID").waitFor();
      }
      await verifyTabs(page, "Staff");
      await page.getByLabel("Staff ID").fill("ENC-STAFF-001");
      await passwordInput(page).fill("FixturePassword7!");
      await verifyNoOverflow(page, `Staff sign-in at ${viewport.width}px`);
      const signIn = page.getByRole("button", { name: "Sign in", exact: true });
      await signIn.scrollIntoViewIfNeeded();
      const box = await signIn.boundingBox();
      assert.ok(
        box.y >= 0 && box.y + box.height <= viewport.height,
        "Mobile staff sign-in button is reachable",
      );
      await signIn.click();
      await page.waitForURL("**/admin");
      await page.getByRole("heading", { name: /Welcome back, Safo/ }).waitFor();
      assert.deepEqual(await page.evaluate(() => window.__staffLoginCalls), [
        { kind: "staff", identifier: "ENC-STAFF-001" },
      ]);
      await verifyNoOverflow(page, `Staff workspace at ${viewport.width}px`);
      console.log(
        `PASS ${viewport.width}x${viewport.height} ${path}: correct default portal, visible tabs and successful mocked staff sign-in.`,
      );
      await context.close();
    }
  }
  {
    const { context, page } = await open({ width: 1366, height: 600 });
    await page.getByLabel("Staff ID").fill("ENC-STAFF-001");
    await page.locator(".password-input input").fill("FixturePassword7!");
    await page
      .getByRole("button", { name: "Show password", exact: true })
      .click();
    for (const viewport of [
      { width: 375, height: 667 },
      { width: 1366, height: 600 },
    ]) {
      await page.setViewportSize(viewport);
      await verifyTabs(page, "Staff");
      assert.equal(
        await page.getByLabel("Staff ID").inputValue(),
        "ENC-STAFF-001",
      );
      assert.equal(await passwordInput(page).inputValue(), "FixturePassword7!");
      assert.equal(await passwordInput(page).getAttribute("type"), "text");
      await verifyNoOverflow(page, `Resized staff form at ${viewport.width}px`);
    }

    await page.setViewportSize({ width: 375, height: 667 });
    await portalTab(page, "Student").click();
    await verifyTabs(page, "Student");
    await verifyClearedCredentials(page, "Index number");
    await page.getByLabel("Index number").fill("ENC/2026/001");
    await passwordInput(page).fill("FixtureStudentPassword7!");
    await page
      .getByRole("button", { name: "Show password", exact: true })
      .click();
    await portalTab(page, "Staff").click();
    await verifyTabs(page, "Staff");
    await verifyClearedCredentials(page, "Staff ID");

    await page.getByRole("button", { name: "Forgot password?" }).click();
    await page.getByLabel("Staff email address").fill("fixture@example.org");
    await page.getByRole("button", { name: "Send reset link" }).click();
    await page
      .getByText("If an account exists, a password reset link has been sent.")
      .waitFor();
    await portalTab(page, "Student").click();
    await page
      .getByRole("heading", { name: "Sign in.", exact: true })
      .waitFor();
    await verifyClearedCredentials(page, "Index number");
    await portalTab(page, "Staff").click();
    await page.getByRole("button", { name: "Forgot password?" }).click();
    assert.equal(await page.getByLabel("Staff email address").inputValue(), "");
    assert.equal(
      await page
        .getByText("If an account exists, a password reset link has been sent.")
        .count(),
      0,
      "Switching portals clears the previous reset confirmation",
    );
    await page.getByRole("button", { name: "Back to sign in" }).click();
    assert.equal(await page.evaluate(() => window.__staffLoginCalls.length), 0);
    await page.screenshot({
      path: ".verification/ui/staff-id-login.png",
      fullPage: true,
    });
    await context.close();
  }
  assert.deepEqual(errors, [], "No runtime errors");
  console.log(
    "PASS resizing retains the chosen portal and credentials; switching portals clears credentials, visibility and recovery state. All authentication and reset requests were fixtures.",
  );
} finally {
  await browser.close();
}
