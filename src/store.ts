import {
  signInWithEmailAndPassword,
  signInWithCustomToken,
  signOut,
  sendPasswordResetEmail,
  updatePassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  runTransaction,
  writeBatch,
  serverTimestamp,
  query,
  where,
} from "firebase/firestore";
import { auth, firestore, callFunction } from "./firebase";
import {
  formatStudentIndex,
  studentEmailBase,
} from "../functions/student-identity.mjs";
import {
  defaultSettings,
  defaultProgrammes,
  blankState,
  makeDemo,
  updateCourseCatalogue,
  isClassOnlyProgramme,
  sortProgrammes,
} from "./defaults";
import {
  rolePermissions,
  calculateStudent,
  validateStudent,
  makePayment,
  makeOtherPayment,
  toCents,
  fromCents,
  validateMoney,
  registrationEligible,
  enquiryStatuses,
} from "./business";
import type {
  State,
  User,
  Student,
  Payment,
  OtherPayment,
  Settings,
} from "./types";
type Body = Record<string, any>;
const demoKey = "enc-academy-demo-v1",
  sessionKey = "enc-academy-demo-session";
let currentUser: User | null = null;
const id = (prefix: string) =>
  `${prefix}-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
export const DEMO_ENABLED = import.meta.env.VITE_ENABLE_DEMO === "true";
const isDemo = () =>
  DEMO_ENABLED &&
  ["1", "student"].includes(localStorage.getItem(sessionKey) || "");
const demoData = () => {
  try {
    const state =
      (JSON.parse(localStorage.getItem(demoKey) || "null") as State) ||
      makeDemo();
    state.programmes = updateCourseCatalogue(state.programmes);
    if (!Array.isArray(state.otherPayments)) state.otherPayments = [];
    return state;
  } catch {
    return makeDemo();
  }
};
const ref = (kind: string, identifier: string) =>
  doc(firestore, kind, identifier);
const clean = (value: Body) => JSON.parse(JSON.stringify(value));
function event(action: string, detail: string, studentId?: string) {
  const a = {
    id: crypto.randomUUID(),
    action,
    detail,
    by: currentUser?.name || "Website visitor",
    userId: currentUser?.id || "public",
    at: new Date().toISOString(),
    ...(studentId ? { studentId } : {}),
  };
  return a;
}
function demoAudit(
  state: State,
  action: string,
  detail: string,
  studentId?: string,
) {
  state.activities.push(event(action, detail, studentId));
}
async function liveAudit(action: string, detail: string, studentId?: string) {
  const a = event(action, detail, studentId);
  await setDoc(ref("activities", a.id), { ...a, loggedAt: serverTimestamp() });
}
function can(permission: string) {
  if (!currentUser || !rolePermissions[currentUser.role]?.includes(permission))
    throw new Error("Your role does not allow this action.");
}
async function liveSession() {
  await auth.authStateReady();
  if (!auth.currentUser) throw new Error("Please sign in to continue.");
  const account = await getDoc(ref("accounts", auth.currentUser.uid));
  if (!account.exists() || !account.data().active) {
    await signOut(auth);
    throw new Error(
      "Your account has not been activated. Contact the school administrator.",
    );
  }
  if (account.data().kind === "student") {
    currentUser = {
      ...account.data(),
      id: account.id,
      role: "Student",
    } as User;
  } else {
    const snapshot = await getDoc(ref("staff", auth.currentUser.uid));
    if (!snapshot.exists() || !snapshot.data().active) {
      await signOut(auth);
      throw new Error(
        "Your account has not been granted staff access. Contact the school administrator.",
      );
    }
    currentUser = { ...snapshot.data(), id: snapshot.id } as User;
  }
  return { user: currentUser, demo: false };
}
function convertFields(b: Body, existing?: Student) {
  const s = { ...b };
  delete s.studentId;
  delete s.initialPayment;
  delete s.paymentMethod;
  delete s.paymentDate;
  delete s.paymentReference;
  s.firstName = String(s.firstName || "").trim();
  s.lastName = String(s.lastName || "").trim();
  s.totalFees = validateMoney(s.totalFees, "Total fees");
  s.discount = validateMoney(s.discount || 0, "Discount");
  s.classFee = s.attending ? validateMoney(s.classFee || 0, "Class fee") : 0;
  s.registrationFee = validateMoney(s.registrationFee || 0, "Registration fee");
  validateStudent(s, existing?.paid);
  return clean(s);
}
function demoStudentIdentity(
  students: Student[],
  firstName: string,
  lastName: string,
) {
  const year = new Date().getUTCFullYear();
  const prefix = `ENC/${year}/`;
  const sequence =
    Math.max(
      0,
      ...students.map((student) => {
        const index = student.indexNumber || "";
        return index.startsWith(prefix)
          ? Number(index.slice(prefix.length)) || 0
          : 0;
      }),
    ) + 1;
  const base = studentEmailBase(firstName, lastName);
  const [local, domain] = base.split("@");
  let email = base;
  for (
    let suffix = 2;
    students.some((student) => student.email.toLowerCase() === email);
    suffix++
  )
    email = `${local}.${suffix}@${domain}`;
  return { indexNumber: formatStudentIndex(year, sequence), email };
}
type ClassRosterStudent = Pick<
  Student,
  | "id"
  | "firstName"
  | "middleName"
  | "lastName"
  | "programme"
  | "year"
  | "registrationStatus"
  | "attending"
  | "portalRegistrationStatus"
>;
function classCoordinatorStudent(student: ClassRosterStudent): Student {
  return {
    id: student.id,
    firstName: student.firstName,
    middleName: student.middleName,
    lastName: student.lastName,
    gender: "",
    dob: "",
    phone: "",
    whatsapp: "",
    email: "",
    address: "",
    guardianName: "",
    guardianPhone: "",
    programme: student.programme,
    year: student.year,
    registrationStatus: student.registrationStatus,
    attending: student.attending,
    classType: "",
    subjects: [],
    registrationReference: "",
    previousExam: "",
    totalFees: 0,
    registrationFee: 0,
    classFee: 0,
    discount: 0,
    netFees: 0,
    paid: 0,
    balance: 0,
    paymentStatus: "",
    createdAt: "",
    notes: "",
    portalRegistrationStatus: student.portalRegistrationStatus,
  };
}
async function liveState(): Promise<State> {
  const state = blankState();
  const classCoordinator = currentUser!.role === "Class Coordinator";
  state.permissions = rolePermissions[currentUser!.role] || [];
  const kinds = [
    ...(!classCoordinator ? ["students"] : []),
    "programmes",
    "classes",
    ...(!classCoordinator ? ["activities"] : []),
    ...(state.permissions.includes("payments") ||
    state.permissions.includes("reports")
      ? ["payments"]
      : []),
    ...(state.permissions.includes("enquiries") ? ["enquiries"] : []),
    ...(state.permissions.includes("staff") ? ["staff"] : []),
  ];
  const results = await Promise.all(
    kinds.map(async (kind) => {
      const result = await getDocs(collection(firestore, kind));
      return {
        kind,
        values: result.docs.map((s) => ({ ...s.data(), id: s.id })),
      };
    }),
  );
  for (const { kind, values } of results) {
    if (kind === "students")
      state.students = values.map((v) =>
        calculateStudent(v, (v as Body).paidCents),
      );
    else (state as unknown as Body)[kind === "staff" ? "users" : kind] = values;
  }
  if (classCoordinator) {
    const roster = await callFunction<{ students: ClassRosterStudent[] }>(
      "classCoordinatorRoster",
      {},
    );
    state.students = roster.students.map(classCoordinatorStudent);
  }
  state.programmes = sortProgrammes(state.programmes);
  if (!classCoordinator) {
    const school = await getDoc(ref("settings", "school"));
    if (school.exists())
      state.settings = { ...school.data(), id: "school" } as Settings;
  }
  return classCoordinator ? classCoordinatorState(state) : state;
}
async function liveStudentState(): Promise<State> {
  const state = blankState(),
    sid = currentUser!.studentId!;
  const [student, payments, programmes, classes, school] = await Promise.all([
    getDoc(ref("students", sid)),
    getDocs(
      query(collection(firestore, "payments"), where("studentId", "==", sid)),
    ),
    getDocs(collection(firestore, "programmes")),
    getDocs(
      query(
        collection(firestore, "classes"),
        where("studentIds", "array-contains", sid),
      ),
    ),
    getDoc(ref("settings", "school")),
  ]);
  if (!student.exists())
    throw new Error(
      "Your student profile has not been linked. Contact the academy.",
    );
  state.students = [calculateStudent(student.data(), student.data().paidCents)];
  state.payments = payments.docs.map(
    (p) => ({ ...p.data(), id: p.id }) as Payment,
  );
  state.programmes = sortProgrammes(
    programmes.docs.map(
      (p) => ({ ...p.data(), id: p.id }) as State["programmes"][0],
    ),
  );
  state.classes = classes.docs.map(
    (c) => ({ ...c.data(), id: c.id }) as State["classes"][0],
  );
  if (school.exists()) state.settings = school.data() as Settings;
  return state;
}
function classCoordinatorState(state: State): State {
  return {
    ...state,
    students: state.students.map(classCoordinatorStudent),
    payments: [],
    otherPayments: [],
    enquiries: [],
    activities: [],
    settings: structuredClone(defaultSettings),
    users: [],
    programmes: state.programmes.map((programme) => ({
      ...programme,
      registrationFee: 0,
      classFee: 0,
    })),
  };
}
export async function request(
  path: string,
  input?: unknown,
  method?: string,
): Promise<any> {
  const b = (input || {}) as Body;
  method = method || (input ? "POST" : "GET");
  try {
    if (path === "/public") {
      if (isDemo()) {
        const d = demoData();
        return {
          settings: d.settings,
          programmes: d.programmes.filter((p) => p.active),
          demoAvailable: true,
          liveAvailable: true,
          demo: true,
        };
      }
      try {
        const result = await Promise.race([
          Promise.all([
            getDoc(ref("settings", "school")),
            getDocs(collection(firestore, "programmes")),
          ]),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("Connection timed out")), 7000),
          ),
        ]);
        return {
          settings: result[0].exists() ? result[0].data() : defaultSettings,
          programmes: result[1].empty
            ? defaultProgrammes
            : sortProgrammes(
                result[1].docs
                  .map(
                    (s) =>
                      ({ ...s.data(), id: s.id }) as State["programmes"][0],
                  )
                  .filter((p) => p.active && p.id !== "remedial"),
              ),
          demoAvailable: true,
          liveAvailable: true,
        };
      } catch {
        return {
          settings: defaultSettings,
          programmes: defaultProgrammes,
          demoAvailable: true,
          liveAvailable: false,
        };
      }
    }
    if (path === "/demo") {
      if (!DEMO_ENABLED)
        throw new Error("Demo mode is disabled in this workspace.");
      localStorage.setItem(sessionKey, b.kind === "student" ? "student" : "1");
      const d = demoData();
      localStorage.setItem(demoKey, JSON.stringify(d));
      currentUser =
        b.kind === "student"
          ? {
              id: "demo-student",
              name: d.students[0].firstName + " " + d.students[0].lastName,
              email: "",
              role: "Student",
              active: true,
              studentId: d.students[0].id,
            }
          : d.users[0];
      return { user: currentUser, demo: true };
    }
    if (path === "/session") {
      if (isDemo()) {
        const d = demoData();
        currentUser =
          localStorage.getItem(sessionKey) === "student"
            ? {
                id: "demo-student",
                name: d.students[0].firstName + " " + d.students[0].lastName,
                email: "",
                role: "Student",
                active: true,
                studentId: d.students[0].id,
              }
            : d.users[0];
        return { user: currentUser, demo: true };
      }
      return await liveSession();
    }
    if (path === "/login") {
      localStorage.removeItem(sessionKey);
      if (b.kind === "student") {
        const result = await callFunction<{ token?: string; email?: string }>(
          "studentSignIn",
          { indexNumber: b.identifier, password: b.password },
        );
        if (result.email) {
          await signInWithEmailAndPassword(auth, result.email, b.password);
        } else if (result.token) {
          await signInWithCustomToken(auth, result.token);
        } else
          throw new Error(
            "Unable to complete student sign-in. Please try again.",
          );
      } else {
        const result = await callFunction<{ email: string }>("staffSignIn", {
          staffId: b.identifier,
          password: b.password,
        });
        if (!result.email)
          throw new Error(
            "Unable to complete staff sign-in. Please try again.",
          );
        await signInWithEmailAndPassword(auth, result.email, b.password);
      }
      return await liveSession();
    }
    if (path === "/logout") {
      localStorage.removeItem(sessionKey);
      currentUser = null;
      await signOut(auth);
      return { ok: true };
    }
    if (path === "/forgot-password") {
      if (!b.email) throw new Error("Enter your email address.");
      await sendPasswordResetEmail(auth, b.email);
      return { ok: true };
    }
    if (path === "/state") {
      if (isDemo()) {
        const d = demoData();
        d.students = d.students.map((s) => calculateStudent(s));
        d.permissions = rolePermissions[currentUser!.role] || [];
        if (currentUser?.role === "Student") {
          d.students = d.students.filter(
            (s) => s.id === currentUser!.studentId,
          );
          d.payments = d.payments.filter(
            (p) => p.studentId === currentUser!.studentId,
          );
          d.classes = d.classes.filter((c) =>
            c.studentIds.includes(currentUser!.studentId!),
          );
          d.activities = d.activities.filter(
            (a) => a.studentId === currentUser!.studentId,
          );
          d.users = [];
          d.enquiries = [];
        }
        if (currentUser?.role === "Class Coordinator")
          return classCoordinatorState(d);
        return d;
      }
      if (currentUser?.role === "Student") return await liveStudentState();
      return await liveState();
    }
    if (path === "/password") {
      if (isDemo())
        throw new Error(
          "Password changes are available for live staff accounts.",
        );
      if (!auth.currentUser?.email) throw new Error("Please sign in.");
      if (String(b.newPassword).length < 12)
        throw new Error("Use at least 12 characters.");
      await reauthenticateWithCredential(
        auth.currentUser,
        EmailAuthProvider.credential(auth.currentUser.email, b.currentPassword),
      );
      await updatePassword(auth.currentUser, b.newPassword);
      await liveAudit("Password changed", "Staff password updated");
      return { ok: true };
    }
    if (path === "/enquiries" && method === "POST") {
      if (!b.name?.trim() || !b.phone?.trim() || !b.programme)
        throw new Error("Full name, phone and programme are required.");
      if (b.email && !/^\S+@\S+\.\S+$/.test(b.email))
        throw new Error("Enter a valid email address.");
      const e = {
        id: id("ENQ"),
        name: b.name.trim().slice(0, 150),
        phone: b.phone.trim().slice(0, 30),
        whatsapp: String(b.whatsapp || "").slice(0, 30),
        email: String(b.email || "").slice(0, 200),
        programme: b.programme,
        year: String(b.year || new Date().getFullYear()),
        attending: !!b.attending,
        message: String(b.message || "").slice(0, 3000),
        source: String(b.source || "Website").slice(0, 100),
        status: "New",
        notes: "",
        followUpDate: "",
        createdAt: new Date().toISOString(),
      };
      if (isDemo()) {
        const d = demoData();
        d.enquiries.push(e);
        demoAudit(d, "New enquiry", `${e.name} · ${e.programme}`);
        localStorage.setItem(demoKey, JSON.stringify(d));
      } else
        await setDoc(ref("enquiries", e.id), {
          ...e,
          submittedAt: serverTimestamp(),
        });
      return { id: e.id };
    }
    if (!currentUser) throw new Error("Please sign in to continue.");
    const portalPreviewMatch = path.match(
      /^\/students\/([^/]+)\/portal-preview$/,
    );
    if (portalPreviewMatch) {
      if (method !== "POST")
        throw new Error("Student portal preview access must be recorded.");
      if (!["Super Admin", "Administrator"].includes(currentUser.role))
        throw new Error("Your role does not allow student portal previews.");
      let studentId: string;
      try {
        studentId = decodeURIComponent(portalPreviewMatch[1]);
      } catch {
        throw new Error("The student record could not be found.");
      }
      if (!studentId || studentId.includes("/"))
        throw new Error("The student record could not be found.");
      if (isDemo()) {
        const d = demoData();
        const student = d.students.find((item) => item.id === studentId);
        if (!student) throw new Error("The student record could not be found.");
        demoAudit(
          d,
          "Student portal preview accessed",
          `Read-only portal preview for ${student.firstName} ${student.lastName} (${student.indexNumber || student.id})`,
          studentId,
        );
        localStorage.setItem(demoKey, JSON.stringify(d));
        return { ok: true };
      }
      const student = await getDoc(ref("students", studentId));
      if (!student.exists())
        throw new Error("The student record could not be found.");
      const record = student.data();
      await liveAudit(
        "Student portal preview accessed",
        `Read-only portal preview for ${record.firstName} ${record.lastName} (${record.indexNumber || studentId})`,
        studentId,
      );
      return { ok: true };
    }
    if (path === "/student-registration") {
      if (currentUser.role !== "Student")
        throw new Error("Sign in with your student account.");
      const sid = currentUser.studentId!;
      if (!Array.isArray(b.subjects) || !b.subjects.length)
        throw new Error("Choose at least one subject.");
      if (isDemo()) {
        const d = demoData(),
          s = d.students.find((s) => s.id === sid)!;
        if (!registrationEligible(s.paid, s.netFees))
          throw new Error(
            "Pay at least 50% of your agreed fees before registering.",
          );
        if (
          s.portalRegistrationStatus === "Submitted" ||
          s.portalRegistrationStatus === "Approved"
        )
          throw new Error("Your registration has already been submitted.");
        const p = d.programmes.find((p) => p.id === s.programme)!;
        if (b.subjects.some((x: string) => !p.subjects.includes(x)))
          throw new Error("Choose subjects offered by your programme.");
        s.subjects = b.subjects;
        s.portalRegistrationStatus = "Submitted";
        s.portalRegisteredAt = new Date().toISOString();
        demoAudit(
          d,
          "Student registration submitted",
          `${s.firstName} ${s.lastName} · ${b.subjects.length} subjects`,
          sid,
        );
        localStorage.setItem(demoKey, JSON.stringify(d));
        return { ok: true };
      }
      await runTransaction(firestore, async (tx) => {
        const snapshot = await tx.get(ref("students", sid));
        if (!snapshot.exists()) throw new Error("Student profile not found.");
        const s = calculateStudent(snapshot.data(), snapshot.data().paidCents);
        if (!registrationEligible(s.paid, s.netFees))
          throw new Error(
            "Pay at least 50% of your agreed fees before registering.",
          );
        if (
          s.portalRegistrationStatus === "Submitted" ||
          s.portalRegistrationStatus === "Approved"
        )
          throw new Error("Your registration has already been submitted.");
        const p = await tx.get(ref("programmes", s.programme));
        if (
          !p.exists() ||
          b.subjects.some((x: string) => !p.data()!.subjects.includes(x))
        )
          throw new Error("Choose subjects offered by your programme.");
        const a = event(
          "Student registration submitted",
          `${s.firstName} ${s.lastName}`,
          sid,
        );
        tx.update(ref("students", sid), {
          subjects: b.subjects,
          portalRegistrationStatus: "Submitted",
          portalRegisteredAt: new Date().toISOString(),
          auditId: a.id,
        });
        tx.set(ref("activities", a.id), { ...a, loggedAt: serverTimestamp() });
      });
      return { ok: true };
    }
    const [, kind, identifier, action] = path.split("/");
    const permission =
      kind === "users"
        ? "staff"
        : (kind === "payments" || kind === "otherPayments") &&
            action === "receipt"
          ? "receipts"
          : kind === "otherPayments"
            ? "payments"
            : kind;
    can(permission);
    if (kind === "enquiries" && method === "PATCH") {
      const patch: Body = {};
      if (Object.prototype.hasOwnProperty.call(b, "status")) {
        if (!enquiryStatuses.includes(b.status))
          throw new Error("Choose a valid enquiry status.");
        patch.status = b.status;
      }
      if (Object.prototype.hasOwnProperty.call(b, "notes")) {
        if (typeof b.notes !== "string" || b.notes.length > 3000)
          throw new Error("Staff notes must be 3,000 characters or fewer.");
        patch.notes = b.notes;
      }
      if (Object.prototype.hasOwnProperty.call(b, "followUpDate")) {
        if (typeof b.followUpDate !== "string")
          throw new Error("Enter a valid follow-up date.");
        patch.followUpDate = b.followUpDate;
      }
      if (
        !identifier ||
        !Object.keys(patch).length ||
        Object.keys(b).some(
          (key) => !Object.prototype.hasOwnProperty.call(patch, key),
        )
      )
        throw new Error("Unable to update this enquiry.");

      if (isDemo()) {
        const d = demoData();
        const enquiry = d.enquiries.find((item) => item.id === identifier);
        if (!enquiry) throw new Error("Enquiry not found.");
        if (patch.status === "Converted to student" && !enquiry.studentId)
          throw new Error("Convert the enquiry before using this status.");
        Object.assign(enquiry, patch);
        demoAudit(d, "Enquiry updated", enquiry.name, enquiry.studentId);
        localStorage.setItem(demoKey, JSON.stringify(d));
        return enquiry;
      }

      const snapshot = await getDoc(ref("enquiries", identifier));
      if (!snapshot.exists()) throw new Error("Enquiry not found.");
      const enquiry = snapshot.data();
      if (patch.status === "Converted to student" && !enquiry.studentId)
        throw new Error("Convert the enquiry before using this status.");
      const audit = event(
        "Enquiry updated",
        String(enquiry.name || identifier),
        enquiry.studentId,
      );
      const batch = writeBatch(firestore);
      batch.update(ref("enquiries", identifier), patch);
      batch.set(ref("activities", audit.id), {
        ...audit,
        loggedAt: serverTimestamp(),
      });
      await batch.commit();
      return { ...enquiry, ...patch, id: identifier };
    }
    if (kind === "otherPayments" && method === "GET" && !identifier) {
      if (isDemo()) return demoData().otherPayments;
      const snapshot = await getDocs(collection(firestore, "otherPayments"));
      return snapshot.docs.map(
        (payment) => ({ ...payment.data(), id: payment.id }) as OtherPayment,
      );
    }
    if (isDemo()) {
      const d = demoData();
      let result: any = { ok: true };
      if (kind === "students" && method === "POST") {
        const fields = convertFields(b);
        const sid = b.studentId || id("ENC");
        const existing = d.students.find((student) => student.id === sid);
        if (existing) return existing;
        const s = calculateStudent({
          ...fields,
          ...demoStudentIdentity(d.students, fields.firstName, fields.lastName),
          id: sid,
          createdAt: new Date().toISOString(),
          paid: 0,
        });
        if (!d.programmes.find((p) => p.id === s.programme && p.active))
          throw new Error("Choose an active programme.");
        d.students.push(s);
        demoAudit(d, "Student added", `${s.firstName} ${s.lastName}`, s.id);
        if (Number(b.initialPayment) > 0) {
          can("payments");
          const p = makePayment(
            s,
            {
              amount: b.initialPayment,
              method: b.paymentMethod,
              date: b.paymentDate,
              reference: b.paymentReference,
            },
            currentUser,
            id("PAY"),
          );
          d.payments.push(p);
          Object.assign(s, calculateStudent(s, toCents(p.amount)));
          demoAudit(
            d,
            "Payment received",
            `${p.studentSnapshot.name} · GH₵ ${p.amount}`,
            s.id,
          );
        }
        result = s;
      } else if (kind === "students" && method === "PATCH") {
        const index = d.students.findIndex((s) => s.id === identifier);
        if (index < 0) throw new Error("Student not found.");
        const old = d.students[index];
        const approvingPortalRegistration =
          Object.prototype.hasOwnProperty.call(b, "portalRegistrationStatus");
        if (
          approvingPortalRegistration &&
          (b.portalRegistrationStatus !== "Approved" ||
            old.portalRegistrationStatus !== "Submitted")
        )
          throw new Error(
            "Only submitted portal registrations can be approved.",
          );
        if (approvingPortalRegistration) {
          old.portalRegistrationStatus = "Approved";
          demoAudit(
            d,
            "Portal registration approved",
            `${old.firstName} ${old.lastName}`,
            identifier,
          );
          result = old;
        } else {
          const fields = convertFields({ ...old, ...b }, old);
          if (
            !rolePermissions[currentUser.role].includes("payments") &&
            ["totalFees", "discount", "registrationFee", "classFee"].some(
              (k) => fields[k] !== (old as unknown as Body)[k],
            )
          )
            throw new Error("Your role cannot change fees.");
          d.students[index] = calculateStudent(fields);
          if (!fields.attending)
            d.classes.forEach(
              (c) =>
                (c.studentIds = c.studentIds.filter((x) => x !== identifier)),
            );
          demoAudit(
            d,
            "Student updated",
            `${fields.firstName} ${fields.lastName}`,
            identifier,
          );
          result = d.students[index];
        }
      } else if (kind === "payments" && !identifier) {
        const s = d.students.find((s) => s.id === b.studentId);
        if (!s) throw new Error("Select a student.");
        const p = makePayment(s, b, currentUser, id("PAY"));
        d.payments.push(p);
        Object.assign(
          s,
          calculateStudent(s, toCents(s.paid) + toCents(p.amount)),
        );
        demoAudit(
          d,
          "Payment received",
          `${p.studentSnapshot.name} · GH₵ ${p.amount}`,
          s.id,
        );
        result = p;
      } else if (kind === "payments" && action === "reverse") {
        const p = d.payments.find((p) => p.id === identifier);
        if (!p || p.voided) throw new Error("This payment cannot be reversed.");
        if (String(b.reason || "").trim().length < 5)
          throw new Error("Provide a reason for the correction.");
        Object.assign(p, {
          voided: true,
          voidReason: b.reason,
          voidedBy: currentUser.name,
          voidedAt: new Date().toISOString(),
        });
        const s = d.students.find((s) => s.id === p.studentId)!;
        Object.assign(
          s,
          calculateStudent(s, toCents(s.paid) - toCents(p.amount)),
        );
        demoAudit(
          d,
          "Payment reversed",
          `${p.receiptNumber} · ${b.reason}`,
          s.id,
        );
        result = p;
      } else if (kind === "payments" && action === "receipt") {
        const p = d.payments.find((p) => p.id === identifier);
        if (!p || p.voided)
          throw new Error("This receipt cannot be marked as sent.");
        p.receiptStatus = "Sent";
        p.sentAt = new Date().toISOString();
        demoAudit(d, "Receipt marked as sent", p.receiptNumber, p.studentId);
        result = p;
      } else if (kind === "otherPayments" && !identifier) {
        const p = makeOtherPayment(b, currentUser!, id("OTHER"));
        d.otherPayments.push(p);
        demoAudit(d, "Other income recorded", `${p.purpose} · GH₵ ${p.amount}`);
        result = p;
      } else if (kind === "otherPayments" && action === "receipt") {
        const p = d.otherPayments.find((p) => p.id === identifier);
        if (!p || p.receiptStatus === "Sent")
          throw new Error("This receipt cannot be marked as sent.");
        p.receiptStatus = "Sent";
        p.sentAt = new Date().toISOString();
        demoAudit(d, "Other-income receipt marked as sent", p.receiptNumber);
        result = p;
      } else if (kind === "enquiries" && action === "convert") {
        can("students");
        const e = d.enquiries.find((e) => e.id === identifier);
        if (!e || e.studentId)
          throw new Error("This enquiry has already been converted.");
        const p = d.programmes.find((p) => p.id === e.programme && p.active);
        if (!p) throw new Error("Activate the programme before converting.");
        const [firstName, ...last] = e.name.split(" ");
        const s = calculateStudent({
          id: id("ENC"),
          firstName,
          middleName: "",
          lastName: last.join(" ") || "—",
          phone: e.phone,
          whatsapp: e.whatsapp,
          contactEmail: e.email,
          ...demoStudentIdentity(d.students, firstName, last.join(" ") || "—"),
          address: "",
          gender: "",
          dob: "",
          guardianName: "",
          guardianPhone: "",
          programme: p.id,
          year: e.year,
          attending: e.attending,
          classType: "Morning",
          subjects: [],
          registrationStatus: isClassOnlyProgramme({ id: e.programme })
            ? "Not registered"
            : "Pending",
          registrationReference: "",
          previousExam: "",
          totalFees: p.registrationFee + (e.attending ? p.classFee : 0),
          registrationFee: p.registrationFee,
          classFee: e.attending ? p.classFee : 0,
          discount: 0,
          paid: 0,
          notes: e.message,
          createdAt: new Date().toISOString(),
        });
        d.students.push(s);
        e.studentId = s.id;
        e.status = "Converted to student";
        demoAudit(d, "Enquiry converted", e.name, s.id);
        result = s;
      } else if (kind === "settings") {
        d.settings = { ...d.settings, ...b };
        demoAudit(d, "Settings updated", "Academy and website information");
        result = d.settings;
      } else if (kind === "users") {
        if (!b.name || !b.email)
          throw new Error("Name and email are required.");
        if (identifier) {
          const u = d.users.find((u) => u.id === identifier)!;
          Object.assign(u, { role: b.role, active: !!b.active });
          result = u;
        } else {
          const u = {
            id: crypto.randomUUID(),
            name: b.name,
            email: b.email,
            role: b.role,
            active: true,
          };
          d.users.push(u);
          result = u;
        }
        demoAudit(d, "Staff access updated", b.name || identifier);
      } else {
        const list = (d as unknown as Body)[kind] as Body[];
        if (!list) throw new Error("Unknown action.");
        if (kind === "classes") {
          const ids = [...new Set<string>(b.studentIds || [])];
          if (ids.some((x) => !d.students.find((s) => s.id === x)?.attending))
            throw new Error("Only students attending classes may be enrolled.");
          if (
            b.programmeId &&
            !d.programmes.some((programme) => programme.id === b.programmeId)
          )
            throw new Error("Choose a valid class programme.");
          if (
            b.programmeId &&
            ids.some(
              (studentId) =>
                d.students.find((student) => student.id === studentId)
                  ?.programme !== b.programmeId,
            )
          )
            throw new Error(
              "Students must belong to the class programme you selected.",
            );
          if (
            ids.length >
            Number(
              b.capacity || list.find((x) => x.id === identifier)?.capacity,
            )
          )
            throw new Error("Enrolment exceeds capacity.");
        }
        if (action === "attendance") {
          const c = list.find((c) => c.id === identifier)!;
          c.attendance = { ...c.attendance, [b.date]: b.entries };
          result = c;
        } else if (identifier) {
          const index = list.findIndex((x) => x.id === identifier);
          if (index < 0) throw new Error("Record not found.");
          list[index] = { ...list[index], ...b };
          result = list[index];
        } else {
          const record = {
            ...b,
            id: crypto.randomUUID(),
            ...(kind === "classes" ? { attendance: {} } : {}),
          };
          list.push(record);
          result = record;
        }
        demoAudit(
          d,
          `${kind === "classes" ? "Class" : kind === "programmes" ? "Programme" : "Enquiry"} updated`,
          result.name || identifier,
        );
      }
      localStorage.setItem(demoKey, JSON.stringify(d));
      return result;
    }
    // Firebase transactions serialize payments and fee changes against each student's ledger.
    if (kind === "students" && method === "POST") {
      const fields = convertFields(b);
      const sid = b.studentId || id("ENC");
      if (typeof sid !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(sid))
        throw new Error(
          "Unable to prepare the student record. Please try again.",
        );
      const existing = await getDoc(ref("students", sid));
      if (existing.exists())
        return calculateStudent(existing.data(), existing.data().paidCents);
      const student = calculateStudent({
        ...fields,
        id: sid,
        createdAt: new Date().toISOString(),
        paid: 0,
      });
      const initial = validateMoney(b.initialPayment || 0, "Initial payment");
      if (initial > 0) can("payments");
      if (initial > 0)
        makePayment(
          student,
          { amount: initial, method: b.paymentMethod, date: b.paymentDate },
          currentUser!,
          "validation",
        );
      const identity = await callFunction<{
        indexNumber: string;
        email: string;
      }>("allocateStudentIdentity", {
        studentId: sid,
        firstName: student.firstName,
        lastName: student.lastName,
      });
      Object.assign(student, {
        indexNumber: identity.indexNumber,
        email: identity.email,
      });
      await runTransaction(firestore, async (tx) => {
        const current = await tx.get(ref("students", sid));
        if (current.exists()) {
          Object.assign(
            student,
            calculateStudent(current.data(), current.data().paidCents),
          );
          return;
        }
        const programme = await tx.get(ref("programmes", student.programme));
        if (!programme.exists() || !programme.data().active)
          throw new Error("Choose an active programme.");
        const p =
          initial > 0
            ? makePayment(
                student,
                {
                  amount: initial,
                  method: b.paymentMethod,
                  date: b.paymentDate,
                  reference: b.paymentReference,
                },
                currentUser!,
                id("PAY"),
              )
            : null;
        const a = event(
          "Student added",
          `${student.firstName} ${student.lastName}`,
          sid,
        );
        tx.set(ref("students", sid), {
          ...student,
          paidCents: toCents(initial),
          netFeesCents: toCents(student.netFees),
          auditId: a.id,
          ...(p ? { lastPaymentId: p.id } : {}),
        });
        tx.set(ref("activities", a.id), { ...a, loggedAt: serverTimestamp() });
        if (p)
          tx.set(ref("payments", p.id), {
            ...p,
            amountCents: toCents(p.amount),
            receivedById: currentUser!.id,
            auditId: a.id,
          });
      });
      return student;
    }
    if (kind === "students" && method === "PATCH") {
      await runTransaction(firestore, async (tx) => {
        const snapshot = await tx.get(ref("students", identifier));
        if (!snapshot.exists()) throw new Error("Student not found.");
        const old = calculateStudent(
          snapshot.data(),
          snapshot.data().paidCents,
        );
        const approvingPortalRegistration =
          Object.prototype.hasOwnProperty.call(b, "portalRegistrationStatus");
        if (
          approvingPortalRegistration &&
          (b.portalRegistrationStatus !== "Approved" ||
            old.portalRegistrationStatus !== "Submitted")
        )
          throw new Error(
            "Only submitted portal registrations can be approved.",
          );
        if (approvingPortalRegistration) {
          const a = event(
            "Portal registration approved",
            `${old.firstName} ${old.lastName}`,
            identifier,
          );
          tx.update(ref("students", identifier), {
            portalRegistrationStatus: "Approved",
            auditId: a.id,
          });
          tx.set(ref("activities", a.id), {
            ...a,
            loggedAt: serverTimestamp(),
          });
          return;
        }
        const fields = convertFields({ ...old, ...b }, old);
        if (
          !rolePermissions[currentUser!.role].includes("payments") &&
          ["totalFees", "discount", "registrationFee", "classFee"].some(
            (k) => fields[k] !== (old as unknown as Body)[k],
          )
        )
          throw new Error("Your role cannot change fees.");
        const a = event(
          "Student updated",
          `${fields.firstName} ${fields.lastName}`,
          identifier,
        );
        tx.update(ref("students", identifier), {
          ...fields,
          paidCents: snapshot.data().paidCents,
          netFeesCents: toCents(fields.totalFees) - toCents(fields.discount),
          auditId: a.id,
          updatedAt: new Date().toISOString(),
        });
        tx.set(ref("activities", a.id), { ...a, loggedAt: serverTimestamp() });
      });
      return { ok: true };
    }
    if (kind === "payments" && !identifier) {
      let result: Payment | undefined;
      await runTransaction(firestore, async (tx) => {
        const snapshot = await tx.get(ref("students", b.studentId));
        if (!snapshot.exists()) throw new Error("Student not found.");
        const s = calculateStudent(snapshot.data(), snapshot.data().paidCents);
        result = makePayment(s, b, currentUser!, id("PAY"));
        const a = event(
          "Payment received",
          `${result.studentSnapshot.name} · GH₵ ${result.amount}`,
          s.id,
        );
        tx.set(ref("payments", result.id), {
          ...result,
          amountCents: toCents(result.amount),
          receivedById: currentUser!.id,
          auditId: a.id,
        });
        tx.update(ref("students", s.id), {
          paidCents: toCents(s.paid) + toCents(result.amount),
          lastPaymentId: result.id,
          auditId: a.id,
        });
        tx.set(ref("activities", a.id), { ...a, loggedAt: serverTimestamp() });
      });
      return result;
    }
    if (kind === "payments" && action === "reverse") {
      if (String(b.reason || "").trim().length < 5)
        throw new Error("Provide a reason for this correction.");
      await runTransaction(firestore, async (tx) => {
        const snapshot = await tx.get(ref("payments", identifier));
        if (!snapshot.exists() || snapshot.data().voided)
          throw new Error("This payment cannot be reversed.");
        const p = snapshot.data();
        const student = await tx.get(ref("students", p.studentId));
        const a = event(
          "Payment reversed",
          `${p.receiptNumber} · ${b.reason}`,
          p.studentId,
        );
        tx.update(ref("payments", identifier), {
          voided: true,
          voidReason: b.reason,
          voidedBy: currentUser!.name,
          voidedAt: new Date().toISOString(),
          reversalAuditId: a.id,
        });
        tx.update(ref("students", p.studentId), {
          paidCents: student.data()!.paidCents - p.amountCents,
          lastReversalId: identifier,
          auditId: a.id,
        });
        tx.set(ref("activities", a.id), { ...a, loggedAt: serverTimestamp() });
      });
      return { ok: true };
    }
    if (kind === "payments" && action === "receipt") {
      const p = await getDoc(ref("payments", identifier));
      if (!p.exists() || p.data().voided)
        throw new Error("This receipt cannot be marked as sent.");
      const batch = writeBatch(firestore),
        a = event(
          "Receipt marked as sent",
          p.data().receiptNumber,
          p.data().studentId,
        );
      batch.update(ref("payments", identifier), {
        receiptStatus: "Sent",
        sentAt: new Date().toISOString(),
        sentBy: currentUser.id,
        deliveryAuditId: a.id,
      });
      batch.set(ref("activities", a.id), { ...a, loggedAt: serverTimestamp() });
      await batch.commit();
      return { ok: true };
    }
    if (kind === "otherPayments" && !identifier) {
      const payment = makeOtherPayment(b, currentUser!, id("OTHER"));
      const a = event(
        "Other income recorded",
        `${payment.purpose} · GH₵ ${payment.amount}`,
      );
      const batch = writeBatch(firestore);
      batch.set(ref("otherPayments", payment.id), {
        ...payment,
        amountCents: toCents(payment.amount),
        receivedById: currentUser!.id,
        auditId: a.id,
      });
      batch.set(ref("activities", a.id), {
        ...a,
        loggedAt: serverTimestamp(),
      });
      await batch.commit();
      return payment;
    }
    if (kind === "otherPayments" && action === "receipt") {
      const snapshot = await getDoc(ref("otherPayments", identifier));
      if (!snapshot.exists() || snapshot.data().receiptStatus === "Sent")
        throw new Error("This receipt cannot be marked as sent.");
      const a = event(
        "Other-income receipt marked as sent",
        snapshot.data().receiptNumber,
      );
      const batch = writeBatch(firestore);
      batch.update(ref("otherPayments", identifier), {
        receiptStatus: "Sent",
        sentAt: new Date().toISOString(),
        sentBy: currentUser!.id,
        deliveryAuditId: a.id,
      });
      batch.set(ref("activities", a.id), {
        ...a,
        loggedAt: serverTimestamp(),
      });
      await batch.commit();
      return { ok: true };
    }
    if (kind === "enquiries" && action === "convert") {
      can("students");
      let result: Student | undefined;
      const enquirySnapshot = await getDoc(ref("enquiries", identifier));
      if (!enquirySnapshot.exists() || enquirySnapshot.data().studentId)
        throw new Error("This enquiry has already been converted.");
      const enquiry = enquirySnapshot.data();
      const parts = String(enquiry.name).trim().split(/\s+/);
      const sid = `ENC-ENQUIRY-${identifier}`;
      const firstName = parts.shift() || "Student";
      const lastName = parts.join(" ") || "—";
      const identity = await callFunction<{
        indexNumber: string;
        email: string;
      }>("allocateStudentIdentity", {
        studentId: sid,
        firstName,
        lastName,
      });
      await runTransaction(firestore, async (tx) => {
        const snap = await tx.get(ref("enquiries", identifier));
        if (!snap.exists() || snap.data().studentId)
          throw new Error("This enquiry has already been converted.");
        const e = snap.data(),
          ps = await tx.get(ref("programmes", e.programme));
        if (!ps.exists() || !ps.data().active)
          throw new Error("Activate this programme first.");
        const p = ps.data();
        result = calculateStudent({
          id: sid,
          firstName,
          middleName: "",
          lastName,
          phone: e.phone,
          whatsapp: e.whatsapp,
          email: identity.email,
          indexNumber: identity.indexNumber,
          contactEmail: e.email,
          address: "",
          gender: "",
          dob: "",
          guardianName: "",
          guardianPhone: "",
          programme: e.programme,
          year: e.year,
          attending: e.attending,
          classType: "Morning",
          subjects: [],
          registrationStatus: isClassOnlyProgramme({ id: e.programme })
            ? "Not registered"
            : "Pending",
          registrationReference: "",
          previousExam: "",
          totalFees: p.registrationFee + (e.attending ? p.classFee : 0),
          registrationFee: p.registrationFee,
          classFee: e.attending ? p.classFee : 0,
          discount: 0,
          paid: 0,
          notes: e.message,
          createdAt: new Date().toISOString(),
        });
        const a = event("Enquiry converted", e.name, sid);
        tx.set(ref("students", sid), {
          ...result,
          paidCents: 0,
          netFeesCents: toCents(result.netFees),
          auditId: a.id,
        });
        tx.update(ref("enquiries", identifier), {
          status: "Converted to student",
          studentId: sid,
        });
        tx.set(ref("activities", a.id), { ...a, loggedAt: serverTimestamp() });
      });
      return result;
    }
    if (kind === "users") {
      if (identifier)
        return await callFunction("updateStaffAccess", {
          uid: identifier,
          role: b.role,
          active: b.active,
        });
      return await callFunction("createStaffAccount", b);
    }
    if (kind === "classes") {
      const state = await liveState();
      if (action !== "attendance") {
        if (!b.name || !b.teacher || !b.subject || !b.schedule)
          throw new Error(
            "Class name, subject, teacher and schedule are required.",
          );
        if (!Number.isInteger(Number(b.capacity)) || Number(b.capacity) < 1)
          throw new Error("Enter a valid capacity.");
        if ((b.studentIds || []).length > Number(b.capacity))
          throw new Error("Enrolment exceeds capacity.");
        if (
          b.programmeId &&
          !state.programmes.some((programme) => programme.id === b.programmeId)
        )
          throw new Error("Choose a valid class programme.");
        if (
          (b.studentIds || []).some(
            (sid: string) =>
              !state.students.find((s) => s.id === sid)?.attending,
          )
        )
          throw new Error("Only students attending classes may be enrolled.");
        if (
          b.programmeId &&
          (b.studentIds || []).some(
            (sid: string) =>
              state.students.find((student) => student.id === sid)
                ?.programme !== b.programmeId,
          )
        )
          throw new Error(
            "Students must belong to the class programme you selected.",
          );
      }
    }
    const collectionName = kind === "settings" ? "settings" : kind;
    const identifierToUse =
      kind === "settings" ? "school" : identifier || crypto.randomUUID();
    const old = identifier
      ? await getDoc(ref(collectionName, identifierToUse))
      : null;
    const value =
      action === "attendance"
        ? {
            ...old?.data(),
            attendance: { ...old?.data()?.attendance, [b.date]: b.entries },
          }
        : {
            ...old?.data(),
            ...b,
            id: identifierToUse,
            ...(!identifier && kind === "classes" ? { attendance: {} } : {}),
          };
    await setDoc(ref(collectionName, identifierToUse), clean(value), {
      merge: true,
    });
    await liveAudit(
      `${kind === "classes" ? "Class" : kind === "programmes" ? "Programme" : kind === "settings" ? "Settings" : "Enquiry"} updated`,
      b.name || identifierToUse,
    );
    return value;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (
      code === "auth/invalid-credential" ||
      code === "auth/wrong-password" ||
      code === "auth/user-not-found"
    )
      throw new Error(
        path === "/login"
          ? `The ${b.kind === "student" ? "index number" : "staff ID"} or password is incorrect.`
          : "The email or password is incorrect.",
      );
    if (code === "auth/operation-not-allowed")
      throw new Error(
        "Enable Email/Password sign-in in Firebase Authentication to use staff login.",
      );
    if (code === "permission-denied")
      throw new Error(
        "Firebase denied this action. Confirm that Firestore rules are deployed and your account has the correct staff role.",
      );
    if (code === "unavailable")
      throw new Error(
        "Unable to connect to Firebase. Check your connection and try again.",
      );
    throw error;
  }
}
