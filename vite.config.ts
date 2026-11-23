import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { getFirebaseConfig } from "./src/firebase-config";
// @ts-expect-error The local-only middleware is a Node ESM module.
import localAdminSetup from "./server/dev-admin.mjs";
// @ts-expect-error The build-only plugin is a Node ESM module.
import pwaPlugin from "./scripts/pwa-plugin.mjs";
export default defineConfig(({ command, mode }) => {
  if (command === "build")
    getFirebaseConfig(loadEnv(mode, process.cwd(), "VITE_"));
  return {
    plugins: [react(), localAdminSetup(), pwaPlugin()],
    server: { host: "127.0.0.1", port: 5173 },
    build: {
      chunkSizeWarningLimit: 650,
      rollupOptions: {
        output: {
          manualChunks: {
            charts: ["recharts"],
            pdf: ["jspdf"],
            firebase: ["firebase/app", "firebase/auth", "firebase/firestore"],
          },
        },
      },
    },
  };
});
