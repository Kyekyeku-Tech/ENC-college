import { FieldValue } from "firebase-admin/firestore";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { studentEmailBase, formatStudentIndex } from "./student-identity.mjs";

// Safe service errors can cross any HTTP adapter without exposing SDK context.
export class AccountServiceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "AccountServiceError";
    this.code = code;
  }
}

// Hosting adapters supply the configured Admin SDK clients and server settings.
// No Firebase Cloud Functions runtime or hosted bootstrap is needed.
export function createAccountHandlers({
  auth,
  db,
  projectId = auth.app?.options.projectId || process.env.GCLOUD_PROJECT,
  webApiKey = process.env.FIREBASE_WEB_API_KEY,
  authEmulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST,
}) {
  function signInConfig() {
    const key = webApiKey;
    if (!projectId || (!key && !authEmulatorHost))
      throw new AccountServiceError(
        "failed-precondition",
        "Sign-in configuration is missing. Configure FIREBASE_WEB_API_KEY on the server.",
      );
    const endpoint = authEmulatorHost
      ? `http://${authEmulatorHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${key || "emulator"}`
      : `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${key}`;
    return { projectId, endpoint };
  }
  const normalizeId = (value) =>
    String(value || "")
      .trim()
      .toUpperCase();
  const indexKey = (value) =>
    createHash("sha256")
      .update("STUDENT:" + normalizeId(value))
      .digest("hex");
  const staffKey = (value) =>
    createHash("sha256")
      .update("STAFF:" + normalizeId(value))
      .digest("hex");
  const validEmail = (value) =>
    typeof value === "string" &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) &&
    value.length <= 200;
  const text = (value, max = 150) =>
    typeof value === "string" ? value.trim().slice(0, max) : "";
  const emailKey = (value) =>
    createHash("sha256")
      .update("EMAIL:" + value.toLowerCase())
      .digest("hex");
  const registrationRoles = [
    "Super Admin",
    "Administrator",
    "Registration Officer",
  ];
  function studentRecordId(value) {
    if (
      typeof value !== "string" ||
      !/^[A-Za-z0-9_-]{1,100}$/.test(value) ||
      value !== value.trim()
    )
      throw new AccountServiceError(
        "invalid-argument",
        "Select a valid student record.",
      );
    return value;
  }
  function studentName(value) {
    if (
      typeof value !== "string" ||
      !value.trim() ||
      value.trim().length >= 100
    )
      throw new AccountServiceError(
        "invalid-argument",
        "First name and surname are required and must be shorter than 100 characters.",
      );
    return value.trim();
  }
  function accountPassword(value) {
    if (value === undefined) return randomBytes(15).toString("base64url");
    if (typeof value !== "string" || value.length < 12 || value.length > 128)
      throw new AccountServiceError(
        "invalid-argument",
        "Use a password of 12 to 128 characters.",
      );
    return value;
  }
  const publicIdentity = (reservation) => ({
    studentId: reservation.studentId,
    indexNumber: reservation.indexNumber,
    email: reservation.email,
    firstName: reservation.firstName,
    lastName: reservation.lastName,
    year: reservation.year,
  });
  function legacyContactEmail(profile) {
    if (typeof profile.contactEmail === "string" && profile.contactEmail.trim())
      return undefined;
    const previous =
      typeof profile.email === "string" ? profile.email.trim() : "";
    return validEmail(previous) &&
      !previous.toLowerCase().endsWith("@enccollege.site") &&
      !previous.toLowerCase().endsWith("@encacademy.org")
      ? previous
      : undefined;
  }
  async function emailOccupied(email) {
    try {
      await auth.getUserByEmail(email);
      return true;
    } catch (error) {
      if (error.code === "auth/user-not-found") return false;
      throw new AccountServiceError(
        "unavailable",
        "Student account setup is temporarily unavailable. Please retry.",
      );
    }
  }

  // The counter, email claim and retry reservation commit together. Auth reads
  // only check legacy/external email collisions; Auth writes happen afterwards.
  async function reserveStudentIdentity({
    studentId,
    firstName,
    lastName,
    reservedBy,
    allowExisting = false,
    renewEmail = false,
    previousEmail,
  }) {
    studentId = studentRecordId(studentId);
    firstName = studentName(firstName);
    lastName = studentName(lastName);
    const reservationRef = db.doc(`studentIdentityReservations/${studentId}`),
      studentRef = db.doc(`students/${studentId}`),
      admissionYear = new Date().getUTCFullYear();
    return db.runTransaction(async (tx) => {
      const [student, reserved] = await tx.getAll(studentRef, reservationRef),
        existing = reserved.data();
      if (student.exists && (!allowExisting || student.data().accountUid))
        throw new AccountServiceError(
          "already-exists",
          student.data().accountUid
            ? "This student already has a portal account."
            : "This student record already exists.",
        );
      if (existing && !allowExisting && existing.reservedBy !== reservedBy)
        throw new AccountServiceError(
          "permission-denied",
          "This student identity was reserved by another staff member.",
        );
      const changedNames =
        existing &&
        (existing.firstName !== firstName || existing.lastName !== lastName);
      if (
        existing &&
        (!renewEmail || existing.email !== previousEmail) &&
        (student.exists || !changedNames)
      )
        return publicIdentity(existing);

      const year = existing?.year || admissionYear,
        indexCounterRef = db.doc(`studentIdentityCounters/${year}`);
      let indexNumber = existing?.indexNumber,
        indexSequence;
      if (!indexNumber) {
        const counter = (await tx.get(indexCounterRef)).data();
        indexSequence =
          Number.isSafeInteger(counter?.sequence) && counter.sequence >= 0
            ? counter.sequence
            : 0;
        let found = false;
        for (let attempts = 0; attempts < 1000; attempts++) {
          indexSequence++;
          indexNumber = formatStudentIndex(year, indexSequence);
          const [mapping, profiles] = await Promise.all([
            tx.get(db.doc(`loginIdentifiers/${indexKey(indexNumber)}`)),
            tx.get(
              db
                .collection("students")
                .where("indexNumber", "==", indexNumber)
                .limit(1),
            ),
          ]);
          if (!mapping.exists && profiles.empty) {
            found = true;
            break;
          }
        }
        if (!found)
          throw new AccountServiceError(
            "resource-exhausted",
            "Student numbering needs administrator attention.",
          );
      }
      // A created profile keeps its original alias base even after a name edit.
      const base =
          existing && student.exists
            ? studentEmailBase(existing.firstName, existing.lastName)
            : studentEmailBase(firstName, lastName),
        emailCounterRef = db.doc(`studentEmailCounters/${emailKey(base)}`),
        emailCounter = (await tx.get(emailCounterRef)).data();
      let emailSequence =
          Number.isSafeInteger(emailCounter?.sequence) &&
          emailCounter.sequence >= 0
            ? emailCounter.sequence
            : 0,
        email,
        claimRef,
        foundEmail = false;
      for (let attempts = 0; attempts < 1000; attempts++) {
        emailSequence++;
        email =
          emailSequence === 1 ? base : base.replace("@", `.${emailSequence}@`);
        claimRef = db.doc(`studentEmailClaims/${emailKey(email)}`);
        const claim = await tx.get(claimRef);
        if (!claim.exists && !(await emailOccupied(email))) {
          foundEmail = true;
          break;
        }
      }
      if (!foundEmail)
        throw new AccountServiceError(
          "resource-exhausted",
          "Student email allocation needs administrator attention.",
        );
      const oldClaimRef = existing?.email
          ? db.doc(`studentEmailClaims/${emailKey(existing.email)}`)
          : undefined,
        oldClaim = oldClaimRef ? await tx.get(oldClaimRef) : undefined,
        reservation = {
          studentId,
          indexNumber,
          email,
          firstName:
            existing && student.exists ? existing.firstName : firstName,
          lastName: existing && student.exists ? existing.lastName : lastName,
          year,
          reservedBy: existing?.reservedBy || reservedBy,
          reservedAt: existing?.reservedAt || FieldValue.serverTimestamp(),
        };
      if (indexSequence !== undefined)
        tx.set(indexCounterRef, { sequence: indexSequence });
      tx.set(emailCounterRef, { sequence: emailSequence });
      if (oldClaim?.data()?.studentId === studentId) tx.delete(oldClaimRef);
      tx.create(claimRef, {
        studentId,
        email,
        reservedAt: FieldValue.serverTimestamp(),
      });
      tx.set(reservationRef, reservation);
      // Existing unlinked profiles receive the reserved identity in this same
      // transaction, so an Auth failure can be retried without a stale alias.
      if (student.exists) {
        const contactEmail = legacyContactEmail(student.data());
        tx.update(studentRef, {
          indexNumber,
          email,
          ...(contactEmail ? { contactEmail } : {}),
        });
      }
      return publicIdentity(reservation);
    });
  }

  const allocateStudentIdentity = async (request) => {
    const staff = await requireRole(request, registrationRoles);
    return reserveStudentIdentity({
      studentId: request.data?.studentId,
      firstName: request.data?.firstName,
      lastName: request.data?.lastName,
      reservedBy: staff.uid,
    });
  };
  async function requireRole(request, roles) {
    if (!request.auth)
      throw new AccountServiceError("unauthenticated", "Please sign in.");
    const snapshot = await db.doc(`staff/${request.auth.uid}`).get();
    if (
      !snapshot.exists ||
      !snapshot.data().active ||
      !roles.includes(snapshot.data().role)
    )
      throw new AccountServiceError(
        "permission-denied",
        "Your role does not allow this action.",
      );
    return { uid: request.auth.uid, ...snapshot.data() };
  }
  async function log(user, action, detail, studentId) {
    await db
      .collection("activities")
      .doc(randomUUID())
      .set({
        id: randomUUID(),
        action,
        detail,
        by: user.name,
        userId: user.uid,
        at: new Date().toISOString(),
        loggedAt: FieldValue.serverTimestamp(),
        ...(studentId ? { studentId } : {}),
      });
  }

  // Resolves index numbers on the server. Email mappings cannot be read by browsers.
  const studentSignIn = async (request) => {
    const indexNumber = normalizeId(request.data?.indexNumber),
      password = String(request.data?.password || "");
    const invalid = () =>
      new AccountServiceError(
        "unauthenticated",
        "The index number or password is incorrect.",
      );
    if (
      !/^[A-Z0-9/_-]{1,64}$/.test(indexNumber) ||
      password.length < 1 ||
      password.length > 256
    )
      throw invalid();
    const ip = request.rawRequest.ip || "unknown";
    const rateId = createHash("sha256")
      .update("LOGIN:" + ip)
      .digest("hex");
    const rateRef = db.doc(`loginAttempts/${rateId}`);
    const now = Date.now();
    await db.runTransaction(async (tx) => {
      const s = await tx.get(rateRef),
        v = s.data();
      if (v?.until > now && v.count >= 15)
        throw new AccountServiceError(
          "resource-exhausted",
          "Too many sign-in attempts. Please try again in 15 minutes.",
        );
      tx.set(rateRef, {
        count: v?.until > now ? v.count + 1 : 1,
        until: now + 15 * 60 * 1000,
        expiresAt: new Date(now + 24 * 3600000),
      });
    });
    const mapping = await db
      .doc(`loginIdentifiers/${indexKey(indexNumber)}`)
      .get();
    // The same Auth request shape is used for unknown IDs to avoid revealing account existence.
    const email = mapping.exists
      ? mapping.data().email
      : `missing-${indexKey(indexNumber).slice(0, 12)}@enc.invalid`;
    const { projectId, endpoint } = signInConfig();
    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new AccountServiceError(
        "unavailable",
        "Sign-in is temporarily unavailable. Please try again.",
      );
    }
    const result = await response.json();
    if (
      !response.ok ||
      !mapping.exists ||
      result.localId !== mapping.data().uid
    )
      throw invalid();
    const account = await db.doc(`accounts/${result.localId}`).get();
    if (
      !account.exists ||
      account.data().kind !== "student" ||
      !account.data().active
    )
      throw invalid();
    const firebaseUser = await auth.getUser(result.localId);
    if (firebaseUser.disabled) throw invalid();
    await rateRef.delete();
    // The email is released only after the real Firebase password and private
    // index mapping are verified. The browser can now complete normal Firebase
    // sign-in without requiring a service-account key for custom-token signing.
    return { email, projectId };
  };

  // Resolve staff IDs through a private index, retaining compatibility with
  // older records that are indexed after their first successful sign-in.
  const staffSignIn = async (request) => {
    const staffId = normalizeId(request.data?.staffId),
      password = String(request.data?.password || "");
    const invalid = () =>
      new AccountServiceError(
        "unauthenticated",
        "The staff ID or password is incorrect.",
      );
    if (
      !/^[A-Z0-9/_-]{1,64}$/.test(staffId) ||
      password.length < 1 ||
      password.length > 256
    )
      throw invalid();
    const rateId = createHash("sha256")
        .update("STAFFLOGIN:" + (request.rawRequest?.ip || "unknown"))
        .digest("hex"),
      rateRef = db.doc(`loginAttempts/${rateId}`),
      now = Date.now();
    await db.runTransaction(async (tx) => {
      const snapshot = await tx.get(rateRef),
        rate = snapshot.data();
      if (rate?.until > now && rate.count >= 15)
        throw new AccountServiceError(
          "resource-exhausted",
          "Too many sign-in attempts. Please try again in 15 minutes.",
        );
      tx.set(rateRef, {
        count: rate?.until > now ? rate.count + 1 : 1,
        until: now + 15 * 60 * 1000,
        expiresAt: new Date(now + 24 * 3600000),
      });
    });
    const identifierRef = db.doc(`staffIdentifiers/${staffKey(staffId)}`),
      identifier = await identifierRef.get();
    let record;
    if (identifier.exists) {
      const indexed = identifier.data(),
        candidate = indexed?.uid
          ? await db.doc(`staff/${indexed.uid}`).get()
          : undefined;
      if (
        candidate?.exists &&
        indexed.staffId &&
        normalizeId(indexed.staffId) === staffId &&
        normalizeId(candidate.data().staffId) === staffId &&
        indexed.email === candidate.data().email
      )
        record = candidate;
    } else {
      // Older staff records predate the private ID index; normalize and migrate
      // those once so future sign-ins use direct document lookups.
      const records = await db.collection("staff").get(),
        matches = records.docs.filter(
          (entry) => normalizeId(entry.data().staffId) === staffId,
        );
      if (matches.length === 1) record = matches[0];
    }
    const profile = record?.data(),
      email = validEmail(profile?.email)
        ? profile.email
        : `missing-${staffKey(staffId).slice(0, 12)}@enc.invalid`,
      { projectId, endpoint } = signInConfig();
    let response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new AccountServiceError(
        "unavailable",
        "Sign-in is temporarily unavailable. Please try again.",
      );
    }
    const result = await response.json();
    if (
      !response.ok ||
      !record ||
      profile.active !== true ||
      result.localId !== record.id
    )
      throw invalid();
    const firebaseUser = await auth.getUser(record.id);
    if (
      firebaseUser.uid !== record.id ||
      firebaseUser.disabled ||
      firebaseUser.email !== email
    )
      throw invalid();
    // A valid staff account may be missing its private identity. Link only
    // after Firebase verifies their password and UID, and recheck the profile
    // in the transaction so concurrent access changes cannot recreate access.
    await db.runTransaction(async (tx) => {
      const accountRef = db.doc(`accounts/${record.id}`),
        staffRef = db.doc(`staff/${record.id}`),
        [currentIdentifier, currentStaff, account] = await Promise.all([
          tx.get(identifierRef),
          tx.get(identifier.exists ? staffRef : db.collection("staff")),
          tx.get(accountRef),
        ]),
        currentMatches = identifier.exists
          ? []
          : currentStaff.docs.filter(
              (entry) => normalizeId(entry.data().staffId) === staffId,
            ),
        currentProfile = identifier.exists
          ? currentStaff.data()
          : currentMatches.length === 1 && currentMatches[0].id === record.id
            ? currentMatches[0].data()
            : undefined,
        identity = account.data(),
        indexed = currentIdentifier.data();
      const identityIndexValid = identifier.exists
        ? indexed?.uid === record.id &&
          normalizeId(indexed.staffId) === staffId &&
          indexed.email === email
        : !currentIdentifier.exists;
      if (
        !identityIndexValid ||
        currentProfile?.active !== true ||
        currentProfile.email !== email ||
        currentProfile.role !== profile.role ||
        normalizeId(currentProfile.staffId) !== staffId ||
        ![
          "Super Admin",
          "Administrator",
          "Accountant",
          "Registration Officer",
          "Class Coordinator",
        ].includes(currentProfile.role)
      )
        throw invalid();
      if (account.exists) {
        if (
          identity.kind !== "staff" ||
          identity.active !== true ||
          normalizeId(identity.staffId) !== staffId ||
          identity.email !== email
        )
          throw invalid();
      } else {
        const name = text(currentProfile.name);
        if (!name) throw invalid();
        tx.create(accountRef, {
          kind: "staff",
          name,
          email,
          staffId,
          active: true,
        });
      }
      if (!currentIdentifier.exists)
        tx.create(identifierRef, { uid: record.id, email, staffId });
    });
    await rateRef.delete();
    return { email, projectId };
  };

  const createStudentAccount = async (request) => {
    const staff = await requireRole(request, registrationRoles),
      studentId = studentRecordId(request.data?.studentId),
      password = accountPassword(request.data?.password);
    if (
      request.data?.email !== undefined ||
      request.data?.indexNumber !== undefined
    )
      throw new AccountServiceError(
        "invalid-argument",
        "Student email and index number are assigned automatically.",
      );
    const studentRef = db.doc(`students/${studentId}`),
      reservationRef = db.doc(`studentIdentityReservations/${studentId}`),
      [student, reserved] = await Promise.all([
        studentRef.get(),
        reservationRef.get(),
      ]);
    if (!student.exists)
      throw new AccountServiceError(
        "not-found",
        "Create the student record first.",
      );
    const profile = student.data();
    if (profile.accountUid)
      throw new AccountServiceError(
        "already-exists",
        "This student already has a portal account.",
      );
    if (
      reserved.exists &&
      (profile.indexNumber !== reserved.data().indexNumber ||
        profile.email !== reserved.data().email ||
        reserved.data().studentId !== studentId)
    )
      throw new AccountServiceError(
        "failed-precondition",
        "The student's reserved identity is inconsistent. Ask the Super Admin to resolve it.",
      );
    let identity = await reserveStudentIdentity({
      studentId,
      firstName: profile.firstName,
      lastName: profile.lastName,
      reservedBy: staff.uid,
      allowExisting: true,
    });
    const name = [profile.firstName, profile.middleName, profile.lastName]
      .filter(Boolean)
      .join(" ");
    let user;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        user = await auth.createUser({
          email: identity.email,
          password,
          displayName: name,
        });
        break;
      } catch (error) {
        if (error.code !== "auth/email-already-exists")
          throw new AccountServiceError(
            "internal",
            "Unable to create the student account.",
          );
        identity = await reserveStudentIdentity({
          studentId,
          firstName: profile.firstName,
          lastName: profile.lastName,
          reservedBy: staff.uid,
          allowExisting: true,
          renewEmail: true,
          previousEmail: identity.email,
        });
      }
    }
    if (!user)
      throw new AccountServiceError(
        "unavailable",
        "Student account creation is busy. Please retry.",
      );
    const { indexNumber, email } = identity;
    try {
      await db.runTransaction(async (tx) => {
        const identifierRef = db.doc(
            `loginIdentifiers/${indexKey(indexNumber)}`,
          ),
          [current, identifier, currentReservation] = await tx.getAll(
            studentRef,
            identifierRef,
            reservationRef,
          ),
          latest = current.data(),
          reservation = currentReservation.data();
        if (current.data()?.accountUid || identifier.exists)
          throw new AccountServiceError(
            "already-exists",
            "The student or index number already has an account.",
          );
        if (
          !current.exists ||
          latest.email !== email ||
          latest.indexNumber !== indexNumber ||
          !currentReservation.exists ||
          reservation.email !== email ||
          reservation.indexNumber !== indexNumber ||
          reservation.studentId !== studentId
        )
          throw new AccountServiceError(
            "failed-precondition",
            "The student identity changed during account creation. Please retry.",
          );
        tx.set(db.doc(`accounts/${user.uid}`), {
          kind: "student",
          name,
          email,
          studentId,
          indexNumber,
          active: true,
        });
        tx.create(identifierRef, {
          uid: user.uid,
          email,
          studentId,
          indexNumber,
        });
        tx.update(studentRef, { accountUid: user.uid, indexNumber, email });
      });
    } catch (error) {
      await auth.deleteUser(user.uid);
      throw error;
    }
    await log(
      staff,
      "Student portal account created",
      `${name} · ${indexNumber}`,
      studentId,
    );
    return { studentId, indexNumber, email, password };
  };

  const createStaffAccount = async (request) => {
    const staff = await requireRole(request, ["Super Admin"]);
    const name = text(request.data?.name),
      email = text(request.data?.email, 200).toLowerCase(),
      role = text(request.data?.role),
      staffId = normalizeId(request.data?.staffId);
    if (
      !name ||
      !validEmail(email) ||
      !/^[A-Z0-9/_-]{1,64}$/.test(staffId) ||
      ![
        "Super Admin",
        "Administrator",
        "Accountant",
        "Registration Officer",
        "Class Coordinator",
      ].includes(role)
    )
      throw new AccountServiceError(
        "invalid-argument",
        "Name, email, staff ID and a valid role are required.",
      );
    const password =
      request.data?.password || randomBytes(15).toString("base64url");
    if (
      typeof password !== "string" ||
      password.length < 12 ||
      password.length > 128
    )
      throw new AccountServiceError(
        "invalid-argument",
        "Use a password of at least 12 characters.",
      );
    let user;
    try {
      user = await auth.createUser({ email, password, displayName: name });
    } catch (error) {
      throw new AccountServiceError(
        error.code === "auth/email-already-exists"
          ? "already-exists"
          : "internal",
        error.code === "auth/email-already-exists"
          ? "This email already has an account."
          : "Unable to create the staff account.",
      );
    }
    try {
      await db.runTransaction(async (tx) => {
        const identifierRef = db.doc(`staffIdentifiers/${staffKey(staffId)}`),
          identifier = await tx.get(identifierRef),
          existing = await tx.get(db.collection("staff"));
        if (
          identifier.exists ||
          existing.docs.some(
            (record) => normalizeId(record.data().staffId) === staffId,
          )
        )
          throw new AccountServiceError(
            "already-exists",
            "This staff ID already has an account.",
          );
        tx.create(identifierRef, { uid: user.uid, email, staffId });
        tx.create(db.doc(`accounts/${user.uid}`), {
          kind: "staff",
          name,
          email,
          staffId,
          active: true,
        });
        tx.create(db.doc(`staff/${user.uid}`), {
          name,
          email,
          staffId,
          role,
          active: true,
        });
      });
    } catch (error) {
      await auth.deleteUser(user.uid);
      if (error instanceof AccountServiceError) throw error;
      throw new AccountServiceError(
        "internal",
        "Unable to assign the staff role.",
      );
    }
    await log(staff, "Staff account created", `${name} · ${role}`);
    return { name, email, staffId, password };
  };

  const updateStaffAccess = async (request) => {
    const staff = await requireRole(request, ["Super Admin"]),
      uid = text(request.data?.uid, 128),
      role = text(request.data?.role),
      active = request.data?.active;
    if (uid === staff.uid)
      throw new AccountServiceError(
        "failed-precondition",
        "Your own role and access cannot be changed here.",
      );
    if (
      !uid ||
      typeof active !== "boolean" ||
      ![
        "Super Admin",
        "Administrator",
        "Accountant",
        "Registration Officer",
        "Class Coordinator",
      ].includes(role)
    )
      throw new AccountServiceError(
        "invalid-argument",
        "Select a staff member and valid access settings.",
      );
    const s = await db.doc(`staff/${uid}`).get();
    if (!s.exists)
      throw new AccountServiceError("not-found", "Staff account not found.");
    const batch = db.batch();
    batch.update(s.ref, { role, active });
    batch.update(db.doc(`accounts/${uid}`), { active });
    await batch.commit();
    await auth.updateUser(uid, { disabled: !active });
    await auth.revokeRefreshTokens(uid);
    await log(
      staff,
      "Staff access updated",
      `${s.data().name} · ${active ? role : "Deactivated"}`,
    );
    return { ok: true };
  };

  const resetStudentPassword = async (request) => {
    const staff = await requireRole(request, ["Super Admin", "Administrator"]),
      studentId = studentRecordId(request.data?.studentId),
      password = accountPassword(request.data?.password);
    const student = await db.doc(`students/${studentId}`).get();
    if (!student.exists || !student.data().accountUid)
      throw new AccountServiceError(
        "not-found",
        "Student portal account not found.",
      );
    const profile = student.data(),
      uid = profile.accountUid;
    if (typeof uid !== "string" || uid.includes("/"))
      throw new AccountServiceError(
        "failed-precondition",
        "The student account link is invalid. Ask the Super Admin to resolve it.",
      );
    const account = await db.doc(`accounts/${uid}`).get(),
      identity = account.data();
    if (
      !account.exists ||
      identity.kind !== "student" ||
      identity.studentId !== studentId ||
      !identity.active ||
      identity.email !== profile.email ||
      identity.indexNumber !== profile.indexNumber ||
      !validEmail(identity.email) ||
      !/^[A-Z0-9/_-]{1,64}$/.test(identity.indexNumber)
    )
      throw new AccountServiceError(
        "failed-precondition",
        "The student portal account is inactive or its link is inconsistent. Ask the Super Admin to resolve it.",
      );
    const mapping = await db
        .doc(`loginIdentifiers/${indexKey(identity.indexNumber)}`)
        .get(),
      identifier = mapping.data();
    if (
      !mapping.exists ||
      identifier.uid !== uid ||
      identifier.studentId !== studentId ||
      identifier.email !== identity.email ||
      identifier.indexNumber !== identity.indexNumber
    )
      throw new AccountServiceError(
        "failed-precondition",
        "The student's index number link is inconsistent. Ask the Super Admin to resolve it.",
      );
    const firebaseUser = await auth.getUser(uid);
    if (firebaseUser.disabled || firebaseUser.email !== identity.email)
      throw new AccountServiceError(
        "failed-precondition",
        "The student Firebase account is inactive or its email is inconsistent. Ask the Super Admin to resolve it.",
      );
    await auth.updateUser(uid, { password });
    await auth.revokeRefreshTokens(uid);
    await log(staff, "Student password reset", identity.indexNumber, studentId);
    return {
      password,
      indexNumber: identity.indexNumber,
      email: identity.email,
    };
  };
  const classCoordinatorRoster = async (request) => {
    await requireRole(request, ["Class Coordinator"]);
    const snapshot = await db.collection("students").get();
    return {
      students: snapshot.docs.map((document) => {
        const student = document.data();
        return {
          id: document.id,
          firstName: text(student.firstName, 100),
          middleName: text(student.middleName, 100),
          lastName: text(student.lastName, 100),
          programme: text(student.programme, 100),
          year: text(student.year, 30),
          registrationStatus: text(student.registrationStatus, 50),
          attending: student.attending === true,
          ...(["Submitted", "Approved"].includes(
            student.portalRegistrationStatus,
          )
            ? { portalRegistrationStatus: student.portalRegistrationStatus }
            : {}),
        };
      }),
    };
  };

  return {
    allocateStudentIdentity,
    studentSignIn,
    staffSignIn,
    createStudentAccount,
    createStaffAccount,
    updateStaffAccess,
    resetStudentPassword,
    classCoordinatorRoster,
  };
}
