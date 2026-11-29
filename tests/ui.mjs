import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import assert from "node:assert/strict";
const out = ".verification/ui";
mkdirSync(out, { recursive: true });

async function financeLayout(page, label) {
  await page
    .getByRole("heading", {
      name: "Every payment, accounted for.",
      exact: true,
    })
    .click();
  await page.screenshot({
    path: `${out}/finance-${label}.png`,
    fullPage: true,
    animations: "disabled",
  });
  const layout = await page.evaluate(() => {
    const visible = (el) => el.getBoundingClientRect().width > 0;
    return {
      overflow: document.documentElement.scrollWidth > innerWidth,
      cardBorders: [...document.querySelectorAll(".card, .stat-card")]
        .filter(visible)
        .map((el) => {
          const style = getComputedStyle(el);
          return {
            width: parseFloat(style.borderTopWidth),
            color: style.borderTopColor,
          };
        }),
      inputBorder: getComputedStyle(document.querySelector(".search-input"))
        .borderTopColor,
      amountSizes: [...document.querySelectorAll(".stat-value")]
        .filter(visible)
        .map((el) => parseFloat(getComputedStyle(el).fontSize)),
    };
  });
  assert.equal(
    layout.overflow,
    false,
    `${label} finance has no horizontal overflow`,
  );
  assert.ok(layout.cardBorders.length > 0);
  assert.ok(
    layout.cardBorders.every(
      ({ width, color }) => width === 1 && color === "rgb(36, 75, 110)",
    ),
    `${label} finance cards have thin deep-blue borders`,
  );
  assert.equal(
    layout.inputBorder,
    "rgb(36, 75, 110)",
    `${label} search input has a deep blue border`,
  );
  assert.equal(layout.amountSizes.length, 4);
  assert.ok(
    layout.amountSizes.every((size) => size <= 20),
    `${label} financial KPI amounts are compact`,
  );
}

async function receiptLayout(page, label) {
  const receipt = page.getByRole("dialog", {
    name: "Payment receipt",
    exact: true,
  });
  const logo = receipt.getByRole("img", {
    name: "ENC College logo",
    exact: true,
  });
  const loaded = await logo.evaluate((el) =>
    el.complete
      ? el.naturalWidth > 0
      : new Promise((resolve) => {
          el.addEventListener("load", () => resolve(el.naturalWidth > 0), {
            once: true,
          });
          el.addEventListener("error", () => resolve(false), { once: true });
        }),
  );
  assert.equal(loaded, true, "Receipt displays the academy logo");
  assert.equal(
    await receipt
      .locator('.receipt-paper[aria-label="A5 payment receipt"]')
      .count(),
    1,
  );
  assert.equal(
    await receipt
      .getByText("FEES PAID ARE NOT REFUNDABLE", { exact: true })
      .count(),
    1,
  );
  assert.ok(
    await receipt.evaluate((el) => el.scrollWidth <= el.clientWidth),
    `${label} receipt fits its dialog`,
  );
  await page.screenshot({
    path: `${out}/receipt-${label}.png`,
    animations: "disabled",
  });
  const close = receipt.getByRole("button", {
    name: "Close dialog",
    exact: true,
  });
  let closeBox = await close.boundingBox();
  assert.ok(
    closeBox.width >= 40 && closeBox.height >= 40,
    "Receipt close button is easy to tap",
  );
  if (label === "mobile") {
    await receipt.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    closeBox = await close.boundingBox();
    assert.ok(
      closeBox.y >= 0 &&
        closeBox.y + closeBox.height <= page.viewportSize().height,
      "Receipt close button stays accessible after scrolling",
    );
    await page.screenshot({
      path: `${out}/receipt-mobile-bottom.png`,
      animations: "disabled",
    });
    await receipt.evaluate((el) => {
      el.scrollTop = 0;
    });
  }
}

function verifyReceiptPdf(path) {
  const pdf = readFileSync(path).toString("latin1");
  assert.ok(pdf.startsWith("%PDF"));
  const sizes = [
    ...pdf.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g),
  ];
  assert.ok(sizes.length > 0, "Receipt PDF has a page size");
  for (const [, width, height] of sizes) {
    assert.ok(
      Math.abs(Number(width) - 420) < 1 && Math.abs(Number(height) - 595.3) < 1,
      "Receipt PDF pages are A5 portrait",
    );
  }
  assert.match(
    pdf,
    /\/Subtype\s*\/Image/,
    "Receipt PDF embeds the academy logo",
  );
  assert.ok(
    pdf.includes("FEES PAID ARE NOT REFUNDABLE"),
    "Receipt PDF includes the non-refundable fees notice",
  );
}

const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "--host",
    "127.0.0.1",
    "--port",
    "5174",
    "--strictPort",
  ],
  {
    env: { ...process.env, VITE_ENABLE_DEMO: "true" },
    stdio: "pipe",
    windowsHide: true,
  },
);
let browser;
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch("http://127.0.0.1:5174");
      if (r.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.ok(ready, "UI test server started");
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
  });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.hostname === "127.0.0.1" ? route.continue() : route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:5174/admin", {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("heading", { name: "Sign in.", exact: true }).waitFor();
  await page.getByLabel("Staff ID").fill("ENC-STAFF-001");
  assert.equal(await page.getByLabel("Staff ID").getAttribute("type"), "text");
  assert.equal(await page.getByLabel("Email address").count(), 0);
  await page.screenshot({ path: out + "/staff-login.png", fullPage: true });
  await page.getByRole("button", { name: "Try the staff demo" }).click();
  await page.getByRole("heading", { name: /Welcome back/ }).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Close navigation" }).count(),
    0,
  );
  await page
    .getByRole("button", { name: "Collapse navigation", exact: true })
    .click();
  assert.equal(await page.locator(".app-shell.sidebar-collapsed").count(), 1);
  await page
    .getByRole("button", { name: "Expand navigation", exact: true })
    .click();
  assert.equal(await page.locator(".app-shell.sidebar-collapsed").count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: "Open navigation", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Close navigation", exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Close navigation", exact: true })
    .click();
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.screenshot({ path: out + "/dashboard.png", fullPage: true });
  const reportFixture = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("enc-academy-demo-v1"));
    const programme =
      data.programmes.find((item) =>
        data.payments.some(
          (payment) =>
            !payment.voided && payment.studentSnapshot.programme === item.id,
        ),
      ) || data.programmes[0];
    return {
      programmeId: programme.id,
      collected: data.payments
        .filter(
          (payment) =>
            !payment.voided &&
            payment.studentSnapshot.programme === programme.id,
        )
        .reduce((sum, payment) => sum + payment.amount, 0),
      balance: data.students
        .filter((student) => student.programme === programme.id)
        .reduce((sum, student) => sum + student.balance, 0),
      payments: data.payments.filter(
        (payment) =>
          !payment.voided && payment.studentSnapshot.programme === programme.id,
      ).length,
    };
  });
  await page.goto("http://127.0.0.1:5174/admin/reports", {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByLabel("Reports programme filter")
    .selectOption(reportFixture.programmeId);
  const revenueStat = page
      .locator(".stat-card")
      .filter({ hasText: "Revenue collected" })
      .locator(".stat-value"),
    balanceStat = page
      .locator(".stat-card")
      .filter({ hasText: "Outstanding balances" })
      .locator(".stat-value");
  const formatGhs = (amount) =>
    `GH₵ ${amount.toLocaleString("en-GH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  assert.equal(
    await revenueStat.innerText(),
    formatGhs(reportFixture.collected),
  );
  assert.equal(await balanceStat.innerText(), formatGhs(reportFixture.balance));
  await page
    .getByRole("button", { name: "Payments received", exact: true })
    .click();
  assert.equal(
    await page.locator(".table-wrap tbody tr").count(),
    reportFixture.payments,
  );
  const platformStudentCount = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("enc-academy-demo-v1"));
    while (data.students.length < 35) {
      const index = data.students.length;
      data.students.push({
        ...data.students[0],
        id: `ui-capacity-${index}`,
        indexNumber: `ENC/UI/${index}`,
        firstName: "Capacity",
        lastName: `Test${index}`,
        attending: false,
      });
    }
    localStorage.setItem("enc-academy-demo-v1", JSON.stringify(data));
    return data.students.length;
  });
  await page.goto("http://127.0.0.1:5174/admin/classes", {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByRole("heading", { name: "Room to learn. Space to grow." })
    .waitFor();
  await page.getByRole("button", { name: "Create class", exact: true }).click();
  assert.match(
    await page.getByRole("heading", { name: /Enrol students/ }).innerText(),
    new RegExp(`0/${platformStudentCount}`),
  );
  await page.getByLabel("Class programme").selectOption("vacation");
  await page.getByLabel("Class or group name").fill("Vacation Morning Group");
  const programmeStudentCount = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("enc-academy-demo-v1")).students.filter(
        (student) => student.attending && student.programme === "vacation",
      ).length,
  );
  assert.ok(programmeStudentCount > 0);
  assert.equal(
    await page.locator(".enrolment-options input[type=checkbox]").count(),
    programmeStudentCount + 1,
  );
  await page.getByLabel("Lesson 1 subject").fill("UI Test Mathematics");
  await page.getByLabel("Lesson 1 time").fill("8:00 AM - 10:00 AM");
  await page.getByLabel("Lesson 1 teacher").fill("UI Test Teacher");
  await page.getByRole("button", { name: "Add lesson", exact: true }).click();
  await page.getByLabel("Lesson 2 day").selectOption("Monday");
  await page.getByLabel("Lesson 2 subject").fill("UI Test Physics");
  await page.getByLabel("Lesson 2 time").fill("10:00 AM - 12:00 PM");
  await page.getByLabel("Lesson 2 teacher").fill("UI Test Physics Teacher");
  const selectAllStudents = page.getByRole("checkbox", {
    name: /Select all eligible students/,
  });
  await selectAllStudents.check();
  assert.ok(
    await page
      .locator(".enrolment-options input[type=checkbox]")
      .evaluateAll((inputs) => inputs.slice(1).every((input) => input.checked)),
  );
  await page.getByRole("button", { name: "Save class", exact: true }).click();
  await page
    .getByRole("heading", { name: "Vacation Morning Group", exact: true })
    .waitFor();
  let state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("enc-academy-demo-v1")),
  );
  const weeklyClass = state.classes.find(
    (item) => item.name === "Vacation Morning Group",
  );
  assert.deepEqual(weeklyClass.weeklySchedule, [
    {
      day: "Monday",
      subject: "UI Test Mathematics",
      time: "8:00 AM - 10:00 AM",
      teacher: "UI Test Teacher",
    },
    {
      day: "Monday",
      subject: "UI Test Physics",
      time: "10:00 AM - 12:00 PM",
      teacher: "UI Test Physics Teacher",
    },
  ]);
  assert.equal(weeklyClass.programmeId, "vacation");
  assert.equal(weeklyClass.subject, "UI Test Mathematics, UI Test Physics");
  assert.equal(weeklyClass.teacher, "UI Test Teacher, UI Test Physics Teacher");
  assert.equal(weeklyClass.capacity, platformStudentCount);
  assert.equal(weeklyClass.studentIds.length, programmeStudentCount);
  assert.ok(
    weeklyClass.studentIds.every(
      (studentId) =>
        state.students.find((student) => student.id === studentId).programme ===
        "vacation",
    ),
  );
  assert.equal(weeklyClass.schedule.match(/Monday/g).length, 2);
  const vacationClassCard = page
    .locator(".class-card")
    .filter({ hasText: "Vacation Morning Group" });
  await vacationClassCard.getByText("Upcoming", { exact: true }).waitFor();
  await vacationClassCard.getByRole("button", { name: "Manage class" }).click();
  assert.equal(
    await page.getByLabel("Class programme").inputValue(),
    "vacation",
  );
  assert.equal(await page.getByLabel("Lesson 1 day").inputValue(), "Monday");
  assert.equal(await page.getByLabel("Lesson 2 day").inputValue(), "Monday");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.goto("http://127.0.0.1:5174/admin/classes", {
    waitUntil: "domcontentloaded",
  });
  assert.equal(
    await page
      .getByRole("heading", {
        name: "Student portal class registrations",
      })
      .count(),
    0,
  );
  const upcomingClassCard = page
    .locator(".class-card")
    .filter({ hasText: "Vacation Morning Group" });
  await upcomingClassCard.waitFor();
  await upcomingClassCard.getByText("Upcoming", { exact: true }).waitFor();
  await page.goto("http://127.0.0.1:5174/admin", {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("button", { name: "Register new student" }).click();
  await page.getByLabel("First name", { exact: false }).fill("Akosua");
  await page.getByLabel("Last name", { exact: false }).fill("Test");
  await page
    .getByLabel("Phone number", { exact: false })
    .fill("+233 24 123 4567");
  await page
    .getByLabel("Contact email (optional)")
    .fill("akosua.test@example.com");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: /WASSCE/ }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByText("English Language", { exact: true }).click();
  await page.getByText("Core Mathematics", { exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Amount paid now").fill("1500");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Save & record payment" }).click();
  await page
    .getByRole("heading", { name: "Akosua Test", exact: true })
    .waitFor();
  state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("enc-academy-demo-v1")),
  );
  let student = state.students.find((s) => s.lastName === "Test");
  assert.equal(student.balance, 1500);
  assert.equal(student.paid, 1500);
  assert.equal(student.registrationStatus, "Pending");
  assert.equal(student.attending, true);
  assert.match(student.indexNumber, /^ENC\/\d{4}\/\d{3,}$/);
  assert.match(student.email, /^akosua\.test\d*@enccollege\.site$/);
  assert.equal(student.contactEmail, "akosua.test@example.com");
  assert.ok(!student.id.includes("/"));
  await page
    .getByRole("button", { name: "Record payment", exact: true })
    .click();
  await page.getByLabel("Amount being paid").fill("100.25");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Record payment", exact: true })
    .click();
  await page.getByRole("dialog", { name: "Payment receipt" }).waitFor();
  await receiptLayout(page, "desktop");
  assert.ok(
    decodeURIComponent(
      await page
        .getByRole("dialog", { name: "Payment receipt" })
        .getByRole("link", { name: "WhatsApp" })
        .getAttribute("href"),
    ).includes("FEES PAID ARE NOT REFUNDABLE"),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await receiptLayout(page, "mobile");
  await page.setViewportSize({ width: 1440, height: 960 });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  const file = await download;
  await file.saveAs(out + "/receipt.pdf");
  verifyReceiptPdf(out + "/receipt.pdf");
  await page.getByRole("button", { name: "Mark as sent", exact: true }).click();
  await page
    .getByRole("button", { name: "Marked as sent", exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("enc-academy-demo-v1")),
  );
  student = state.students.find((s) => s.lastName === "Test");
  assert.equal(student.balance, 1399.75);
  const current = state.payments.find(
    (p) => p.studentId === student.id && p.amount === 100.25,
  );
  assert.equal(current.balanceAfter, 1399.75);
  assert.equal(current.receiptStatus, "Sent");
  await page
    .getByRole("button", { name: "Payments & fees", exact: true })
    .click();
  const perPage = page.getByLabel("Payments per page"),
    paymentRows = page.locator(".table-wrap table tbody tr"),
    paymentCount = await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("enc-academy-demo-v1")).payments.length,
    );
  assert.equal(await paymentRows.count(), Math.min(10, paymentCount));
  await perPage.selectOption("20");
  assert.equal(await paymentRows.count(), Math.min(20, paymentCount));
  await perPage.selectOption("50");
  assert.equal(await paymentRows.count(), paymentCount);
  await perPage.selectOption("10");
  await page.goto("http://127.0.0.1:5174/admin/receipts", {
    waitUntil: "domcontentloaded",
  });
  const receiptsPerPage = page.getByLabel("Receipts per page"),
    receiptRows = page.locator(".table-wrap table tbody tr");
  assert.equal(await receiptRows.count(), Math.min(10, paymentCount));
  await receiptsPerPage.selectOption("20");
  assert.equal(await receiptRows.count(), Math.min(20, paymentCount));
  await receiptsPerPage.selectOption("50");
  assert.equal(await receiptRows.count(), paymentCount);
  await page
    .getByRole("button", { name: "Other finances", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Record other payment", exact: true })
    .click();
  await page.getByLabel("Payer name").fill("Books Desk");
  await page.getByLabel("Payment purpose").fill("Books");
  await page.getByLabel("Amount received").fill("42.50");
  await page.getByLabel("Payer phone").fill("+233 24 555 1234");
  await page.getByLabel("Payer email").fill("books@example.com");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Record and prepare receipt", exact: true })
    .click();
  const otherReceipt = page.getByRole("dialog", {
    name: "Other payment receipt",
    exact: true,
  });
  await otherReceipt.waitFor();
  await otherReceipt
    .getByText("FEES PAID ARE NOT REFUNDABLE", { exact: true })
    .waitFor();
  assert.equal(
    await otherReceipt.getByText("OFR-", { exact: false }).count(),
    1,
  );
  assert.ok(
    decodeURIComponent(
      await otherReceipt
        .getByRole("link", { name: "WhatsApp" })
        .getAttribute("href"),
    ).includes("FEES PAID ARE NOT REFUNDABLE"),
  );
  assert.match(
    await otherReceipt
      .getByRole("link", { name: "WhatsApp" })
      .getAttribute("href"),
    /wa\.me\/233245551234/,
  );
  const otherDownload = page.waitForEvent("download");
  await otherReceipt
    .getByRole("button", { name: "Download PDF", exact: true })
    .click();
  const otherFile = await otherDownload;
  await otherFile.saveAs(out + "/other-receipt.pdf");
  verifyReceiptPdf(out + "/other-receipt.pdf");
  await otherReceipt.getByRole("button", { name: "Mark as sent" }).click();
  await otherReceipt
    .getByRole("button", { name: "Marked as sent", exact: true })
    .waitFor();
  await otherReceipt.getByRole("button", { name: "Close dialog" }).click();
  state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("enc-academy-demo-v1")),
  );
  assert.equal(state.otherPayments.length, 1);
  assert.equal(state.otherPayments[0].purpose, "Books");
  assert.equal(state.otherPayments[0].receiptStatus, "Sent");
  assert.equal(
    state.students.find((s) => s.id === student.id).balance,
    1399.75,
  );
  await page.goto("http://127.0.0.1:5174/admin/payments", {
    waitUntil: "domcontentloaded",
  });
  const paymentProgramme = await page.evaluate((studentId) => {
    const data = JSON.parse(localStorage.getItem("enc-academy-demo-v1"));
    return {
      id: data.students.find((item) => item.id === studentId).programme,
      expected: data.students
        .filter(
          (item) =>
            item.programme ===
            data.students.find((s) => s.id === studentId).programme,
        )
        .reduce((sum, item) => sum + item.netFees, 0),
      collected: data.payments
        .filter(
          (item) =>
            !item.voided &&
            item.studentSnapshot.programme ===
              data.students.find((s) => s.id === studentId).programme,
        )
        .reduce((sum, item) => sum + item.amount, 0),
      balance: data.students
        .filter(
          (item) =>
            item.programme ===
            data.students.find((s) => s.id === studentId).programme,
        )
        .reduce((sum, item) => sum + item.balance, 0),
    };
  }, student.id);
  const programmeFilter = page.getByLabel("Filter payments by programme");
  await programmeFilter.selectOption(paymentProgramme.id);
  const programmeStats = page.locator(".stat-card .stat-value");
  const displayedAmount = async (index) =>
    Number(
      (await programmeStats.nth(index).innerText()).replace(/[^\d.]/g, ""),
    );
  assert.equal(await displayedAmount(0), paymentProgramme.expected);
  assert.equal(await displayedAmount(1), paymentProgramme.collected);
  assert.equal(await displayedAmount(2), paymentProgramme.balance);
  await programmeFilter.selectOption("all");
  await financeLayout(page, "desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  await financeLayout(page, "mobile");
  await page.setViewportSize({ width: 1440, height: 960 });
  await page
    .getByLabel("Search student or transaction reference…")
    .fill("Akosua Test");
  await page
    .getByRole("button", { name: "Reverse " + current.id, exact: true })
    .click();
  await page
    .getByLabel("Reason for correction")
    .fill("Duplicate payment recorded during UI test");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Reverse payment", exact: true })
    .click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("enc-academy-demo-v1")),
  );
  assert.equal(state.students.find((s) => s.id === student.id).balance, 1500);
  assert.equal(state.payments.find((p) => p.id === current.id).amount, 100.25);
  await page.evaluate((studentId) => {
    const d = JSON.parse(localStorage.getItem("enc-academy-demo-v1"));
    const s = d.students.find((item) => item.id === studentId);
    s.paid = Math.ceil((s.totalFees - s.discount) / 2);
    s.balance = s.totalFees - s.discount - s.paid;
    localStorage.setItem("enc-academy-demo-v1", JSON.stringify(d));
  }, student.id);
  await page.goto(
    `http://127.0.0.1:5174/admin/students/${encodeURIComponent(student.id)}`,
    { waitUntil: "domcontentloaded" },
  );
  await page.getByRole("button", { name: "View student portal" }).click();
  await page
    .getByRole("button", { name: "Return to student record" })
    .waitFor();
  await page
    .getByRole("navigation", { name: "Student pages" })
    .getByRole("button", { name: "Registration", exact: true })
    .click();
  const previewSubjectOptions = page.locator(
    ".sp-subject-options input[type=checkbox]",
  );
  assert.ok((await previewSubjectOptions.count()) > 0);
  assert.equal(
    await previewSubjectOptions.evaluateAll((inputs) =>
      inputs.every((input) => input.disabled),
    ),
    true,
    "Admin preview cannot change portal subject selections",
  );
  assert.equal(
    await page
      .getByRole("button", { name: "Submit registration", exact: true })
      .isDisabled(),
    true,
    "Admin preview cannot submit student registration",
  );
  await page.getByRole("button", { name: "Return to student record" }).click();
  await page
    .getByRole("button", { name: "Edit profile", exact: true })
    .waitFor();
  state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("enc-academy-demo-v1")),
  );
  assert.ok(
    state.activities.some(
      (activity) =>
        activity.action === "Student portal preview accessed" &&
        activity.studentId === student.id,
    ),
    "Admin portal preview access is audited",
  );
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem("enc-academy-demo-v1"));
    d.users[0].role = "Class Coordinator";
    localStorage.setItem("enc-academy-demo-v1", JSON.stringify(d));
  });
  await page.goto("http://127.0.0.1:5174/admin", {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByRole("heading", { name: "Room to learn. Space to grow." })
    .waitFor();
  assert.equal(await page.locator(".global-search").count(), 0);
  assert.equal(
    await page
      .getByRole("navigation", { name: "Admin navigation" })
      .getByRole("button", { name: "Overview", exact: true })
      .count(),
    0,
  );
  assert.doesNotMatch(
    await page.locator("body").innerText(),
    /GH₵|fees collected|outstanding balance|payments & fees/i,
    "Class Coordinator sees no financial data",
  );
  await page
    .getByRole("navigation", { name: "Admin navigation" })
    .getByRole("button", { name: "Students", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Student names and status" })
    .waitFor();
  assert.match(
    await page.locator("body").innerText(),
    /PROGRAMME[\s\S]*REGISTRATION STATUS[\s\S]*CLASS PARTICIPATION/,
  );
  assert.doesNotMatch(
    await page.locator("body").innerText(),
    /GH₵|fees collected|outstanding balance/i,
  );
  await page.goto(
    `http://127.0.0.1:5174/admin/students/${encodeURIComponent(student.id)}`,
    { waitUntil: "domcontentloaded" },
  );
  await page.getByRole("heading", { name: "Page unavailable" }).waitFor();
  assert.equal(await page.locator(".profile-finances").count(), 0);
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem("enc-academy-demo-v1"));
    d.users[0].role = "Super Admin";
    localStorage.setItem("enc-academy-demo-v1", JSON.stringify(d));
  });
  await page.goto("http://127.0.0.1:5174/admin", {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("heading", { name: "Welcome back," }).waitFor();
  await page.goto("http://127.0.0.1:5174/enquire", {
    waitUntil: "domcontentloaded",
  });
  await page.getByLabel("Full name").fill("Samuel UI Enquiry");
  await page.getByLabel("Phone number").fill("+233 24 765 4321");
  await page.getByRole("button", { name: "Submit your enquiry" }).click();
  await page
    .getByRole("heading", { name: "We’ve received your enquiry." })
    .waitFor();
  await page.goto("http://127.0.0.1:5174/admin/enquiries", {
    waitUntil: "domcontentloaded",
  });
  await page
    .getByLabel("Search name, phone or enquiry reference…")
    .fill("Samuel UI");
  await page
    .getByRole("button", { name: "Close enquiry for Samuel UI Enquiry" })
    .click();
  await page.getByRole("table").getByText("Closed", { exact: true }).waitFor();
  state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("enc-academy-demo-v1")),
  );
  assert.equal(
    state.enquiries.find((e) => e.name === "Samuel UI Enquiry").status,
    "Closed",
  );
  await page.getByRole("button", { name: "View enquiry" }).click();
  await page.getByLabel("Enquiry status", { exact: true }).selectOption("New");
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("button", { name: "View enquiry" }).waitFor();
  await page.getByRole("button", { name: "View enquiry" }).click();
  await page.getByRole("button", { name: "Convert to student" }).click();
  await page.getByRole("button", { name: "Confirm conversion" }).click();
  await page
    .getByRole("heading", { name: "Samuel UI Enquiry", exact: true })
    .waitFor();
  // Move the test student's record to the first demo slot so the same account is tested.
  await page.evaluate((studentId) => {
    const d = JSON.parse(localStorage.getItem("enc-academy-demo-v1"));
    d.students.sort((a, b) =>
      a.id === studentId ? -1 : b.id === studentId ? 1 : 0,
    );
    d.students.find((item) => item.id === studentId).attending = true;
    d.classes.push({
      id: "ui-weekly-class",
      name: "UI Student Timetable",
      subject: "Core Mathematics",
      teacher: "UI Timetable Teacher",
      schedule: "Monday · Core Mathematics · 8:00 AM - 10:00 AM",
      weeklySchedule: [
        {
          day: "Monday",
          subject: "Core Mathematics",
          time: "8:00 AM - 10:00 AM",
          teacher: "UI Timetable Teacher",
        },
        {
          day: "Monday",
          subject: "English Language",
          time: "10:00 AM - 12:00 PM",
          teacher: "UI English Teacher",
        },
      ],
      capacity: 1,
      color: "blue",
      studentIds: [studentId],
      status: "Active",
      startDate: new Date().toISOString().slice(0, 10),
      endDate: "",
      attendance: {},
    });
    localStorage.setItem("enc-academy-demo-v1", JSON.stringify(d));
    localStorage.removeItem("enc-academy-demo-session");
  }, student.id);
  await page.goto("http://127.0.0.1:5174/portal", {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("button", { name: "Try the student demo" }).click();
  await page.getByRole("heading", { name: "AKOSUA.", exact: true }).waitFor();
  await page.getByText("Fees paid", { exact: true }).waitFor();
  await page.getByText("Balance", { exact: true }).waitFor();
  await page
    .getByRole("heading", { name: "Your shortcuts", exact: true })
    .waitFor();
  assert.equal(
    await page.locator(".sp-fee-overview .sp-progress-track").count(),
    0,
  );
  await page
    .locator(".sp-shortcuts")
    .getByRole("button", { name: /Fee statement/ })
    .waitFor();
  await page.screenshot({ path: out + "/student-portal.png", fullPage: true });
  const studentPages = page.getByRole("navigation", {
    name: "Student pages",
    exact: true,
  });
  await studentPages
    .getByRole("button", { name: "Registration", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Your programme registration", exact: true })
    .waitFor();
  assert.equal(
    await page
      .getByRole("progressbar", { name: "Programme fees paid", exact: true })
      .getAttribute("aria-valuenow"),
    "50",
  );
  await page
    .getByRole("button", { name: "Submit registration", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Your registration has been submitted." })
    .waitFor();
  state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("enc-academy-demo-v1")),
  );
  assert.equal(
    state.students.find((s) => s.id === student.id).portalRegistrationStatus,
    "Submitted",
  );
  assert.equal(
    state.students.find((s) => s.id === student.id).registrationStatus,
    "Pending",
  );
  await studentPages
    .getByRole("button", { name: "Fee statement", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Your fee statement", exact: true })
    .waitFor();
  await studentPages
    .getByRole("button", { name: "Receipts", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Your payment receipts", exact: true })
    .waitFor();
  await studentPages
    .getByRole("button", { name: "Timetable", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Your weekly timetable", exact: true })
    .waitFor();
  await page.getByRole("heading", { name: "Monday", exact: true }).waitFor();
  await page.getByText("Core Mathematics", { exact: true }).waitFor();
  await page.getByText("UI Timetable Teacher", { exact: true }).waitFor();
  assert.equal(await page.locator(".sp-timetable-session").count(), 2);
  assert.equal(await page.locator(".sp-week-day").count(), 7);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: out + "/student-mobile.png", fullPage: true });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    "Student mobile viewport has no horizontal overflow",
  );
  await page.getByRole("button", { name: "Open student menu" }).click();
  const studentMenu = page.getByRole("dialog", {
    name: "More from your portal",
    exact: true,
  });
  await studentMenu
    .getByRole("navigation", { name: "All student pages", exact: true })
    .getByRole("button", { name: "Home", exact: true })
    .click();
  await studentMenu.waitFor({ state: "hidden" });
  await page.getByRole("heading", { name: "AKOSUA.", exact: true }).waitFor();
  await page.evaluate((studentId) => {
    const data = JSON.parse(localStorage.getItem("enc-academy-demo-v1"));
    data.students.find((item) => item.id === studentId).programme = "vacation";
    localStorage.setItem("enc-academy-demo-v1", JSON.stringify(data));
    localStorage.removeItem("enc-academy-demo-session");
  }, student.id);
  await page.goto("http://127.0.0.1:5174/admin", {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("button", { name: "Try the staff demo" }).click();
  await page.goto("http://127.0.0.1:5174/admin/classes", {
    waitUntil: "domcontentloaded",
  });
  assert.equal(
    await page
      .getByRole("heading", {
        name: "Student portal class registrations",
      })
      .count(),
    0,
  );
  await page
    .locator(".class-card")
    .filter({ hasText: "UI Student Timetable" })
    .waitFor();
  await page
    .locator(".class-card")
    .filter({ hasText: "Vacation Morning Group" })
    .getByText("Upcoming", { exact: true })
    .waitFor();
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto(
    `http://127.0.0.1:5174/admin/students/${encodeURIComponent(student.id)}`,
    { waitUntil: "domcontentloaded" },
  );
  await page.getByRole("button", { name: "Registration", exact: true }).click();
  await page.getByText("Student portal submission", { exact: true }).waitFor();
  await page.getByText("Submitted", { exact: true }).waitFor();
  await page
    .getByRole("button", { name: "Approve portal submission", exact: true })
    .click();
  await page.getByText("Approved", { exact: true }).waitFor();
  state = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("enc-academy-demo-v1")),
  );
  assert.equal(
    state.students.find((s) => s.id === student.id).portalRegistrationStatus,
    "Approved",
  );
  assert.equal(
    state.students.find((s) => s.id === student.id).registrationStatus,
    "Pending",
  );
  assert.ok(
    state.activities.some(
      (item) =>
        item.studentId === student.id &&
        item.action === "Portal registration approved",
    ),
  );
  await page.goto("http://127.0.0.1:5174/admin/classes", {
    waitUntil: "domcontentloaded",
  });
  assert.equal(
    await page
      .getByRole("heading", {
        name: "Student portal class registrations",
      })
      .count(),
    0,
  );
  await page
    .locator(".class-card")
    .filter({ hasText: "Vacation Morning Group" })
    .getByText("Upcoming", { exact: true })
    .waitFor();
  await page.evaluate(() =>
    localStorage.removeItem("enc-academy-demo-session"),
  );
  await page.goto("http://127.0.0.1:5174/portal", {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("button", { name: "Try the student demo" }).click();
  await page.getByRole("button", { name: "Registration", exact: true }).click();
  await page
    .getByRole("heading", { name: "Your registration has been approved." })
    .waitFor();
  await page.goto("http://127.0.0.1:5174/", {
    waitUntil: "domcontentloaded",
  });
  await page.screenshot({ path: out + "/public-mobile.png", fullPage: true });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    "Public mobile viewport has no horizontal overflow",
  );
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.screenshot({ path: out + "/public-desktop.png", fullPage: true });
  assert.deepEqual(errors, [], "No browser runtime errors");
  console.log(
    "PASS: registration, generated student identity, instalments, A5 logo PDF receipts, desktop/mobile finance layouts, delivery, reversal, enquiry conversion, 50% student registration, named navigation and mobile menus. All records were isolated demo data.",
  );
} finally {
  await browser?.close();
  server.kill();
}
