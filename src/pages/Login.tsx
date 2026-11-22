import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  ShieldCheck,
  Sparkles,
  GraduationCap,
  UserRoundCog,
  LockKeyhole,
  ExternalLink,
} from "lucide-react";
import {
  Logo,
  Button,
  Field,
  Input,
  FormError,
  useFormAction,
} from "../components";
import { api, navigate } from "../lib";
import type { User } from "../types";
import { DEMO_ENABLED } from "../store";
const MOBILE_LOGIN_QUERY = "(max-width: 720px)";
export default function PortalLogin({
  onLogin,
  initialError,
  defaultKind,
}: {
  onLogin: (session: { user: User; demo: boolean }) => Promise<void>;
  initialError: string;
  defaultKind: "student" | "staff";
}) {
  const [kind, setKind] = useState<"student" | "staff">(() =>
      window.matchMedia(MOBILE_LOGIN_QUERY).matches ? "student" : defaultKind,
    ),
    [isMobile, setIsMobile] = useState(
      () => window.matchMedia(MOBILE_LOGIN_QUERY).matches,
    ),
    [identifier, setIdentifier] = useState(""),
    [password, setPassword] = useState(""),
    [visible, setVisible] = useState(false),
    [forgot, setForgot] = useState(false),
    [recoveryEmail, setRecoveryEmail] = useState(""),
    [resetSent, setResetSent] = useState(false),
    action = useFormAction();

  useEffect(() => {
    const mobileScreen = window.matchMedia(MOBILE_LOGIN_QUERY);
    const updateLayout = () => {
      setIsMobile(mobileScreen.matches);
      if (mobileScreen.matches && kind === "staff") {
        setKind("student");
        setIdentifier("");
        setPassword("");
        setVisible(false);
        setForgot(false);
        setResetSent(false);
      }
    };
    updateLayout();
    mobileScreen.addEventListener("change", updateLayout);
    return () => mobileScreen.removeEventListener("change", updateLayout);
  }, [kind]);

  return (
    <div className="login-page image-login">
      <section className="login-image-panel">
        <img
          src="/enc_hero_banner.png"
          alt="Students learning together on a Ghanaian school campus"
        />
        <div className="login-image-shade" />
        <button
          className="login-image-logo unstyled"
          onClick={() => navigate("/")}
        >
          <Logo light />
        </button>
        <div className="login-image-copy">
          <span>AKWAABA · WELCOME TO Enc College</span>
          <h1>
            Your future.
            <br />
            Your possibilities.
            <br />
            <em>Your portal.</em>
          </h1>
          <p>
            One place to stay connected to your
            <br />
            academic journey.
          </p>
        </div>
        <div className="login-image-footer">
          <span>Where success is assured</span>
          <span>
            Est. for your future <ArrowUpIcon />
          </span>
        </div>
      </section>
      <section className="login-form-side">
        <button className="back-public" onClick={() => navigate("/")}>
          <ArrowLeft size={15} />
          Back to academy website
        </button>
        <div className="login-form">
          {!isMobile && (
            <div className="login-tabs" role="tablist" aria-label="Portal type">
              <button
                role="tab"
                aria-selected={kind === "student"}
                className={kind === "student" ? "active" : ""}
                onClick={() => {
                  setKind("student");
                  setIdentifier("");
                  setForgot(false);
                }}
              >
                <GraduationCap size={18} />
                Student portal
              </button>
              <button
                role="tab"
                aria-selected={kind === "staff"}
                className={kind === "staff" ? "active" : ""}
                onClick={() => {
                  setKind("staff");
                  setIdentifier("");
                  setForgot(false);
                }}
              >
                <UserRoundCog size={17} />
                Staff portal
              </button>
            </div>
          )}
          <div className="eyebrow">
            {kind === "student"
              ? "YOUR ACADEMIC JOURNEY"
              : "YOUR ACADEMY WORKSPACE"}
          </div>
          <h2>{forgot ? "Need a new password?" : "Sign in."}</h2>
          <p>
            {forgot
              ? "Your academy can help you recover access."
              : `Enter your ${kind === "student" ? "index number" : "staff ID"} and password to continue.`}
          </p>
          {forgot ? (
            <>
              {kind === "student" ? (
                <div className="info-note">
                  Contact the academy administrator with your index number. They
                  can verify your identity and reset your password.
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    action.run(async () => {
                      await api("/forgot-password", { email: recoveryEmail });
                      setResetSent(true);
                    });
                  }}
                >
                  <Field label="Staff email address" required>
                    <Input
                      type="email"
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      required
                      placeholder="you@example.com"
                    />
                  </Field>
                  {resetSent && (
                    <div className="success-note">
                      If an account exists, a password reset link has been sent.
                    </div>
                  )}
                  <FormError error={action.error} />
                  <Button type="submit" loading={action.loading}>
                    Send reset link
                    <ArrowRight size={16} />
                  </Button>
                </form>
              )}
              <Button variant="secondary" onClick={() => setForgot(false)}>
                <ArrowLeft size={16} />
                Back to sign in
              </Button>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                action.run(async () =>
                  onLogin(await api("/login", { identifier, password, kind })),
                );
              }}
            >
              <Field
                label={kind === "student" ? "Index number" : "Staff ID"}
                required
              >
                <Input
                  autoComplete="username"
                  type="text"
                  required
                  pattern={"[A-Za-z0-9\\/_\\-]{1,64}"}
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder={
                    kind === "student"
                      ? `e.g. ENC/${new Date().getUTCFullYear()}/001`
                      : "e.g. ENC-STAFF-001"
                  }
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  maxLength={64}
                />
              </Field>
              <Field label="Password" required>
                <div className="password-input">
                  <input
                    required
                    type={visible ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    aria-label={visible ? "Hide password" : "Show password"}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </Field>
              <div className="login-forgot">
                <span>
                  <ShieldCheck size={14} />
                  Secure sign-in
                </span>
                <button type="button" onClick={() => setForgot(true)}>
                  Forgot password?
                </button>
              </div>
              <FormError error={action.error || initialError} />
              <Button type="submit" loading={action.loading}>
                Sign in
                <ArrowRight size={18} />
              </Button>
            </form>
          )}
          {DEMO_ENABLED && (
            <>
              <div className="login-divider">
                <span>EXPLORE Enc College</span>
              </div>
              <Button
                variant="secondary"
                className="demo-btn"
                loading={action.loading}
                onClick={() =>
                  action.run(async () => onLogin(await api("/demo", { kind })))
                }
              >
                <Sparkles size={17} />
                Try the {kind === "student" ? "student" : "staff"} demo
                <ArrowRight size={16} />
              </Button>
              <p className="demo-caption">
                A preview with sample data. No account required.
              </p>
            </>
          )}
          <div className="login-security">
            <LockKeyhole size={14} />
            Your information is protected with Kyetech
          </div>
        </div>
        <p className="login-copyright">
          © {new Date().getFullYear()} Enc College. All rights reserved.
        </p>
      </section>
    </div>
  );
}
function ArrowUpIcon() {
  return <ExternalLink size={13} />;
}
