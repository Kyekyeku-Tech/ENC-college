import { spawnSync } from "node:child_process";
import { getFirebaseProjectId } from "./firebase-env.mjs";
const cli = "node_modules/firebase-tools/lib/bin/firebase.js";
const project = getFirebaseProjectId();
for (const [label, args] of [
  ["Project", ["projects:list", "--json"]],
  ["Firestore", ["firestore:databases:list", "--project", project, "--json"]],
  ["Functions", ["functions:list", "--project", project, "--json"]],
]) {
  const r = spawnSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
    windowsHide: true,
  });
  try {
    const result = JSON.parse(r.stdout);
    if (result.status !== "success") {
      console.log(
        `${label}: ${result.error || "Requires setup or authentication"}`,
      );
      continue;
    }
    if (label === "Project") {
      const p = result.result.find((p) => p.projectId === project);
      console.log(
        "Project: " +
          JSON.stringify(
            p
              ? {
                  projectId: p.projectId,
                  displayName: p.displayName,
                  projectNumber: p.projectNumber,
                }
              : { accessible: false },
          ),
      );
    } else console.log(label + ": " + JSON.stringify(result.result));
  } catch {
    console.log(`${label}: status check unavailable (no credentials printed).`);
  }
}
