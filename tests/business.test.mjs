import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateStudent,
  makePayment,
  makeOtherPayment,
  toCents,
  registrationEligible,
  validateStudent,
  rolePermissions,
} from "../src/business.ts";
const student = () =>
  calculateStudent({
    id: "ENC-2026-001",
    firstName: "Ama",
    middleName: "",
    lastName: "Owusu",
    phone: "+233 24 000 0000",
    email: "",
    programme: "wassce",
    year: "2026",
    totalFees: 1000,
    discount: 100,
    registrationStatus: "Pending",
    attending: false,
    paid: 0,
  });
const user = { id: "staff-1", name: "Abena Mensah", role: "Accountant" };
const payment = (s, amount) =>
  makePayment(
    s,
    { amount, method: "Mobile Money", date: "2026-01-01", reference: "TX-001" },
    user,
    "PAY-2026-001",
  );
test("half-payment threshold uses net fees after the discount", () => {
  assert.equal(registrationEligible(449.99, 900), false);
  assert.equal(registrationEligible(450, 900), true);
  assert.equal(registrationEligible(450.01, 900), true);
});
test("odd-pesewa totals require rounding the half payment up", () => {
  assert.equal(registrationEligible(5, 10.01), false);
  assert.equal(registrationEligible(5.01, 10.01), true);
  assert.equal(registrationEligible(0, 0), true);
});
test("multiple instalments maintain accurate balances to the pesewa", () => {
  let s = student();
  for (const amount of [100.01, 249.99, 200]) {
    const p = payment(s, amount);
    s = calculateStudent(s, toCents(s.paid) + toCents(p.amount));
    assert.equal(p.balanceAfter, s.balance);
  }
  assert.equal(s.paid, 550);
  assert.equal(s.balance, 350);
  assert.equal(s.paymentStatus, "Partially paid");
});
test("receipt snapshot stays unchanged after a later payment", () => {
  const s = student(),
    first = payment(s, 100);
  const updated = calculateStudent(s, toCents(first.amount));
  const second = payment(updated, 200);
  assert.equal(first.balanceAfter, 800);
  assert.equal(first.previousPaid, 0);
  assert.equal(second.previousPaid, 100);
  assert.equal(second.balanceAfter, 600);
  assert.equal(first.receiptStatus, "Not sent");
});
test("payment never registers the student or changes class participation", () => {
  const s = student(),
    p = payment(s, 900);
  const updated = calculateStudent(s, toCents(p.amount));
  assert.equal(updated.registrationStatus, "Pending");
  assert.equal(updated.attending, false);
  assert.equal(updated.paymentStatus, "Fully paid");
  assert.equal(p.receiptStatus, "Not sent");
});
test("overpayments, zero, negative and invalid amounts are rejected", () => {
  for (const amount of [900.01, 0, -1, NaN, Infinity])
    assert.throws(() => payment(student(), amount));
});
test("other income creates a standalone receipt without changing a student ledger", () => {
  const other = makeOtherPayment(
    {
      payerName: "Ama Owusu",
      purpose: "Extra classes",
      amount: "35.25",
      method: "Cash",
      date: "2026-01-01",
    },
    user,
    "OTHER-2026-001",
  );
  assert.equal(other.amount, 35.25);
  assert.equal(other.receiptNumber, "OFR-2026-001");
  assert.equal(other.receiptStatus, "Not sent");
  assert.equal(other.purpose, "Extra classes");
  assert.equal(student().paid, 0);
});
test("other income requires a valid payer, purpose, amount, payment method and date", () => {
  const valid = {
    payerName: "Ama Owusu",
    purpose: "Books",
    amount: 25,
    method: "Cash",
    date: "2026-01-01",
  };
  for (const patch of [
    { payerName: " " },
    { purpose: "" },
    { amount: 0 },
    { amount: -1 },
    { method: "Cryptocurrency" },
    { date: "not-a-date" },
    { payerEmail: "not-an-email" },
  ])
    assert.throws(() =>
      makeOtherPayment({ ...valid, ...patch }, user, "OTHER"),
    );
});
test("payment reversal returns the exact amount to the balance", () => {
  const s = student(),
    p = payment(s, 450.25);
  const paid = calculateStudent(s, toCents(p.amount)),
    reversed = calculateStudent(paid, toCents(paid.paid) - toCents(p.amount));
  assert.equal(reversed.balance, 900);
  assert.equal(reversed.paid, 0);
  assert.equal(p.balanceAfter, 449.75);
});
test("assigned fees cannot fall below payments already recorded", () => {
  assert.throws(() =>
    validateStudent({ ...student(), totalFees: 300, discount: 0 }, 350),
  );
  assert.throws(() => validateStudent({ ...student(), discount: 1001 }, 0));
});
test("registration staff cannot record payments or alter staff access", () => {
  assert.equal(
    rolePermissions["Registration Officer"].includes("payments"),
    false,
  );
  assert.equal(rolePermissions.Accountant.includes("students"), false);
});
test("class coordinators only have class-management permissions", () => {
  assert.deepEqual(rolePermissions["Class Coordinator"], [
    "classes",
    "classRoster",
  ]);
  assert.equal(rolePermissions.Administrator.includes("staff"), false);
  assert.equal(rolePermissions["Super Admin"].includes("staff"), true);
});
