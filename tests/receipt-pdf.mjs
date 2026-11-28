import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

// This builds PDFs from in-memory fixtures without signing in or writing data.
const output = ".verification/receipt-pdf";
mkdirSync(output, { recursive: true });
const server = spawn(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "--host",
    "127.0.0.1",
    "--port",
    "5176",
    "--strictPort",
  ],
  {
    stdio: "pipe",
    windowsHide: true,
  },
);
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      if ((await fetch("http://127.0.0.1:5176")).ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.ok(ready, "Receipt validation server started");
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage();
  await page.route("http://127.0.0.1:5176/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><html><body>Receipt fixture validation</body></html>",
    }),
  );
  await page.goto("http://127.0.0.1:5176/");
  const results = await page.evaluate(async () => {
    const source = await (await fetch("/src/lib.ts")).text();
    const sdkPath = source.match(/import\("([^"\n]*jspdf[^"\n]*)"\)/)?.[1];
    if (!sdkPath) throw new Error("Vite resolved the receipt PDF SDK");
    const { jsPDF } = await import(sdkPath);
    jsPDF.API.events.push([
      "initialized",
      function () {
        const pdf = this,
          records = [];
        pdf.receiptTestRecords = records;
        const originalText = pdf.text;
        pdf.text = function (value, x, y, options = {}) {
          const lines = Array.isArray(value) ? value : [value];
          const size = pdf.getFontSize(),
            lineHeight =
              ((size * 25.4) / 72) * (options.lineHeightFactor || 1.15);
          lines.forEach((line, index) => {
            const width = pdf.getTextWidth(String(line));
            records.push({
              type: "text",
              text: String(line),
              page: pdf.internal.getCurrentPageInfo().pageNumber,
              x:
                x -
                (options.align === "right"
                  ? width
                  : options.align === "center"
                    ? width / 2
                    : 0),
              y: y + index * lineHeight,
              width,
              size,
            });
          });
          return originalText.call(pdf, value, x, y, options);
        };
        const originalImage = pdf.addImage;
        pdf.addImage = function (image, format, x, y, width, height, ...rest) {
          records.push({
            type: "image",
            page: pdf.internal.getCurrentPageInfo().pageNumber,
            x,
            y,
            width,
            height,
          });
          return originalImage.call(
            pdf,
            image,
            format,
            x,
            y,
            width,
            height,
            ...rest,
          );
        };
      },
    ]);
    const { createReceiptPdf } = await import("/src/lib.ts");
    const settings = {
      id: "school",
      name: "ENC Academy",
      address: "Accra, Ghana",
      phone: "+233 24 123 4567",
      email: "office@example.org",
      whatsapp: "",
      hours: "",
      academicYear: "2031",
      tagline: "",
      faqs: [],
    };
    const payment = {
      id: "fixture-payment",
      studentId: "opaque-historical-record",
      amount: 250.75,
      totalFees: 12345.67,
      discount: 45.67,
      netFees: 12300,
      previousPaid: 234.5,
      balanceAfter: 11814.75,
      receiptNumber: "RCT-2026-001",
      date: "2026-01-15",
      method: "Mobile Money",
      reference: "MOMO-123456789",
      receivedBy: "Abena Mensah",
      notes: "Programme fee payment",
      createdAt: "2026-01-15T12:00:00Z",
      receiptStatus: "Not sent",
      sentAt: null,
      voided: false,
      studentSnapshot: {
        name: "Ama Akosua Owusu",
        indexNumber: "ENC/2026/001",
        programme: "wassce",
        year: "2026",
        phone: "",
        email: "ama.personal@example.org",
      },
    };
    const variants = [
      ["standard", payment, settings],
      [
        "legacy",
        {
          ...payment,
          studentSnapshot: {
            ...payment.studentSnapshot,
            indexNumber: undefined,
          },
        },
        settings,
      ],
      [
        "long",
        {
          ...payment,
          studentSnapshot: {
            ...payment.studentSnapshot,
            name: "Akosua Abena Mensah ".repeat(14),
          },
          reference: "REFERENCE1234567890".repeat(14),
          notes:
            "Long payment details preserved completely for the historical receipt. ".repeat(
              70,
            ) + "END_OF_DETAILS",
        },
        {
          ...settings,
          name: "W".repeat(100),
          address:
            "Long academy address with building and location details. ".repeat(
              12,
            ),
        },
      ],
      [
        "reversed",
        {
          ...payment,
          voided: true,
          voidReason:
            "Duplicate instalment corrected; original amounts are retained.",
        },
        settings,
      ],
    ];
    const result = [];
    for (const [name, fixture, school] of variants) {
      const before = JSON.stringify(fixture);
      const pdf = await createReceiptPdf(fixture, school, [
        { id: "wassce", name: "WASSCE Preparation" },
      ]);
      if (JSON.stringify(fixture) !== before)
        throw new Error("PDF creation mutated its historical payment snapshot");
      const raw = pdf.output();
      result.push({
        name,
        raw,
        records: pdf.receiptTestRecords,
        pages: pdf.getNumberOfPages(),
        width: pdf.internal.pageSize.getWidth(),
        height: pdf.internal.pageSize.getHeight(),
      });
    }
    return result;
  });
  for (const result of results) {
    assert.ok(
      Math.abs(result.width - 148) < 0.1 && Math.abs(result.height - 210) < 0.1,
      `${result.name} uses A5 portrait pages`,
    );
    assert.ok(result.raw.startsWith("%PDF"));
    assert.ok(
      result.raw.includes("/Subtype /Image"),
      `${result.name} embeds the academy logo`,
    );
    const text = result.records
      .filter((record) => record.type === "text")
      .map((record) => record.text)
      .join(" ");
    assert.ok(
      text.includes("FEES PAID ARE NOT REFUNDABLE"),
      `${result.name} receipt includes the non-refundable fees notice`,
    );
    for (const expected of [
      "ENC COLLEGE",
      "GHS 250.75",
      "GHS 12,345.67",
      "GHS 45.67",
      "GHS 234.50",
      "GHS 11,814.75",
      "2026",
      "RCT-2026-001",
    ])
      assert.ok(
        text.includes(expected),
        `${result.name} preserves snapshot value ${expected}`,
      );
    for (const record of result.records) {
      assert.ok(
        record.x >= -0.1 && record.x + record.width <= result.width + 0.1,
        `${result.name} ${record.type} stays inside page width: ${record.text || "logo"}`,
      );
      const top =
        record.type === "text"
          ? record.y - ((record.size * 25.4) / 72) * 0.85
          : record.y;
      const bottom =
        record.type === "text"
          ? record.y + ((record.size * 25.4) / 72) * 0.25
          : record.y + record.height;
      assert.ok(
        top >= 0 && bottom <= result.height,
        `${result.name} ${record.type} stays inside page height: ${record.text || "logo"}`,
      );
    }
    writeFileSync(
      `${output}/${result.name}.pdf`,
      Buffer.from(result.raw, "binary"),
    );
  }
  assert.equal(
    results.find((result) => result.name === "standard").pages,
    1,
    "An ordinary receipt with academy contacts fits one A5 page",
  );
  assert.ok(
    results
      .find((result) => result.name === "legacy")
      .records.some((record) => record.text === "opaque-historical-record"),
    "Older receipts preserve the original student record identifier",
  );
  assert.ok(
    results.find((result) => result.name === "long").pages > 1,
    "Long details use continuation pages",
  );
  assert.ok(
    results
      .find((result) => result.name === "long")
      .records.some((record) => record.text?.includes("END_OF_DETAILS")),
    "Long historical descriptions are complete",
  );
  assert.ok(
    results
      .find((result) => result.name === "reversed")
      .records.some((record) => record.text === "PAYMENT REVERSED"),
    "Reversed receipts are clearly identified",
  );
  console.log(
    "PASS: A5 receipt size, embedded academy mark, one-page standard layout, complete long details, historical amounts/index/year, reversal and page bounds.",
  );
} finally {
  await browser?.close();
  server.kill();
}
