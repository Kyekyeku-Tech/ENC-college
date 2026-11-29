import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { createAccountHandlers } from "./account-handlers.mjs";

// Compatibility for local tools that previously called exportedFunction.run().
// These are plain account operations, not Firebase Cloud Functions exports.
const app =
  getApps().find((entry) => entry.name === "[DEFAULT]") || initializeApp();
const handlers = createAccountHandlers({
  auth: getAuth(app),
  db: getFirestore(app),
});

export const allocateStudentIdentity = {
  run: handlers.allocateStudentIdentity,
};
export const studentSignIn = { run: handlers.studentSignIn };
export const staffSignIn = { run: handlers.staffSignIn };
export const createStudentAccount = { run: handlers.createStudentAccount };
export const createStaffAccount = { run: handlers.createStaffAccount };
export const updateStaffAccess = { run: handlers.updateStaffAccess };
export const resetStudentPassword = { run: handlers.resetStudentPassword };
export const classCoordinatorRoster = { run: handlers.classCoordinatorRoster };
