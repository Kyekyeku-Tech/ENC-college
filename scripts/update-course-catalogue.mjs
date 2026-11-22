import {
  applicationDefault,
  initializeApp,
  deleteApp,
} from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { updateCourseCatalogue } from "../src/defaults.ts";
import { getLocalFirebaseCredential } from "./firebase-cli-credential.mjs";
import { getFirebaseProjectId } from "./firebase-env.mjs";

const projectId = getFirebaseProjectId();
const apply = process.argv.includes("--apply");
const { credential, firestoreAuth } = await getLocalFirebaseCredential(
  applicationDefault,
  projectId,
);
const app = initializeApp({ projectId, credential }, "course-catalogue-update");
const db = getFirestore(app);
if (firestoreAuth) db.settings({ auth: firestoreAuth });

function changesFor(snapshot) {
  const saved = snapshot.docs.map((doc) => ({ ...doc.data(), id: doc.id }));
  return updateCourseCatalogue(saved)
    .filter((course) => {
      const previous = saved.find((p) => p.id === course.id);
      return !previous || JSON.stringify(previous) !== JSON.stringify(course);
    })
    .map((course) => ({
      course,
      create: !saved.some((p) => p.id === course.id),
    }));
}

try {
  const collection = db.collection("programmes");
  const changes = apply
    ? await db.runTransaction(async (tx) => {
        const changes = changesFor(await tx.get(collection));
        for (const { course, create } of changes) {
          const ref = collection.doc(course.id);
          if (create) tx.create(ref, course);
          else if (course.id === "remedial") tx.update(ref, { active: false });
          else tx.update(ref, { name: course.name });
        }
        return changes;
      })
    : changesFor(await collection.get());
  const snapshot = await collection.get();
  console.log(
    JSON.stringify(
      {
        projectId,
        applied: apply,
        changes: changes.map(({ course, create }) => ({
          id: course.id,
          name: course.name,
          action: create
            ? "create"
            : course.id === "remedial"
              ? "retire"
              : "rename",
          registrationFee: course.registrationFee,
          classFee: course.classFee,
        })),
        activeCourses: snapshot.docs
          .filter((doc) => doc.data().active)
          .map((doc) => ({ id: doc.id, name: doc.data().name })),
      },
      null,
      2,
    ),
  );
} finally {
  await db.terminate();
  await deleteApp(app);
}
