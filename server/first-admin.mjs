import { randomUUID } from "node:crypto";

export class SetupError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "SetupError";
    this.code = code;
  }
}

export function validateFirstAdmin(data) {
  const name = typeof data?.name === "string" ? data.name.trim() : "";
  const email =
    typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
  const staffId =
    typeof data?.staffId === "string" ? data.staffId.trim().toUpperCase() : "";
  const password = data?.password;
  if (!name || name.length > 150)
    throw new SetupError(
      "invalid-argument",
      "Enter your full name (up to 150 characters).",
    );
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200)
    throw new SetupError("invalid-argument", "Enter a valid email address.");
  if (!/^[A-Z0-9/_-]{1,64}$/.test(staffId))
    throw new SetupError(
      "invalid-argument",
      "Use letters, numbers, dashes, underscores or slashes in the staff ID.",
    );
  if (
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128
  )
    throw new SetupError(
      "invalid-argument",
      "Use a password of 12 to 128 characters.",
    );
  return { name, email, staffId, password };
}

// The permanent lock and role assignment commit together. Even two local dev
// servers cannot both bootstrap a Super Admin for this project.
export function createFirstAdminService({
  auth,
  db,
  defaultSettings,
  defaultProgrammes,
  serverTimestamp = () => new Date(),
}) {
  const lockRef = db.doc("internalBootstrap/firstAdmin");
  const staffQuery = db.collection("staff").limit(1);
  const accountQuery = db
    .collection("accounts")
    .where("kind", "==", "staff")
    .limit(1);

  async function status() {
    const [lock, staff, accounts] = await Promise.all([
      lockRef.get(),
      staffQuery.get(),
      accountQuery.get(),
    ]);
    const completed = lock.exists || !staff.empty || !accounts.empty;
    return { available: !completed, completed };
  }

  async function create(data) {
    const values = validateFirstAdmin(data);
    if (!(await status()).available)
      throw new SetupError(
        "failed-precondition",
        "Initial admin setup is already complete. Sign in with your staff ID.",
      );
    let user;
    try {
      user = await auth.createUser({
        email: values.email,
        password: values.password,
        displayName: values.name,
        disabled: false,
      });
    } catch (error) {
      if (error.code === "auth/email-already-exists")
        throw new SetupError(
          "already-exists",
          "This email already has a Firebase account. Use another email or resolve the existing account in Firebase Authentication.",
        );
      if (
        error.code === "auth/invalid-password" ||
        error.code === "auth/password-does-not-meet-requirements"
      )
        throw new SetupError(
          "invalid-argument",
          "This password does not meet your Firebase password policy.",
        );
      throw new SetupError(
        "unavailable",
        "Unable to create your Firebase account. Check Authentication configuration and server project access.",
      );
    }
    try {
      await db.runTransaction(async (tx) => {
        const settingsRef = db.doc("settings/school");
        const programmeRefs = defaultProgrammes.map((p) =>
          db.doc(`programmes/${p.id}`),
        );
        const [lock, staff, accounts, settings, ...programmes] =
          await Promise.all([
            tx.get(lockRef),
            tx.get(staffQuery),
            tx.get(accountQuery),
            tx.get(settingsRef),
            ...programmeRefs.map((ref) => tx.get(ref)),
          ]);
        if (lock.exists || !staff.empty || !accounts.empty)
          throw new SetupError(
            "failed-precondition",
            "Initial admin setup is already complete. Sign in with your staff ID.",
          );
        const { name, email, staffId } = values;
        tx.create(lockRef, {
          uid: user.uid,
          completed: true,
          createdAt: serverTimestamp(),
        });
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
          role: "Super Admin",
          active: true,
        });
        if (!settings.exists)
          tx.create(settingsRef, structuredClone(defaultSettings));
        programmeRefs.forEach((ref, i) => {
          if (!programmes[i].exists)
            tx.create(ref, {
              ...structuredClone(defaultProgrammes[i]),
              registrationFee: 0,
              classFee: 0,
            });
        });
        const activityId = randomUUID();
        tx.create(db.doc(`activities/${activityId}`), {
          id: activityId,
          action: "Initial administrator created",
          detail: `${name} · Super Admin`,
          by: name,
          userId: user.uid,
          at: new Date().toISOString(),
          loggedAt: serverTimestamp(),
        });
      });
    } catch (error) {
      try {
        await auth.deleteUser(user.uid);
      } catch {
        throw new SetupError(
          "internal",
          "Setup did not finish and the new account could not be removed automatically. Ask your Firebase project administrator to resolve it before retrying.",
        );
      }
      if (error instanceof SetupError) throw error;
      throw new SetupError(
        "unavailable",
        "Setup could not save the administrator role. Check Firestore availability and server project permissions, then try again.",
      );
    }
    return { created: true, email: values.email };
  }

  return { status, create };
}
