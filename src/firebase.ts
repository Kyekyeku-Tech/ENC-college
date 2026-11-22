import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { isLocalDevelopment, localServiceRequest } from "./local-service";
import { getFirebaseConfig } from "./firebase-config";
export const firebaseConfig = getFirebaseConfig(import.meta.env);
export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const firestore = getFirestore(firebaseApp);
export const functions = getFunctions(firebaseApp, "europe-west1");
export async function callFunction<T = any>(
  name: string,
  data: unknown,
): Promise<T> {
  if (isLocalDevelopment()) {
    const token = auth.currentUser ? await auth.currentUser.getIdToken() : null;
    return localServiceRequest<T>(`/api/functions/${name}`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify(data),
    });
  }
  const call = httpsCallable<unknown, T>(functions, name);
  return (await call(data)).data;
}
// Analytics is optional; enable only after choosing the academy's consent policy.
if (import.meta.env.VITE_FIREBASE_ANALYTICS === "true")
  import("firebase/analytics")
    .then(async ({ getAnalytics, isSupported }) => {
      if (await isSupported()) getAnalytics(firebaseApp);
    })
    .catch(() => {});
