import { before, after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from "@firebase/rules-unit-testing";
import {
  doc,
  setDoc,
  getDoc,
  updateDoc,
  writeBatch,
  runTransaction,
  serverTimestamp,
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { deleteField } from "firebase/firestore";
let env;
const student = (id, paidCents = 0) => ({
  id,
  firstName: "Ama",
  middleName: "",
  lastName: "Owusu",
  phone: "+233 24 000 0000",
  email: "ama@example.com",
  programme: "wassce",
  year: "2026",
  registrationStatus: "Pending",
  attending: false,
  subjects: ["English Language"],
  totalFees: 1000,
  discount: 0,
  registrationFee: 1000,
  classFee: 0,
  netFees: 1000,
  netFeesCents: 100000,
  paidCents,
  createdAt: "2026-01-01T00:00:00Z",
  auditId: "seed",
});
before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-enc-academy",
    firestore: {
      rules: readFileSync("firestore.rules", "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
});
after(async () => {
  await env?.cleanup();
});
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const [kind, id, data] of [
      [
        "staff",
        "admin",
        { name: "Abena Mensah", role: "Super Admin", active: true },
      ],
      [
        "staff",
        "accountant",
        { name: "Kofi Osei", role: "Accountant", active: true },
      ],
      [
        "staff",
        "registrar",
        { name: "Esi Adjei", role: "Registration Officer", active: true },
      ],
      [
        "staff",
        "coordinator",
        { name: "Yaw Boateng", role: "Class Coordinator", active: true },
      ],
      [
        "staff",
        "disabled",
        { name: "Inactive", role: "Super Admin", active: false },
      ],
      [
        "accounts",
        "student-low",
        { kind: "student", active: true, studentId: "ENC-LOW" },
      ],
      [
        "accounts",
        "student-half",
        { kind: "student", active: true, studentId: "ENC-HALF" },
      ],
      [
        "programmes",
        "wassce",
        {
          id: "wassce",
          name: "WASSCE",
          active: true,
          subjects: ["English Language", "Core Mathematics"],
          registrationFee: 1000,
          classFee: 0,
        },
      ],
      ["students", "ENC-LOW", student("ENC-LOW", 49999)],
      ["students", "ENC-HALF", student("ENC-HALF", 50000)],
      ["students", "ENC-NEW", student("ENC-NEW", 0)],
      ["settings", "school", { name: "ENC Academy", faqs: [] }],
    ])
      await setDoc(doc(db, kind, id), data);
  });
});
const authed = (uid) => env.authenticatedContext(uid).firestore();
function audit(batch, db, id, uid, studentId, action = "Payment received") {
  batch.set(doc(db, "activities", id), {
    id,
    userId: uid,
    studentId,
    by: "Staff",
    action,
    detail: "Test action",
    at: new Date().toISOString(),
    loggedAt: serverTimestamp(),
  });
}
function financeAudit(batch, db, id, uid, action, detail) {
  batch.set(doc(db, "activities", id), {
    id,
    userId: uid,
    by: "Staff",
    action,
    detail,
    at: new Date().toISOString(),
    loggedAt: serverTimestamp(),
  });
}
async function createOtherPayment(db, uid, id = "other-income-test") {
  const batch = writeBatch(db),
    auditId = `audit-${id}`;
  batch.set(doc(db, "otherPayments", id), {
    id,
    amount: 35.25,
    amountCents: 3525,
    payerName: "Ama Owusu",
    payerPhone: "",
    payerEmail: "",
    purpose: "Extra classes",
    method: "Cash",
    reference: "",
    date: "2026-01-01",
    receivedBy: "Staff",
    receivedById: uid,
    createdAt: new Date().toISOString(),
    receiptNumber: "OFR-2026-001",
    receiptStatus: "Not sent",
    sentAt: null,
    auditId,
  });
  financeAudit(
    batch,
    db,
    auditId,
    uid,
    "Other income recorded",
    "Extra classes",
  );
  return batch.commit();
}
async function pay(db, uid, studentId, pid, amountCents) {
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(doc(db, "students", studentId)),
      s = snap.data(),
      after = s.paidCents + amountCents,
      auditId = "audit-" + pid;
    tx.set(doc(db, "payments", pid), {
      id: pid,
      studentId,
      amount: amountCents / 100,
      amountCents,
      receivedById: uid,
      receivedBy: "Staff",
      method: "Cash",
      date: "2026-01-01",
      voided: false,
      receiptStatus: "Not sent",
      receiptNumber: pid.replace("PAY", "RCT"),
      previousPaid: s.paidCents / 100,
      balanceAfter: (s.netFeesCents - after) / 100,
      netFees: s.netFeesCents / 100,
      totalFees: s.totalFees,
      discount: s.discount,
      auditId,
    });
    tx.update(doc(db, "students", studentId), {
      paidCents: after,
      lastPaymentId: pid,
      auditId,
    });
    audit(tx, db, auditId, uid, studentId);
  });
}
async function submit(db, uid, studentId) {
  const batch = writeBatch(db),
    auditId = "submit-" + uid;
  batch.update(doc(db, "students", studentId), {
    subjects: ["English Language", "Core Mathematics"],
    portalRegistrationStatus: "Submitted",
    portalRegisteredAt: new Date().toISOString(),
    auditId,
  });
  audit(batch, db, auditId, uid, studentId, "Student registration submitted");
  return batch.commit();
}
async function approvePortalRegistration(db, uid, studentId) {
  const batch = writeBatch(db),
    auditId = "approve-" + uid;
  batch.update(doc(db, "students", studentId), {
    portalRegistrationStatus: "Approved",
    auditId,
  });
  audit(batch, db, auditId, uid, studentId, "Portal registration approved");
  return batch.commit();
}
test("public users cannot read student, staff or payment information", async () => {
  const db = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(db, "students", "ENC-HALF")));
  await assertFails(getDocs(collection(db, "staff")));
  await assertFails(getDocs(collection(db, "payments")));
  await assertSucceeds(getDoc(doc(db, "settings", "school")));
});
test("only admins may log student portal preview access", async () => {
  const record = (db, uid) =>
    setDoc(doc(db, "activities", `preview-${uid}`), {
      action: "Student portal preview accessed",
      detail: "Read-only portal preview for Ama Owusu",
      userId: uid,
      studentId: "ENC-HALF",
      loggedAt: serverTimestamp(),
    });
  await assertSucceeds(record(authed("admin"), "admin"));
  await assertFails(record(authed("registrar"), "registrar"));
});
test("class coordinators cannot read financial records", async () => {
  const db = authed("coordinator");
  await assertFails(getDoc(doc(db, "students", "ENC-HALF")));
  await assertFails(getDocs(collection(db, "students")));
  await assertFails(getDocs(collection(db, "activities")));
  await assertFails(getDocs(collection(db, "payments")));
  await assertFails(getDocs(collection(db, "otherPayments")));
});
test("students can read their own profile but not another student", async () => {
  const db = authed("student-half");
  await assertSucceeds(getDoc(doc(db, "students", "ENC-HALF")));
  await assertFails(getDoc(doc(db, "students", "ENC-LOW")));
  await assertFails(getDocs(collection(db, "students")));
});
test("student below 50% cannot submit registration", async () => {
  await assertFails(submit(authed("student-low"), "student-low", "ENC-LOW"));
});
test("student at exactly 50% can submit subjects, with official status unchanged", async () => {
  const db = authed("student-half");
  await assertSucceeds(submit(db, "student-half", "ENC-HALF"));
  const s = (await getDoc(doc(db, "students", "ENC-HALF"))).data();
  assert.equal(s.portalRegistrationStatus, "Submitted");
  assert.equal(s.registrationStatus, "Pending");
  assert.equal(s.paidCents, 50000);
  await assertFails(submit(db, "student-half", "ENC-HALF"));
  await assertFails(
    approvePortalRegistration(authed("accountant"), "accountant", "ENC-HALF"),
  );
  await assertSucceeds(
    approvePortalRegistration(authed("admin"), "admin", "ENC-HALF"),
  );
  assert.equal(
    (await getDoc(doc(db, "students", "ENC-HALF"))).data()
      .portalRegistrationStatus,
    "Approved",
  );
  await assertFails(submit(db, "student-half", "ENC-HALF"));
});
test("staff cannot approve a portal registration that was not submitted", async () => {
  await assertFails(
    approvePortalRegistration(authed("admin"), "admin", "ENC-NEW"),
  );
});
test("class coordinators and Super Admins can create classes beyond the old capacity limit", async () => {
  const schoolClass = {
    name: "Platform-wide class",
    subject: "Mathematics",
    teacher: "Ama Mensah",
    schedule: "Monday",
    capacity: 1001,
    studentIds: [],
  };
  await assertSucceeds(
    setDoc(doc(authed("admin"), "classes", "platform-wide"), schoolClass),
  );
  await assertSucceeds(
    setDoc(doc(authed("coordinator"), "classes", "coordinator-class"), {
      ...schoolClass,
      capacity: 1,
      programmeId: "wassce",
    }),
  );
  await assertFails(
    setDoc(doc(authed("coordinator"), "classes", "unknown-programme-class"), {
      ...schoolClass,
      capacity: 1,
      programmeId: "unknown-programme",
    }),
  );
  await assertFails(
    setDoc(doc(authed("accountant"), "classes", "accountant-class"), {
      ...schoolClass,
      capacity: 1,
    }),
  );
  await assertFails(
    setDoc(doc(authed("disabled"), "classes", "disabled-class"), {
      ...schoolClass,
      capacity: 1,
    }),
  );
});
test("student cannot bypass threshold by forging payments or fee discounts", async () => {
  const db = authed("student-low");
  await assertFails(
    updateDoc(doc(db, "students", "ENC-LOW"), { paidCents: 100000 }),
  );
  await assertFails(
    updateDoc(doc(db, "students", "ENC-LOW"), {
      totalFees: 0,
      netFeesCents: 0,
    }),
  );
  await assertFails(
    setDoc(doc(db, "payments", "fake"), {
      studentId: "ENC-LOW",
      amountCents: 100000,
    }),
  );
});
test("valid accountant payment updates ledger and creates immutable snapshot atomically", async () => {
  const db = authed("accountant");
  await assertSucceeds(pay(db, "accountant", "ENC-NEW", "PAY-1", 50000));
  const p = (await getDoc(doc(db, "payments", "PAY-1"))).data();
  assert.equal(p.balanceAfter, 500);
  assert.equal(p.receiptStatus, "Not sent");
  await assertFails(
    updateDoc(doc(db, "payments", "PAY-1"), {
      amount: 999,
      amountCents: 99900,
    }),
  );
});
test("overpayment and unbacked ledger modifications are denied", async () => {
  const db = authed("accountant");
  await assertFails(pay(db, "accountant", "ENC-HALF", "PAY-OVER", 50001));
  await assertFails(
    updateDoc(doc(db, "students", "ENC-NEW"), {
      paidCents: 50000,
      lastPaymentId: "missing",
      auditId: "fake",
    }),
  );
});
test("registration officers cannot record payments", async () => {
  await assertFails(
    pay(authed("registrar"), "registrar", "ENC-NEW", "PAY-REG", 10000),
  );
});
test("reversal preserves original amount and restores the outstanding balance", async () => {
  const db = authed("accountant");
  await pay(db, "accountant", "ENC-NEW", "PAY-REVERSE", 20000);
  const batch = writeBatch(db),
    auditId = "reverse-audit";
  batch.update(doc(db, "payments", "PAY-REVERSE"), {
    voided: true,
    voidReason: "Duplicate payment record",
    voidedBy: "Kofi",
    voidedAt: new Date().toISOString(),
    reversalAuditId: auditId,
  });
  batch.update(doc(db, "students", "ENC-NEW"), {
    paidCents: 0,
    lastReversalId: "PAY-REVERSE",
    auditId,
  });
  audit(batch, db, auditId, "accountant", "ENC-NEW", "Payment reversed");
  await assertSucceeds(batch.commit());
  assert.equal(
    (await getDoc(doc(db, "payments", "PAY-REVERSE"))).data().amount,
    200,
  );
  assert.equal(
    (await getDoc(doc(db, "students", "ENC-NEW"))).data().paidCents,
    0,
  );
});
test("receipt delivery updates do not change payment totals", async () => {
  const db = authed("accountant");
  await pay(db, "accountant", "ENC-NEW", "PAY-SEND", 10000);
  const batch = writeBatch(db),
    auditId = "delivery-audit";
  batch.update(doc(db, "payments", "PAY-SEND"), {
    receiptStatus: "Sent",
    sentAt: new Date().toISOString(),
    sentBy: "accountant",
    deliveryAuditId: auditId,
  });
  audit(batch, db, auditId, "accountant", "ENC-NEW", "Receipt marked as sent");
  await assertSucceeds(batch.commit());
  assert.equal(
    (await getDoc(doc(db, "students", "ENC-NEW"))).data().paidCents,
    10000,
  );
});
test("audit history and staff roles cannot be overwritten from the browser", async () => {
  const db = authed("admin");
  await assertFails(
    setDoc(doc(db, "staff", "student-half"), {
      role: "Super Admin",
      active: true,
    }),
  );
  await pay(db, "admin", "ENC-NEW", "PAY-AUDIT", 1000);
  await assertFails(
    updateDoc(doc(db, "activities", "audit-PAY-AUDIT"), {
      detail: "Changed history",
    }),
  );
});
test("disabled staff immediately lose access", async () => {
  await assertFails(getDoc(doc(authed("disabled"), "students", "ENC-NEW")));
});
test("public enquiries are create-only and registrar status changes are validated", async () => {
  const db = env.unauthenticatedContext().firestore(),
    e = {
      id: "ENQ-1",
      name: "Kwame Asante",
      phone: "+233 24 000 0000",
      whatsapp: "",
      email: "",
      programme: "wassce",
      year: "2026",
      attending: true,
      message: "I want to register.",
      source: "Website",
      status: "New",
      notes: "",
      followUpDate: "",
      createdAt: new Date().toISOString(),
      submittedAt: serverTimestamp(),
    };
  await assertSucceeds(setDoc(doc(db, "enquiries", "ENQ-1"), e));
  await assertFails(getDoc(doc(db, "enquiries", "ENQ-1")));
  await assertFails(
    setDoc(doc(db, "enquiries", "ENQ-2"), {
      ...e,
      id: "ENQ-2",
      status: "Converted to student",
    }),
  );
  const registrarDb = authed("registrar");
  await assertSucceeds(
    updateDoc(doc(registrarDb, "enquiries", "ENQ-1"), { status: "Closed" }),
  );
  await assertFails(
    updateDoc(doc(registrarDb, "enquiries", "ENQ-1"), {
      status: "Archived",
    }),
  );
  const batch = writeBatch(registrarDb);
  batch.update(doc(registrarDb, "enquiries", "ENQ-1"), {
    status: "Contacted",
    notes: "Called to discuss the programme.",
    followUpDate: "2026-03-20",
  });
  batch.set(doc(registrarDb, "activities", "audit-enquiry"), {
    id: "audit-enquiry",
    action: "Enquiry updated",
    detail: "Kwame Asante",
    by: "Esi Adjei",
    userId: "registrar",
    at: new Date().toISOString(),
    loggedAt: serverTimestamp(),
  });
  await assertSucceeds(batch.commit());
});

async function editProfile(uid, studentId, patch, auditId) {
  const db = authed(uid),
    batch = writeBatch(db);
  batch.update(doc(db, "students", studentId), { ...patch, auditId });
  audit(batch, db, auditId, uid, studentId, "Student profile updated");
  return batch.commit();
}
test("registrars can update contact email before a portal account is linked", async () => {
  await assertSucceeds(
    editProfile(
      "registrar",
      "ENC-NEW",
      { email: "new-contact@example.org" },
      "unlinked-email",
    ),
  );
  assert.equal(
    (await getDoc(doc(authed("registrar"), "students", "ENC-NEW"))).data()
      .email,
    "new-contact@example.org",
  );
});
test("staff cannot assign an account UID or index number through student profile edits", async () => {
  for (const uid of ["admin", "registrar"]) {
    await assertFails(
      editProfile(uid, "ENC-NEW", { accountUid: "admin" }, `forge-uid-${uid}`),
    );
    await assertFails(
      editProfile(
        uid,
        "ENC-NEW",
        { indexNumber: "FORGED-INDEX" },
        `forge-index-${uid}`,
      ),
    );
  }
});
test("linked student account identity is immutable while ordinary profile edits remain allowed", async () => {
  await env.withSecurityRulesDisabled(async (c) => {
    await updateDoc(doc(c.firestore(), "students", "ENC-HALF"), {
      accountUid: "student-half",
      indexNumber: "ENC-INDEX-001",
    });
  });
  for (const uid of ["admin", "registrar"]) {
    for (const [label, patch] of [
      ["uid", { accountUid: "admin" }],
      ["index", { indexNumber: "ANOTHER-INDEX" }],
      ["email", { email: "other@example.org" }],
      ["remove-uid", { accountUid: deleteField() }],
      ["remove-index", { indexNumber: deleteField() }],
    ])
      await assertFails(
        editProfile(uid, "ENC-HALF", patch, `linked-${uid}-${label}`),
      );
    await assertSucceeds(
      editProfile(
        uid,
        "ENC-HALF",
        { phone: "+233 24 111 2222" },
        `linked-phone-${uid}`,
      ),
    );
  }
  const profile = (
    await getDoc(doc(authed("admin"), "students", "ENC-HALF"))
  ).data();
  assert.equal(profile.accountUid, "student-half");
  assert.equal(profile.indexNumber, "ENC-INDEX-001");
  assert.equal(profile.email, "ama@example.com");
});
test("student creation cannot forge a portal account identity", async () => {
  for (const [label, patch] of [
    ["uid", { accountUid: "admin" }],
    ["index", { indexNumber: "FORGED-INDEX" }],
  ]) {
    const db = authed("admin"),
      batch = writeBatch(db),
      sid = "ENC-CREATE-" + label,
      auditId = "create-" + label;
    const identity = await seedIdentity(sid);
    batch.set(doc(db, "students", sid), {
      ...student(sid),
      ...identity,
      ...patch,
      auditId,
    });
    audit(batch, db, auditId, "admin", sid, "Student added");
    await assertFails(batch.commit());
  }
  const db = authed("admin"),
    batch = writeBatch(db),
    sid = "ENC-CREATE-VALID",
    auditId = "create-valid";
  const identity = await seedIdentity(sid);
  batch.set(doc(db, "students", sid), {
    ...student(sid),
    ...identity,
    auditId,
  });
  audit(batch, db, auditId, "admin", sid, "Student added");
  await assertSucceeds(batch.commit());
});
test("private login mappings and the bootstrap lock cannot be read or written by browsers", async () => {
  for (const uid of ["admin", "registrar", "student-half"]) {
    const db = authed(uid);
    for (const [kind, id] of [
      ["loginIdentifiers", "fixture"],
      ["internalBootstrap", "firstAdmin"],
      ["staffIdentifiers", "fixture"],
      ["studentIdentityReservations", "fixture"],
      ["studentIdentityCounters", "2026"],
      ["studentEmailCounters", "fixture"],
      ["studentEmailClaims", "fixture"],
    ]) {
      await assertFails(getDoc(doc(db, kind, id)));
      await assertFails(setDoc(doc(db, kind, id), { uid, completed: true }));
    }
  }
});

async function seedIdentity(sid, owner = "admin") {
  const identity = {
    indexNumber: "ENC/2026/901",
    email: "ama.owusu@enccollege.site",
    firstName: "Ama",
    lastName: "Owusu",
  };
  await env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), "studentIdentityReservations", sid), {
      ...identity,
      studentId: sid,
      year: 2026,
      reservedBy: owner,
      reservedAt: serverTimestamp(),
    });
  });
  return identity;
}
async function createReservedStudent(
  sid,
  uid = "admin",
  paidCents = 0,
  patch = {},
) {
  const identity = await seedIdentity(sid, uid),
    db = authed(uid),
    batch = writeBatch(db),
    auditId = "create-" + sid,
    pid = "payment-" + sid,
    paymentAuditId = "audit-" + pid;
  batch.set(doc(db, "students", sid), {
    ...student(sid, paidCents),
    ...identity,
    auditId,
    ...(paidCents ? { lastPaymentId: pid } : {}),
    ...patch,
  });
  audit(batch, db, auditId, uid, sid, "Student added");
  if (paidCents) {
    batch.set(doc(db, "payments", pid), {
      id: pid,
      studentId: sid,
      amount: paidCents / 100,
      amountCents: paidCents,
      receivedById: uid,
      receivedBy: "Staff",
      method: "Cash",
      date: "2026-01-01",
      voided: false,
      receiptStatus: "Not sent",
      receiptNumber: "RCT-INITIAL",
      previousPaid: 0,
      balanceAfter: 1000 - paidCents / 100,
      netFees: 1000,
      totalFees: 1000,
      discount: 0,
      auditId: paymentAuditId,
    });
    audit(batch, db, paymentAuditId, uid, sid);
  }
  return batch.commit();
}
test("a reserved student and initial payment save atomically within rule access limits", async () => {
  await assertSucceeds(createReservedStudent("opaque-initial", "admin", 50000));
  const db = authed("admin"),
    profile = (await getDoc(doc(db, "students", "opaque-initial"))).data();
  assert.equal(profile.indexNumber, "ENC/2026/901");
  assert.equal(profile.paidCents, 50000);
  assert.equal(
    (await getDoc(doc(db, "payments", "payment-opaque-initial"))).data()
      .balanceAfter,
    500,
  );
  assert.equal(
    (await getDoc(doc(db, "activities", "create-opaque-initial"))).exists(),
    true,
  );
  assert.equal(
    (
      await getDoc(doc(db, "activities", "audit-payment-opaque-initial"))
    ).exists(),
    true,
  );
});
test("finance staff can record standalone income and mark its receipt sent", async () => {
  const db = authed("accountant");
  await assertSucceeds(createOtherPayment(db, "accountant"));
  const receipt = doc(db, "otherPayments", "other-income-test"),
    batch = writeBatch(db),
    auditId = "other-income-delivery";
  batch.update(receipt, {
    receiptStatus: "Sent",
    sentAt: new Date().toISOString(),
    sentBy: "accountant",
    deliveryAuditId: auditId,
  });
  financeAudit(
    batch,
    db,
    auditId,
    "accountant",
    "Other-income receipt marked as sent",
    "OFR-2026-001",
  );
  await assertSucceeds(batch.commit());
  assert.equal((await getDoc(receipt)).data().receiptStatus, "Sent");
  await assertFails(
    createOtherPayment(authed("registrar"), "registrar", "registrar-income"),
  );
  await assertFails(getDocs(collection(authed("registrar"), "otherPayments")));
});
test("a registrar can save a reserved student with no payment but cannot record an initial payment", async () => {
  await assertSucceeds(createReservedStudent("opaque-registrar", "registrar"));
  await assertFails(
    createReservedStudent("opaque-registrar-paid", "registrar", 10000),
  );
  assert.equal(
    (
      await getDoc(doc(authed("admin"), "students", "opaque-registrar-paid"))
    ).exists(),
    false,
  );
});
test("student creation requires an exact reservation owned by the current staff member", async () => {
  for (const [label, patch] of [
    ["email", { email: "attacker@example.org" }],
    ["index", { indexNumber: "ENC/2026/999" }],
    ["first", { firstName: " Ama" }],
    ["last", { lastName: "Mensah" }],
  ])
    await assertFails(
      createReservedStudent("opaque-forged-" + label, "admin", 0, patch),
    );
  const sid = "opaque-wrong-owner",
    identity = await seedIdentity(sid, "registrar"),
    db = authed("admin"),
    batch = writeBatch(db),
    auditId = "create-owner";
  batch.set(doc(db, "students", sid), {
    ...student(sid),
    ...identity,
    auditId,
  });
  audit(batch, db, auditId, "admin", sid, "Student added");
  await assertFails(batch.commit());
  const missingSid = "opaque-no-reservation",
    missing = writeBatch(db);
  missing.set(doc(db, "students", missingSid), {
    ...student(missingSid),
    ...identity,
    auditId: "create-missing",
  });
  audit(missing, db, "create-missing", "admin", missingSid, "Student added");
  await assertFails(missing.commit());
});
test("indexed but unlinked students keep their generated alias while real contact email remains editable", async () => {
  await assertSucceeds(createReservedStudent("opaque-frozen", "admin"));
  await assertFails(
    editProfile(
      "registrar",
      "opaque-frozen",
      { email: "wrong@example.org" },
      "frozen-email",
    ),
  );
  await assertFails(
    editProfile(
      "admin",
      "opaque-frozen",
      { email: deleteField() },
      "frozen-remove",
    ),
  );
  await assertSucceeds(
    editProfile(
      "registrar",
      "opaque-frozen",
      { contactEmail: "ama.personal@example.org", firstName: "Ama Rose" },
      "real-contact",
    ),
  );
  const profile = (
    await getDoc(doc(authed("admin"), "students", "opaque-frozen"))
  ).data();
  assert.equal(profile.email, "ama.owusu@enccollege.site");
  assert.equal(profile.contactEmail, "ama.personal@example.org");
});
