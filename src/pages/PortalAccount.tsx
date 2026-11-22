import { useState } from "react";
import {
  KeyRound,
  Check,
  Copy,
  ShieldCheck,
  UserRoundPlus,
  Eye,
  EyeOff,
} from "lucide-react";
import { useApp } from "../context";
import {
  Modal,
  Field,
  Select,
  Button,
  FormError,
  useFormAction,
} from "../components";
import { callFunction } from "../firebase";
import { studentEmailBase } from "../../functions/student-identity.mjs";
import type { Student } from "../types";
import { fullName, studentNumber } from "../lib";

type Credentials = { email: string; indexNumber: string; password: string };

export default function PortalAccount({
  student,
  onClose,
}: {
  student: Student;
  onClose: () => void;
}) {
  const { refresh, notify, demo, user } = useApp();
  const [passwordMode, setPasswordMode] = useState("generate");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [credentials, setCredentials] = useState<Credentials | null>(null);
  const [copied, setCopied] = useState(false);
  const action = useFormAction();
  const linked = !!student.accountUid;
  const canReset = ["Super Admin", "Administrator"].includes(user.role);

  return (
    <Modal
      title={linked ? "Student portal access" : "Create student portal account"}
      subtitle={fullName(student) + " · " + studentNumber(student)}
      onClose={onClose}
    >
      {credentials ? (
        <>
          <div className="success-note">
            <Check size={18} />
            Portal access is ready. Share these credentials privately with the
            student.
          </div>
          <div className="credentials-card">
            <div>
              <span>Index number</span>
              <strong>{credentials.indexNumber}</strong>
            </div>
            <div>
              <span>Student email</span>
              <strong>{credentials.email}</strong>
            </div>
            <div>
              <span>New password</span>
              <strong className="credential-password">
                {credentials.password}
              </strong>
            </div>
          </div>
          <p className="small-copy">
            The student signs in with their index number and password. This
            password is only shown here. Contact the academy for password
            recovery.
          </p>
          <div className="modal-actions">
            <Button
              variant="secondary"
              onClick={() =>
                action.run(async () => {
                  await navigator.clipboard.writeText(
                    `Enc College student portal\nIndex number: ${credentials.indexNumber}\nStudent email: ${credentials.email}\nPassword: ${credentials.password}\nSign in: ${window.location.origin}/portal`,
                  );
                  setCopied(true);
                })
              }
            >
              <Copy size={15} />
              {copied ? "Copied" : "Copy credentials"}
            </Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </>
      ) : (
        <>
          <div className="info-note">
            <ShieldCheck size={18} />
            {linked
              ? "This student has a linked portal account."
              : "The student's index number and school email are assigned automatically."}
          </div>
          <div className="credentials-card">
            <div>
              <span>Index number</span>
              <strong>{student.indexNumber || "Assigned automatically"}</strong>
            </div>
            <div>
              <span>Student email</span>
              <strong>
                {student.indexNumber || linked
                  ? student.email
                  : studentEmailBase(student.firstName, student.lastName)}
              </strong>
            </div>
          </div>
          <p className="small-copy">
            School email addresses identify portal accounts. Password recovery
            is handled by the academy administrator.
          </p>
          {linked && !canReset ? (
            <p className="small-copy">
              Ask an administrator to reset this student's password.
            </p>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                action.run(async () => {
                  if (demo)
                    throw new Error(
                      "Portal accounts and passwords are managed in the live academy workspace.",
                    );
                  const result = await callFunction<Credentials>(
                    linked ? "resetStudentPassword" : "createStudentAccount",
                    {
                      studentId: student.id,
                      ...(passwordMode === "custom" ? { password } : {}),
                    },
                  );
                  setCredentials(result);
                  setPassword("");
                  await refresh();
                  notify(
                    linked
                      ? "Student password updated."
                      : "Student portal account created.",
                  );
                });
              }}
            >
              <Field label={linked ? "Reset password" : "Initial password"}>
                <Select
                  value={passwordMode}
                  onChange={(event) => {
                    setPasswordMode(event.target.value);
                    setPassword("");
                    setVisible(false);
                  }}
                >
                  <option value="generate">Generate a secure password</option>
                  <option value="custom">Create a password</option>
                </Select>
              </Field>
              {passwordMode === "custom" && (
                <Field label="New password" required>
                  <div className="password-input">
                    <input
                      required
                      type={visible ? "text" : "password"}
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="At least 12 characters"
                    />
                    <button
                      type="button"
                      aria-label={
                        visible ? "Hide new password" : "Show new password"
                      }
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </Field>
              )}
              {linked && (
                <p className="small-copy">
                  Resetting the password also revokes existing sessions. Share
                  the replacement password privately.
                </p>
              )}
              <FormError error={action.error} />
              <div className="modal-actions">
                <Button type="button" variant="secondary" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="submit" loading={action.loading}>
                  {linked ? (
                    <KeyRound size={16} />
                  ) : (
                    <UserRoundPlus size={16} />
                  )}
                  {linked ? "Reset student password" : "Create portal account"}
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </Modal>
  );
}
