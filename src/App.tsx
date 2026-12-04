import { Component, useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  LayoutDashboard,
  Users,
  UserPlus,
  BookOpen,
  Wallet,
  Coins,
  Receipt,
  GraduationCap,
  MessageSquare,
  ChartNoAxesCombined,
  UserRoundCog,
  Settings as SettingsIcon,
  LogOut,
  Search,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Menu,
  X,
  ShieldCheck,
  ArrowRight,
  LockKeyhole,
  Mail,
  Eye,
  EyeOff,
  KeyRound,
  Sparkles,
} from "lucide-react";
import { api, navigate, fullName, displayStaffName } from "./lib";
import {
  Logo,
  Avatar,
  Button,
  FormError,
  Toast,
  Modal,
  Empty,
  useFormAction,
} from "./components";
import { Context, useApp } from "./context";
import type { State, User } from "./types";
import Dashboard from "./pages/Dashboard";
import { Students, Registration, StudentProfile } from "./pages/Students";
import { Payments, OtherFinances, Receipts } from "./pages/Finance";
import {
  Programmes,
  Classes,
  ClassRoster,
  Enquiries,
  Reports,
  Staff,
  Settings,
} from "./pages/Management";
import PublicSite from "./pages/Public";
import PortalLogin from "./pages/Login";
import StudentPortal from "./pages/StudentPortal";
import StaffSignup from "./pages/StaffSignup";

const navigation = [
  { name: "Overview", path: "/admin", icon: LayoutDashboard },
  { name: "Students", path: "/admin/students", icon: Users },
  {
    name: "Student registration",
    path: "/admin/register",
    icon: UserPlus,
    permission: "students",
  },
  { name: "Programmes", path: "/admin/programmes", icon: BookOpen },
  {
    name: "Payments & fees",
    path: "/admin/payments",
    icon: Wallet,
    permission: "payments",
  },
  {
    name: "Other finances",
    path: "/admin/other-finances",
    icon: Coins,
    permission: "payments",
  },
  {
    name: "Receipts",
    path: "/admin/receipts",
    icon: Receipt,
    permission: "receipts",
  },
  { name: "Classes", path: "/admin/classes", icon: GraduationCap },
  {
    name: "Enquiries",
    path: "/admin/enquiries",
    icon: MessageSquare,
    permission: "enquiries",
  },
  {
    name: "Reports & analytics",
    path: "/admin/reports",
    icon: ChartNoAxesCombined,
    permission: "reports",
  },
  {
    name: "Staff & users",
    path: "/admin/staff",
    icon: UserRoundCog,
    permission: "staff",
  },
  {
    name: "Settings",
    path: "/admin/settings",
    icon: SettingsIcon,
    permission: "settings",
  },
];
class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="startup">
        <Logo />
        <h2>Let’s get you back on track.</h2>
        <p>The page encountered an error. Your saved records are safe.</p>
        <Button onClick={() => window.location.reload()}>
          Reload workspace
        </Button>
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function App() {
  return (
    <ErrorBoundary>
      <Application />
    </ErrorBoundary>
  );
}
function Application() {
  const normalizePath = (value: string) =>
      value === "/" ? "/" : value.replace(/\/+$/, ""),
    [path, setPath] = useState(normalizePath(window.location.pathname)),
    [user, setUser] = useState<User | null>(null),
    [data, setData] = useState<State | null>(null),
    [demo, setDemo] = useState(false),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(""),
    [toast, setToast] = useState<{ text: string; error?: boolean } | null>(
      null,
    );
  const notify = useCallback(
      (text: string, error = false) => setToast({ text, error }),
      [],
    ),
    closeToast = useCallback(() => setToast(null), []);
  useEffect(() => {
    const handler = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener("popstate", handler);
    return () => window.removeEventListener("popstate", handler);
  }, []);
  useEffect(() => {
    if (path === "/project" || path === "/project.html")
      window.location.replace("/project/index.html");
  }, [path]);
  const privatePage =
    path.startsWith("/admin") ||
    path.startsWith("/portal") ||
    path === "/login";
  const portalPreviewId = path.match(
    /^\/admin\/students\/([^/]+)\/portal-preview$/,
  )?.[1];
  const refresh = useCallback(async () => {
    const next = await api<State>("/state");
    setData(next);
  }, []);
  useEffect(() => {
    if (!privatePage) {
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    api("/session")
      .then(async (session) => {
        const next = await api<State>("/state");
        if (active) {
          setUser(session.user);
          setDemo(session.demo);
          setData(next);
          setLoadError("");
        }
      })
      .catch((error) => {
        if (active) {
          setUser(null);
          setData(null);
          if (!error.message.includes("sign in")) setLoadError(error.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [privatePage]);
  const onLogin = async (session: { user: User; demo: boolean }) => {
    setUser(session.user);
    setDemo(session.demo);
    await refresh();
    setLoadError("");
    navigate(
      session.user.role === "Student"
        ? "/portal"
        : session.user.role === "Class Coordinator"
          ? "/admin/classes"
          : "/admin",
    );
  };
  const logout = async () => {
    await api("/logout", {});
    setUser(null);
    setData(null);
    navigate("/admin");
  };
  return (
    <>
      {path === "/staff-signup" ? (
        <StaffSignup onLogin={onLogin} />
      ) : !privatePage ? (
        <PublicSite path={path} notify={notify} />
      ) : loading ? (
        <div className="startup" role="status" aria-live="polite">
          <Logo />
          <div className="startup-dots" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
          <p>Opening your workspace…</p>
        </div>
      ) : !user || !data ? (
        <PortalLogin
          onLogin={onLogin}
          initialError={loadError}
          defaultKind={path === "/portal" ? "student" : "staff"}
        />
      ) : (
        <Context.Provider value={{ data, user, demo, refresh, notify, logout }}>
          {user.role === "Student" ? (
            <StudentPortal />
          ) : portalPreviewId &&
            ["Super Admin", "Administrator"].includes(user.role) ? (
            <StudentPortal
              previewStudentId={portalPreviewId}
              onExitPreview={() =>
                navigate(`/admin/students/${portalPreviewId}`)
              }
            />
          ) : (
            <Shell
              path={
                portalPreviewId
                  ? `/admin/students/${portalPreviewId}`
                  : user.role === "Class Coordinator" && path === "/admin"
                    ? "/admin/classes"
                    : path
              }
            />
          )}
        </Context.Provider>
      )}
      <Toast message={toast} onClose={closeToast} />
    </>
  );
}
function Login({
  onLogin,
  initialError,
}: {
  onLogin: (session: { user: User; demo: boolean }) => Promise<void>;
  initialError: string;
}) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [visible, setVisible] = useState(false),
    [forgot, setForgot] = useState(false),
    [resetSent, setResetSent] = useState(false);
  const action = useFormAction();
  return (
    <div className="login-page">
      <div className="login-story">
        <button className="unstyled" onClick={() => navigate("/")}>
          <Logo light />
        </button>
        <div className="login-story-content">
          <span className="pill-light">
            <Sparkles size={14} /> BUILT FOR BRIGHTER FUTURES
          </span>
          <h1>
            Great education.
            <br />
            Beautifully
            <br />
            <em>organised.</em>
          </h1>
          <p>
            Less paperwork. More possibilities.
            <br />
            Everything your academy needs, in one place.
          </p>
          <div className="login-preview">
            <div className="preview-icon">
              <GraduationCap size={28} />
            </div>
            <div>
              <strong>A little clarity goes a long way.</strong>
              <p>Students, registrations, classes & payments.</p>
            </div>
            <ShieldCheck size={25} />
          </div>
        </div>
        <div className="login-story-footer">
          Enc College <span>Where success is assured</span>
        </div>
      </div>
      <div className="login-form-side">
        <button className="back-public" onClick={() => navigate("/")}>
          <ExternalLink size={15} /> Visit academy website
        </button>
        <div className="login-form">
          <div className="login-icon">
            <LockKeyhole size={26} />
          </div>
          <div className="eyebrow">YOUR ACADEMY WORKSPACE</div>
          <h2>{forgot ? "Reset your password" : "Welcome back."}</h2>
          <p>
            {forgot
              ? "We’ll send a secure reset link to your staff email."
              : "Sign in to keep your academy moving forward."}
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              action.run(async () => {
                if (forgot) {
                  await api("/forgot-password", { email });
                  setResetSent(true);
                } else await onLogin(await api("/login", { email, password }));
              });
            }}
          >
            <label className="field">
              <span>Email address</span>
              <div className="input-icon">
                <Mail size={17} />
                <input
                  required
                  type="email"
                  placeholder="you@youracademy.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="username"
                />
              </div>
            </label>
            {!forgot && (
              <label className="field">
                <span>Password</span>
                <div className="input-icon">
                  <LockKeyhole size={17} />
                  <input
                    required
                    type={visible ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    aria-label={visible ? "Hide password" : "Show password"}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </label>
            )}
            <FormError error={action.error || initialError} />
            {resetSent && (
              <div className="success-note">
                If an account exists for this email, a reset link has been sent.
              </div>
            )}
            <Button type="submit" loading={action.loading}>
              {forgot ? "Send reset link" : "Sign in to your workspace"}
              <ArrowRight size={17} />
            </Button>
            <button
              type="button"
              className="text-link forgot-link"
              onClick={() => {
                setForgot(!forgot);
                setResetSent(false);
              }}
            >
              {forgot ? "Back to sign in" : "Forgot your password?"}
            </button>
          </form>
          <div className="login-divider">
            <span>NEW HERE?</span>
          </div>
          <Button
            variant="secondary"
            className="demo-btn"
            loading={action.loading}
            onClick={() =>
              action.run(async () => onLogin(await api("/demo", {})))
            }
          >
            <Sparkles size={17} /> Explore the demo workspace
            <ArrowRight size={16} />
          </Button>
          <p className="demo-caption">
            Explore with sample data. Your live Firebase records stay separate.
          </p>
          <div className="login-security">
            <ShieldCheck size={15} /> Secure staff access · Powered by Firebase
          </div>
        </div>
        <p className="login-copyright">
          © {new Date().getFullYear()} Enc College. All rights reserved.
        </p>
      </div>
    </div>
  );
}
function Shell({ path }: { path: string }) {
  const { data, user, demo, logout, notify } = useApp(),
    [mobile, setMobile] = useState(false),
    [sidebarCollapsed, setSidebarCollapsed] = useState(false),
    [search, setSearch] = useState(""),
    [notifications, setNotifications] = useState(false),
    [profile, setProfile] = useState(false),
    [help, setHelp] = useState(false),
    [changePassword, setChangePassword] = useState(false),
    [currentPassword, setCurrentPassword] = useState(""),
    [newPassword, setNewPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [passwordVisible, setPasswordVisible] = useState(false);
  const passwordAction = useFormAction();
  const [helpQuery, setHelpQuery] = useState("");
  const current =
    navigation.find((n) => n.path === path) ||
    navigation.find((n) => path.startsWith(n.path) && n.path !== "/admin") ||
    navigation[0];
  const matches = search
    ? data.students
        .filter((s) =>
          `${fullName(s)} ${s.indexNumber || s.id} ${s.id} ${s.phone} ${s.email || ""}`
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
        .slice(0, 5)
    : [];
  const newEnquiries = data.enquiries.filter((e) => e.status === "New").length;
  const permits = (p?: string) => !p || data.permissions.includes(p);
  let content: ReactNode;
  if (path === "/admin") content = <Dashboard />;
  else if (path === "/admin/students" && permits("students"))
    content = <Students />;
  else if (path === "/admin/students" && permits("classRoster"))
    content = <ClassRoster />;
  else if (path === "/admin/register" && permits("students"))
    content = <Registration />;
  else if (/^\/admin\/students\/[^/]+$/.test(path) && permits("students"))
    content = (
      <StudentProfile id={decodeURIComponent(path.split("/").pop()!)} />
    );
  else if (path === "/admin/payments" && permits("payments"))
    content = <Payments />;
  else if (path === "/admin/other-finances" && permits("payments"))
    content = <OtherFinances />;
  else if (path === "/admin/receipts" && permits("receipts"))
    content = <Receipts />;
  else if (path === "/admin/programmes" && user.role !== "Class Coordinator")
    content = <Programmes />;
  else if (path === "/admin/classes") content = <Classes />;
  else if (path === "/admin/enquiries" && permits("enquiries"))
    content = <Enquiries />;
  else if (path === "/admin/reports" && permits("reports"))
    content = <Reports />;
  else if (path === "/admin/staff" && permits("staff")) content = <Staff />;
  else if (path === "/admin/settings" && permits("settings"))
    content = <Settings />;
  else
    content = (
      <Empty
        title="Page unavailable"
        description="This page may require a different staff role."
        action={
          <Button onClick={() => navigate("/admin")}>Back to overview</Button>
        }
      />
    );
  return (
    <div className={`app-shell${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
      {mobile && (
        <div className="sidebar-backdrop" onClick={() => setMobile(false)} />
      )}
      <aside className={`sidebar ${mobile ? "sidebar-open" : ""}`}>
        <div className="sidebar-logo">
          <Logo light small />
          <button
            className="sidebar-collapse-toggle"
            type="button"
            aria-label={
              sidebarCollapsed ? "Expand navigation" : "Collapse navigation"
            }
            aria-controls="admin-sidebar-navigation"
            aria-expanded={!sidebarCollapsed}
            title={
              sidebarCollapsed ? "Expand navigation" : "Collapse navigation"
            }
            onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          >
            {sidebarCollapsed ? (
              <ChevronRight size={17} />
            ) : (
              <ChevronLeft size={17} />
            )}
          </button>
          {mobile && (
            <button
              className="mobile-only icon-btn"
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobile(false)}
            >
              <X size={20} />
            </button>
          )}
        </div>
        <div className="workspace-label" title="Academy workspace">
          <span className="workspace-dot" />
          <span className="workspace-label-text">Academy workspace</span>
          <ChevronDown size={14} />
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav id="admin-sidebar-navigation" aria-label="Admin navigation">
          {navigation
            .slice(0, 9)
            .filter(
              (n) =>
                permits(n.permission) &&
                !(user.role === "Class Coordinator" && n.path === "/admin") &&
                !(
                  user.role === "Class Coordinator" &&
                  n.path === "/admin/programmes"
                ) &&
                (n.path !== "/admin/students" ||
                  permits("students") ||
                  permits("classRoster")),
            )
            .map((n) => (
              <button
                key={n.path}
                className={`nav-item ${path === n.path || (n.path !== "/admin" && path.startsWith(n.path)) ? "active" : ""}`}
                aria-label={n.name}
                aria-current={
                  path === n.path ||
                  (n.path !== "/admin" && path.startsWith(n.path))
                    ? "page"
                    : undefined
                }
                title={n.name}
                onClick={() => {
                  navigate(n.path);
                  setMobile(false);
                }}
              >
                <n.icon size={19} strokeWidth={1.65} />
                <span>{n.name}</span>
                {n.name === "Enquiries" && newEnquiries > 0 && (
                  <span className="nav-count">{newEnquiries}</span>
                )}
              </button>
            ))}
          <div className="nav-label nav-label-manage">MANAGEMENT</div>
          {navigation
            .slice(9)
            .filter((n) => permits(n.permission))
            .map((n) => (
              <button
                key={n.path}
                className={`nav-item ${path === n.path ? "active" : ""}`}
                aria-label={n.name}
                aria-current={path === n.path ? "page" : undefined}
                title={n.name}
                onClick={() => {
                  navigate(n.path);
                  setMobile(false);
                }}
              >
                <n.icon size={19} strokeWidth={1.65} />
                <span>{n.name}</span>
              </button>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className="nav-item public-link"
            aria-label="Visit public website"
            title="Visit public website"
            onClick={() => navigate("/")}
          >
            <ExternalLink size={18} />
            <span>Visit public website</span>
            <ArrowRight size={15} />
          </button>
          <button
            className="sidebar-user"
            aria-label={`Staff profile: ${displayStaffName(user.name)}, ${user.role}`}
            title="Open staff profile"
            aria-expanded={profile}
            onClick={() => setProfile(!profile)}
          >
            <Avatar name={user.name} size="small" />
            <span>
              <strong>{displayStaffName(user.name)}</strong>
              <small>{user.role}</small>
            </span>
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-only icon-btn"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={22} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{current.name}</strong>
          </div>
          <div className="topbar-right">
            {data.permissions.includes("students") && (
              <div className="global-search">
                <Search size={16} />
                <input
                  aria-label="Search entire student directory"
                  placeholder="Search anything…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <kbd>⌕</kbd>
                {search && (
                  <div className="search-results">
                    {matches.length ? (
                      matches.map((s) => (
                        <button
                          key={s.id}
                          onClick={() => {
                            navigate("/admin/students/" + s.id);
                            setSearch("");
                          }}
                        >
                          <Avatar name={fullName(s)} size="small" />
                          <span>
                            <strong>{fullName(s)}</strong>
                            <small>{s.indexNumber || s.id}</small>
                          </span>
                          <ArrowRight size={15} />
                        </button>
                      ))
                    ) : (
                      <p>No students found.</p>
                    )}
                  </div>
                )}
              </div>
            )}
            <button
              className="icon-btn notification-btn"
              aria-label="View notifications"
              onClick={() => setNotifications(true)}
            >
              <Bell size={19} />
              {newEnquiries > 0 && <span />}
            </button>
            <div className="topbar-separator" />
            <button
              className="topbar-avatar"
              aria-label="Open staff profile"
              onClick={() => setProfile(!profile)}
            >
              <Avatar name={user.name} size="small" />
              <ChevronDown size={14} />
            </button>
          </div>
        </header>
        {demo && (
          <div className="demo-banner">
            <Sparkles size={13} />
            <span>
              Demo workspace{" "}
              <span className="demo-banner-detail">
                · Sample data, saved on this device
              </span>
            </span>
            <button onClick={logout}>
              Switch to live sign-in
              <ArrowRight size={13} />
            </button>
          </div>
        )}
        <main className="workspace-main" key={path}>
          {content}
        </main>
        <footer className="workspace-footer">
          <span>© {new Date().getFullYear()} Enc College</span>
          <span>
            <span className="status-dot" />
            {demo ? "Demo workspace" : "Connected to Firebase"}
            <span className="footer-separator">|</span>Where success is assured
          </span>
        </footer>
      </div>
      <div className="workspace-help-dock">
        <span className="workspace-help-tooltip" aria-hidden="true">
          Quick start guide
        </span>
        <button
          type="button"
          className="workspace-help-launcher"
          aria-label="Open quick start guide"
          aria-haspopup="dialog"
          aria-expanded={help}
          onClick={() => {
            setHelpQuery("");
            setHelp(true);
          }}
        >
          <Sparkles size={24} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>
      {profile && (
        <Modal
          title="Your staff account"
          subtitle={user.email}
          onClose={() => setProfile(false)}
        >
          <div className="staff-profile">
            <div className="staff-profile-cover">
              <div className="staff-profile-avatar">
                <Avatar name={user.name} size="large" />
              </div>
            </div>
            <div className="staff-profile-heading">
              <h3>{displayStaffName(user.name)}</h3>
              <span className="badge blue">{user.role}</span>
            </div>
            <div className="staff-profile-details">
              <div>
                <span>Staff ID</span>
                <strong>{user.staffId || "Demo staff"}</strong>
              </div>
              <div>
                <span>Email address</span>
                <strong>{user.email || "Not provided"}</strong>
              </div>
              <div>
                <span>Account status</span>
                <strong className="staff-profile-active">
                  <span /> Active
                </strong>
              </div>
            </div>
          </div>
          {changePassword ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                passwordAction.run(async () => {
                  if (newPassword !== confirmation)
                    throw new Error("The new passwords do not match.");
                  await api("/password", {
                    currentPassword,
                    newPassword,
                  });
                  setCurrentPassword("");
                  setNewPassword("");
                  setConfirmation("");
                  setChangePassword(false);
                  setProfile(false);
                  notify("Password changed successfully.");
                });
              }}
            >
              <label className="field">
                <span>Current password</span>
                <div className="password-input">
                  <input
                    required
                    type={passwordVisible ? "text" : "password"}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={
                      passwordVisible
                        ? "Hide password fields"
                        : "Show password fields"
                    }
                    onClick={() => setPasswordVisible(!passwordVisible)}
                  >
                    {passwordVisible ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </label>
              <label className="field">
                <span>New password</span>
                <input
                  required
                  type={passwordVisible ? "text" : "password"}
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="At least 12 characters"
                />
              </label>
              <label className="field">
                <span>Confirm new password</span>
                <input
                  required
                  type={passwordVisible ? "text" : "password"}
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                />
              </label>
              <FormError error={passwordAction.error} />
              <div className="modal-actions">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setChangePassword(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={passwordAction.loading}>
                  <KeyRound size={16} /> Change password
                </Button>
              </div>
            </form>
          ) : (
            <div className="modal-actions">
              <Button
                variant="secondary"
                onClick={() => setChangePassword(true)}
              >
                <KeyRound size={16} /> Change password
              </Button>
            </div>
          )}
          <div className="modal-actions">
            <Button variant="secondary" onClick={() => setProfile(false)}>
              Close
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setProfile(false);
                logout();
              }}
            >
              <LogOut size={16} /> Sign out securely
            </Button>
          </div>
        </Modal>
      )}
      {notifications && (
        <Modal
          title="Your notifications"
          subtitle="A few things that need your attention."
          onClose={() => setNotifications(false)}
        >
          <div className="notification-list">
            <button
              onClick={() => {
                navigate("/admin/enquiries");
                setNotifications(false);
              }}
            >
              <MessageSquare size={21} />
              <div>
                <strong>{newEnquiries} new enquiries</strong>
                <p>Help prospective students take their next step.</p>
              </div>
              <ArrowRight size={17} />
            </button>
            <button
              onClick={() => {
                navigate("/admin/receipts");
                setNotifications(false);
              }}
            >
              <Receipt size={21} />
              <div>
                <strong>
                  {
                    data.payments.filter(
                      (p) => !p.voided && p.receiptStatus !== "Sent",
                    ).length
                  }{" "}
                  receipts awaiting delivery
                </strong>
                <p>Review and share recorded payment receipts.</p>
              </div>
              <ArrowRight size={17} />
            </button>
            <button
              onClick={() => {
                navigate("/admin/students");
                setNotifications(false);
              }}
            >
              <UserPlus size={21} />
              <div>
                <strong>
                  {
                    data.students.filter(
                      (s) => s.registrationStatus === "Pending",
                    ).length
                  }{" "}
                  pending registrations
                </strong>
                <p>Check examination details and complete registration.</p>
              </div>
              <ArrowRight size={17} />
            </button>
          </div>
        </Modal>
      )}
      {help && (
        <Modal
          title="What do you want to do?"
          subtitle="Search pages or choose a quick guide."
          className="quick-guide-modal"
          onClose={() => setHelp(false)}
        >
          {(() => {
            const guideActions = [
              {
                title: "Open overview",
                description:
                  "See academy activity, registrations and key figures.",
                keywords: "home dashboard overview summary",
                path: "/admin",
                icon: LayoutDashboard,
              },
              {
                title: "Register a new student",
                description:
                  "Add personal details, programme, fees and class options.",
                keywords: "student registration add create register",
                path: "/admin/register",
                permission: "students",
                icon: UserPlus,
              },
              {
                title: "Manage students",
                description:
                  "Search profiles, review records and update student details.",
                keywords: "students profiles records directory",
                path: "/admin/students",
                permission: "students",
                icon: Users,
              },
              {
                title: "Record a payment",
                description:
                  "Add fees, instalments or record a received balance.",
                keywords: "payment fees money balance record",
                path: "/admin/payments",
                permission: "payments",
                icon: Wallet,
              },
              {
                title: "Record other income",
                description:
                  "Record books, extra classes and other standalone payments with receipts.",
                keywords:
                  "other finance income books extra classes materials receipt",
                path: "/admin/other-finances",
                permission: "payments",
                icon: Coins,
              },
              {
                title: "Issue a receipt",
                description: "Review payments and share official receipts.",
                keywords: "receipt invoice payment print share",
                path: "/admin/receipts",
                permission: "receipts",
                icon: Receipt,
              },
              {
                title: "Follow up enquiries",
                description:
                  "Respond to prospects and convert them into students.",
                keywords: "enquiries prospects leads follow up",
                path: "/admin/enquiries",
                permission: "enquiries",
                icon: MessageSquare,
              },
              {
                title: "Manage programmes",
                description:
                  "Edit programmes, subjects and course information.",
                keywords: "programme course subjects curriculum",
                path: "/admin/programmes",
                icon: BookOpen,
              },
              {
                title: "Manage classes",
                description:
                  "Create classes, enrol students and track attendance.",
                keywords: "classes class attendance enrol",
                path: "/admin/classes",
                icon: GraduationCap,
              },
              {
                title: "View academy reports",
                description:
                  "Review finance, registration and academy performance.",
                keywords: "reports analytics finance performance",
                path: "/admin/reports",
                permission: "reports",
                icon: ChartNoAxesCombined,
              },
              {
                title: "Manage staff",
                description: "Add staff members and assign account roles.",
                keywords: "staff users team roles access",
                path: "/admin/staff",
                permission: "staff",
                icon: UserRoundCog,
              },
              {
                title: "Academy settings",
                description:
                  "Update school details, FAQs and account security.",
                keywords: "settings school details website faq password",
                path: "/admin/settings",
                permission: "settings",
                icon: SettingsIcon,
              },
            ];
            const query = helpQuery.trim().toLowerCase();
            const actions = guideActions.filter(
              (action) =>
                permits(action.permission) &&
                (!query ||
                  `${action.title} ${action.description} ${action.keywords}`
                    .toLowerCase()
                    .includes(query)),
            );
            return (
              <div className="quick-guide">
                <label className="quick-guide-search">
                  <Search size={19} />
                  <input
                    autoFocus
                    value={helpQuery}
                    onChange={(event) => setHelpQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && actions[0]) {
                        navigate(actions[0].path);
                        setHelp(false);
                        setHelpQuery("");
                      }
                    }}
                    placeholder="Search students, payments, settings..."
                    aria-label="Search workspace guides"
                  />
                  {helpQuery && (
                    <button
                      type="button"
                      aria-label="Clear guide search"
                      onClick={() => setHelpQuery("")}
                    >
                      <X size={16} />
                    </button>
                  )}
                </label>
                <div className="quick-guide-list">
                  {actions.map((action) => (
                    <button
                      key={action.path}
                      type="button"
                      onClick={() => {
                        navigate(action.path);
                        setHelp(false);
                        setHelpQuery("");
                      }}
                    >
                      <span className="quick-guide-icon">
                        <action.icon size={20} />
                      </span>
                      <span>
                        <strong>{action.title}</strong>
                        <small>{action.description}</small>
                      </span>
                      <ArrowRight size={18} />
                    </button>
                  ))}
                  {!actions.length && (
                    <div className="quick-guide-empty">
                      <Search size={26} />
                      <strong>No matching page found</strong>
                      <p>Try a broader term such as “student” or “payment”.</p>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </Modal>
      )}
    </div>
  );
}
