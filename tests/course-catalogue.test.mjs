import assert from "node:assert/strict";
import { test } from "node:test";
import {
  defaultProgrammes,
  makeDemo,
  sortProgrammes,
  updateCourseCatalogue,
} from "../src/defaults.ts";

test("updating a saved catalogue preserves agreed fees and historical course references", () => {
  const legacy = [
    {
      ...defaultProgrammes.find((p) => p.id === "wassce"),
      registrationFee: 321,
      classFee: 654,
    },
    {
      ...defaultProgrammes.find((p) => p.id === "novdec"),
      name: "NOV/DEC",
      active: false,
    },
    {
      ...defaultProgrammes.find((p) => p.id === "vacation"),
      id: "remedial",
      name: "Remedial",
      classFee: 1500,
    },
  ];
  const original = structuredClone(legacy);
  const updated = updateCourseCatalogue(legacy);
  const wassce = updated.find((p) => p.id === "wassce");
  assert.equal(wassce.registrationFee, 321);
  assert.equal(wassce.classFee, 654);
  assert.equal(updated.find((p) => p.id === "novdec").active, false);
  assert.equal(updated.find((p) => p.id === "remedial").active, false);
  assert.equal(updated.find((p) => p.id === "remedial").classFee, 1500);
  assert.equal(updated.find((p) => p.id === "vacation").classFee, 0);
  assert.deepEqual(
    legacy,
    original,
    "Catalogue updates must not mutate saved records",
  );
  assert.deepEqual(
    updateCourseCatalogue(updated),
    updated,
    "Repeating the update must be safe",
  );
});

test("catalogue updates preserve custom courses and administrator changes", () => {
  const saved = defaultProgrammes.map((p) => ({
    ...p,
    description: "Configured description",
    classFee: 456,
  }));
  saved.push({ ...saved[0], id: "custom", name: "Custom course" });
  assert.deepEqual(updateCourseCatalogue(saved), saved);
  assert.deepEqual(sortProgrammes([...saved].reverse()), saved);
});

test("demo vacation students attend classes without examination registration", () => {
  const demo = makeDemo();
  assert.equal(new Set(demo.students.map((s) => s.programme)).size, 4);
  const vacationStudents = demo.students.filter(
    (s) => s.programme === "vacation",
  );
  assert.ok(vacationStudents.length > 0);
  for (const student of vacationStudents) {
    assert.equal(student.attending, true);
    assert.equal(student.registrationStatus, "Not registered");
    assert.equal(student.registrationReference, "");
    assert.equal(student.registrationFee, 0);
  }
});
