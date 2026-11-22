import { loadEnvFile } from "node:process";

// Existing environment variables win. Files are always resolved from the repo,
// so maintenance scripts work even when launched from another directory.
let loaded = false;
function loadFirebaseEnv() {
  if (loaded) return;
  for (const name of [".env.local", ".env"]) {
    try {
      loadEnvFile(new URL(`../${name}`, import.meta.url));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  loaded = true;
}

export function getFirebaseProjectId() {
  loadFirebaseEnv();
  const projectId =
    process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  if (!projectId?.trim())
    throw new Error(
      "The configured Firebase project is missing. Set FIREBASE_PROJECT_ID or VITE_FIREBASE_PROJECT_ID in .env.local or the environment.",
    );
  return projectId;
}
