// Shared formatting only: safe to import in the browser and on the server.
const namePart = (value) =>
  String(value || "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 22) || "student";

export function studentEmailBase(firstName, lastName) {
  return `${namePart(firstName)}.${namePart(lastName)}@enccollege.site`;
}

export function formatStudentIndex(year, sequence) {
  if (!Number.isInteger(year) || year < 1 || year > 9999)
    throw new RangeError("Use a valid admission year.");
  if (!Number.isSafeInteger(sequence) || sequence < 1)
    throw new RangeError("Use a positive student sequence.");
  return `ENC/${year}/${String(sequence).padStart(3, "0")}`;
}
