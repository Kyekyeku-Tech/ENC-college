import type { Student, Payment, OtherPayment, User } from "./types";
export const toCents = (n: number) => Math.round(Number(n) * 100);
export const fromCents = (n: number) => n / 100;
export const registrationEligible = (paid: number, netFees: number) =>
  toCents(paid) >= Math.ceil(toCents(netFees) / 2);
export function validateMoney(value: unknown, label: string) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 10000000)
    throw new Error(`${label} must be a valid amount.`);
  return fromCents(toCents(n));
}
export function calculateStudent<T extends Record<string, any>>(
  s: T,
  paidCents?: number,
): T & Student {
  const paid = paidCents ?? toCents(s.paid || 0),
    net = toCents(s.totalFees) - toCents(s.discount || 0);
  return {
    ...s,
    netFees: fromCents(net),
    paid: fromCents(paid),
    balance: fromCents(net - paid),
    paymentStatus:
      paid === 0 ? "Unpaid" : paid >= net ? "Fully paid" : "Partially paid",
  } as T & Student;
}
export function validateStudent(s: Record<string, any>, paid = 0) {
  if (!s.firstName?.trim() || !s.lastName?.trim() || !s.phone?.trim())
    throw new Error("First name, last name and phone number are required.");
  if (
    !["Registered", "Pending", "Not registered"].includes(s.registrationStatus)
  )
    throw new Error("Choose a registration status.");
  validateMoney(s.totalFees, "Total fees");
  validateMoney(s.discount || 0, "Discount");
  if (toCents(s.discount || 0) > toCents(s.totalFees))
    throw new Error("Discount cannot exceed the total fees.");
  if (toCents(s.totalFees) - toCents(s.discount || 0) < toCents(paid))
    throw new Error("Fees cannot be reduced below payments already received.");
  if (s.email && !/^\S+@\S+\.\S+$/.test(s.email))
    throw new Error("Enter a valid email address.");
}
export function makePayment(
  s: Student,
  b: Record<string, any>,
  user: User,
  id: string,
): Payment {
  const amount = validateMoney(b.amount, "Payment");
  if (amount <= 0) throw new Error("Payment must be greater than zero.");
  if (toCents(amount) > toCents(s.balance))
    throw new Error("Payment cannot exceed the outstanding balance.");
  if (!["Cash", "Mobile Money", "Bank Transfer", "Other"].includes(b.method))
    throw new Error("Choose a payment method.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date) || Number.isNaN(Date.parse(b.date)))
    throw new Error("Enter a valid payment date.");
  if (b.date > new Date().toISOString().slice(0, 10))
    throw new Error("Payment date cannot be in the future.");
  return {
    id,
    studentId: s.id,
    amount,
    method: b.method,
    reference: b.reference || "",
    date: b.date,
    notes: b.notes || "",
    receivedBy: user.name,
    createdAt: new Date().toISOString(),
    previousPaid: s.paid,
    balanceAfter: fromCents(toCents(s.balance) - toCents(amount)),
    netFees: s.netFees,
    totalFees: s.totalFees,
    discount: s.discount || 0,
    receiptNumber: id.replace("PAY-", "RCT-"),
    receiptStatus: "Not sent",
    sentAt: null,
    voided: false,
    studentSnapshot: {
      name: [s.firstName, s.middleName, s.lastName].filter(Boolean).join(" "),
      indexNumber: s.indexNumber || s.id,
      programme: s.programme,
      year: s.year,
      phone: s.phone,
      email:
        s.contactEmail ||
        (s.email?.toLowerCase().endsWith("@enccollege.site") ||
        s.email?.toLowerCase().endsWith("@encacademy.org")
          ? ""
          : s.email || ""),
    },
  };
}
export function makeOtherPayment(
  b: Record<string, any>,
  user: User,
  id: string,
): OtherPayment {
  const payerName = String(b.payerName || "").trim();
  const purpose = String(b.purpose || "").trim();
  const payerPhone = String(b.payerPhone || "").trim();
  const payerEmail = String(b.payerEmail || "").trim();
  const reference = String(b.reference || "").trim();
  const amount = validateMoney(b.amount, "Payment");
  if (!payerName || payerName.length > 150)
    throw new Error("Enter a payer name (up to 150 characters).");
  if (!purpose || purpose.length > 300)
    throw new Error("Enter a payment purpose (up to 300 characters).");
  if (amount <= 0) throw new Error("Payment must be greater than zero.");
  if (!["Cash", "Mobile Money", "Bank Transfer", "Other"].includes(b.method))
    throw new Error("Choose a payment method.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date) || Number.isNaN(Date.parse(b.date)))
    throw new Error("Enter a valid payment date.");
  if (b.date > new Date().toISOString().slice(0, 10))
    throw new Error("Payment date cannot be in the future.");
  if (payerPhone.length > 30)
    throw new Error("Payer phone number must be 30 characters or fewer.");
  if (payerEmail && !/^\S+@\S+\.\S+$/.test(payerEmail))
    throw new Error("Enter a valid payer email address.");
  if (payerEmail.length > 200)
    throw new Error("Payer email address must be 200 characters or fewer.");
  if (reference.length > 100)
    throw new Error("Payment reference must be 100 characters or fewer.");
  return {
    id,
    amount,
    payerName,
    payerPhone,
    payerEmail,
    purpose,
    method: b.method,
    reference,
    date: b.date,
    receivedBy: user.name,
    createdAt: new Date().toISOString(),
    receiptNumber: id.replace(/^OTHER-/, "OFR-"),
    receiptStatus: "Not sent",
    sentAt: null,
  };
}
export const rolePermissions: Record<string, string[]> = {
  "Super Admin": [
    "students",
    "payments",
    "receipts",
    "programmes",
    "classes",
    "enquiries",
    "reports",
    "staff",
    "settings",
  ],
  Administrator: [
    "students",
    "payments",
    "receipts",
    "programmes",
    "classes",
    "enquiries",
    "reports",
    "settings",
  ],
  Accountant: ["payments", "receipts", "reports"],
  "Registration Officer": ["students", "enquiries"],
  "Class Coordinator": ["classes", "classRoster"],
};
export const enquiryStatuses = [
  "New",
  "Contacted",
  "Interested",
  "Follow-up required",
  "Converted to student",
  "Not interested",
  "Closed",
];
