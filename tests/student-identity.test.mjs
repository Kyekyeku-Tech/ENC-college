import assert from "node:assert/strict";
import { test } from "node:test";
import {
  studentEmailBase,
  formatStudentIndex,
} from "../functions/student-identity.mjs";

test("student aliases normalize name punctuation and accents", () => {
  assert.equal(
    studentEmailBase("  Amá  ", "O'Wusu-Smith"),
    "ama.owususmith@enccollege.site",
  );
  assert.equal(
    studentEmailBase("Kwame Junior", "Mensah"),
    "kwamejunior.mensah@enccollege.site",
  );
  assert.equal(studentEmailBase("李", "王"), "student.student@enccollege.site");
  const base = studentEmailBase("a".repeat(99), "b".repeat(99));
  assert.ok(base.split("@")[0].length + 17 <= 64);
});
test("student indexes use at least three digits and never wrap", () => {
  assert.equal(formatStudentIndex(2026, 1), "ENC/2026/001");
  assert.equal(formatStudentIndex(2026, 999), "ENC/2026/999");
  assert.equal(formatStudentIndex(2026, 1000), "ENC/2026/1000");
  assert.throws(() => formatStudentIndex(2026, 0), RangeError);
  assert.throws(() => formatStudentIndex("2026", 1), RangeError);
  assert.throws(
    () => formatStudentIndex(2026, Number.MAX_SAFE_INTEGER + 1),
    RangeError,
  );
});
