import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  UserRoundCog,
} from "lucide-react";
import {
  Button,
  Field,
  FormError,
  Input,
  Logo,
  useFormAction,
} from "../components";
import { api, navigate } from "../lib";
import { isLocalDevelopment, localServiceRequest } from "../local-service";
import type { User } from "../types";
import "../setup.css";

type SetupStatus = {
  available: boolean;
  completed: boolean;
  csrfToken?: string;
};

function PasswordInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} required>
      <div className="password-input">
        <input
          required
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          placeholder={
            label === "Password"
              ? "At least 12 characters"
              : "Repeat your password"
          }
        />
        <button
          type="button"
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
    </Field>
  );
}

export default function StaffSignup({
  onLogin,
}: {
  onLogin: (session: { user: User; demo: boolean }) => Promise<void>;
}) {
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [checking, setChecking] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [staffId, setStaffId] = useState("ENC-STAFF-001");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [createdEmail, setCreatedEmail] = useState("");
  const action = useFormAction();

  async function checkStatus() {
    setChecking(true);
    setStatusError("");
    try {
      if (!isLocalDevelopment()) {
        setStatus({ available: false, completed: false });
        return;
      }
      setStatus(await localServiceRequest<SetupStatus>("/api/setup/status"));
    } catch (error) {
      setStatusError(
        error instanceof Error
          ? error.message
          : "Unable to check setup status.",
      );
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void checkStatus();
  }, []);

  return (
    <div className="login-page image-login setup-page">
      <section className="login-image-panel">
        <img
          src="/enc_hero_banner.png"
          alt="Students learning together on a school campus"
        />
        <div className="login-image-shade" />
        <button
          className="login-image-logo unstyled"
          onClick={() => navigate("/")}
        >
          <Logo light />
        </button>
        <div className="login-image-copy">
          <span>Enc College · YOUR SCHOOL, CONNECTED</span>
          <h1>
            Your academy.
            <br />
            Your workspace.
            <br />
            <em>Your next step.</em>
          </h1>
          <p>
            Students, registrations and payments.
            <br />
            Ready for your team.
          </p>
        </div>
      </section>
      <section className="login-form-side">
        <button className="back-public" onClick={() => navigate("/")}>
          <ArrowLeft size={15} />
          Back to academy website
        </button>
        <div className="login-form setup-form">
          <span className="setup-icon">
            <UserRoundCog size={23} />
          </span>
          <div className="eyebrow">FIRST ADMINISTRATOR</div>
          <h2>
            {status?.completed
              ? "Setup is complete."
              : "Your workspace starts here."}
          </h2>
          {checking ? (
            <p role="status">Checking administrator setup…</p>
          ) : statusError ? (
            <>
              <FormError error={statusError} />
              <Button variant="secondary" onClick={checkStatus}>
                Try again
              </Button>
            </>
          ) : !status?.available ? (
            <>
              <p>
                {status?.completed
                  ? "An administrator account already exists. Sign in to manage your academy."
                  : "Open this setup page from the academy’s local development server to create its first administrator."}
              </p>
              <Button onClick={() => navigate("/admin")}>
                Go to staff sign-in
                <ArrowRight size={17} />
              </Button>
            </>
          ) : (
            <>
              <p>
                Create your Super Admin account. Then add staff and students
                from your portal.
              </p>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  action.run(async () => {
                    if (!createdEmail && password !== confirmation)
                      throw new Error("The passwords do not match.");
                    if (!createdEmail) {
                      const result = await localServiceRequest<{
                        created: boolean;
                        email: string;
                      }>("/api/setup/admin", {
                        method: "POST",
                        headers: {
                          "X-ENC-Setup-Token": status.csrfToken || "",
                        },
                        body: JSON.stringify({
                          name,
                          email,
                          staffId,
                          password,
                        }),
                      });
                      setCreatedEmail(result.email);
                    }
                    await onLogin(
                      await api("/login", {
                        kind: "staff",
                        identifier: staffId.trim().toUpperCase(),
                        password,
                      }),
                    );
                  });
                }}
              >
                <div className="setup-identity-row">
                  <Field label="Full name" required>
                    <Input
                      required
                      autoComplete="name"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      maxLength={150}
                      readOnly={!!createdEmail}
                      placeholder="Your full name"
                    />
                  </Field>
                  <Field label="Staff ID" required>
                    <Input
                      required
                      value={staffId}
                      onChange={(event) => setStaffId(event.target.value)}
                      pattern={"[A-Za-z0-9\\/_\\-]{1,64}"}
                      maxLength={64}
                      readOnly={!!createdEmail}
                    />
                  </Field>
                </div>
                <Field label="Email address" required>
                  <Input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    maxLength={200}
                    readOnly={!!createdEmail}
                    placeholder="you@example.com"
                  />
                </Field>
                <div className="setup-password-row">
                  <PasswordInput
                    label="Password"
                    value={password}
                    onChange={setPassword}
                  />
                  <PasswordInput
                    label="Confirm password"
                    value={confirmation}
                    onChange={setConfirmation}
                  />
                </div>
                {createdEmail && (
                  <div className="success-note">
                    Your account has been created. Use your password to open the
                    admin portal.
                  </div>
                )}
                <FormError error={action.error} />
                <Button type="submit" loading={action.loading}>
                  {createdEmail
                    ? "Open admin portal"
                    : "Create administrator account"}
                  <ArrowRight size={18} />
                </Button>
              </form>
              <div className="setup-note">
                <ShieldCheck size={18} />
                <p>
                  This signup closes after the first administrator is created.
                  Additional accounts are created inside the admin portal.
                </p>
              </div>
            </>
          )}
        </div>
        <p className="login-copyright">
          © {new Date().getFullYear()} Enc College. All rights reserved.
        </p>
      </section>
    </div>
  );
}
