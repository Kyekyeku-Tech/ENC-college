import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  GraduationCap,
  LogOut,
  ExternalLink,
  Sparkles,
  UserRound,
  Wallet,
  Receipt,
  Home,
  CalendarDays,
  ClipboardCheck,
  BookOpen,
  ArrowUpRight,
  ArrowRight,
  LockKeyhole,
  CheckCircle2,
  Menu,
  ChevronDown,
  ChevronRight,
  Clock3,
  MoreHorizontal,
  Phone,
  CircleHelp,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useApp } from "../context";
import {
  Button,
  Avatar,
  Badge,
  CheckOption,
  FormError,
  useFormAction,
  Empty,
  Modal,
} from "../components";
import { navigate, api, ghs, fullName, niceDate } from "../lib";
import { registrationEligible, toCents } from "../business";
import type { Payment } from "../types";
import { isClassOnlyProgramme } from "../defaults";
import { ReceiptModal } from "./Finance";
import "../student-portal.css";

type PortalPage =
  | "Home"
  | "Timetable"
  | "Registration"
  | "Fee statement"
  | "Academics"
  | "Receipts"
  | "My profile";
const timetableDays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const menus: { name: PortalPage; icon: LucideIcon; short?: string }[] = [
  { name: "Home", icon: Home },
  { name: "Timetable", icon: CalendarDays },
  { name: "Registration", icon: ClipboardCheck },
  { name: "Fee statement", icon: Wallet, short: "Fees" },
  { name: "Academics", icon: BookOpen },
  { name: "Receipts", icon: Receipt },
  { name: "My profile", icon: UserRound },
];

function PortalHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="section-header sp-page-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
    </div>
  );
}

function FeeProgress({
  paid,
  total,
  percent,
}: {
  paid: number;
  total: number;
  percent: number;
}) {
  return (
    <div className="sp-fee-progress">
      <div
        className="student-gate-progress sp-progress-track"
        role="progressbar"
        aria-label="Programme fees paid"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${ghs(paid)} paid of ${ghs(total)}`}
      >
        <span style={{ width: `${percent}%` }} />
        <i aria-hidden="true" />
      </div>
      <div className="sp-progress-labels">
        <span>
          <strong>{percent}%</strong> paid
        </span>
        <span>50% to register</span>
      </div>
      <div className="sp-fee-totals">
        <span>{ghs(paid)} paid</span>
        <span>{ghs(total)} agreed</span>
      </div>
    </div>
  );
}

function ProfileDetail({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value || "Not provided"}</dd>
    </div>
  );
}

export default function StudentPortal({
  previewStudentId,
  onExitPreview,
}: {
  previewStudentId?: string;
  onExitPreview?: () => void;
} = {}) {
  const { data, user, demo, logout, refresh, notify } = useApp();
  const preview = Boolean(previewStudentId);
  const s = previewStudentId
    ? data.students.find((student) => student.id === previewStudentId)
    : data.students.find((student) => student.id === user.studentId) ||
      (demo ? data.students[0] : undefined);
  const [page, setPage] = useState<PortalPage>("Home");
  const [mobile, setMobile] = useState(false);
  const [subjects, setSubjects] = useState<string[]>(s?.subjects || []);
  const [receipt, setReceipt] = useState<Payment | null>(null);
  const action = useFormAction();
  useEffect(() => {
    setSubjects(s?.subjects || []);
  }, [s?.id, s?.programme, s?.portalRegisteredAt]);
  const returnToStudentRecord = () => {
    setMobile(false);
    if (onExitPreview) onExitPreview();
    else if (previewStudentId)
      navigate(`/admin/students/${encodeURIComponent(previewStudentId)}`);
  };

  if (!s)
    return (
      <div className="student-mobile-portal sp-unlinked">
        <Empty
          title={
            preview
              ? "Student record not found"
              : "Your profile is being prepared"
          }
          description={
            preview
              ? "This student record is unavailable. Return to the admin student profile."
              : "Contact the school to link your index number to your student account."
          }
          action={
            preview ? (
              <Button onClick={returnToStudentRecord}>
                Return to student record
                <ArrowRight size={17} />
              </Button>
            ) : (
              <Button onClick={() => navigate("/contact")}>
                Contact the school
                <ArrowRight size={17} />
              </Button>
            )
          }
        />
      </div>
    );

  const programme = data.programmes.find((item) => item.id === s.programme);
  const classesOnly = isClassOnlyProgramme(programme);
  const programmeName =
    s.programme === "remedial"
      ? "Previous programme"
      : programme?.name || s.programme;
  const classes = data.classes.filter(
    (item) => s.attending && item.studentIds.includes(s.id),
  );
  const weeklySessions = classes.flatMap((item) =>
    (item.weeklySchedule || [])
      .filter((entry) => entry.subject || entry.time || entry.teacher)
      .map((entry) => ({ ...entry, className: item.name })),
  );
  const classesWithoutWeeklySchedule = classes.filter(
    (item) => !item.weeklySchedule?.some(
      (entry) => entry.subject || entry.time || entry.teacher,
    ),
  );
  const todayName = new Intl.DateTimeFormat("en", {
    weekday: "long",
  }).format(new Date());
  const payments = data.payments
    .filter((item) => item.studentId === s.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const eligible = registrationEligible(s.paid, s.netFees);
  const percent = s.netFees
    ? Math.min(
        100,
        Math.max(
          0,
          Math.floor((toCents(s.paid) * 10000) / toCents(s.netFees)) / 100,
        ),
      )
    : 100;
  const required = Math.max(
    0,
    (Math.ceil(toCents(s.netFees) / 2) - toCents(s.paid)) / 100,
  );
  const portalApproved = s.portalRegistrationStatus === "Approved";
  const submitted = portalApproved || s.portalRegistrationStatus === "Submitted";
  const indexNumber = s.indexNumber || s.id;
  const name = fullName(s);
  const schoolPhone = data.settings.phone?.replace(/[^\d+]/g, "");
  const go = (next: PortalPage) => {
    setPage(next);
    setMobile(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const signOut = () => {
    setMobile(false);
    if (preview) {
      returnToStudentRecord();
      return;
    }
    logout().catch(() => notify("Could not sign out. Please try again.", true));
  };
  const submissionStatus = portalApproved
    ? "Approved"
    : submitted
      ? "Submitted"
      : "Not submitted";
  const quickActions: {
    name: PortalPage;
    title: string;
    value: string;
    description: string;
    icon: LucideIcon;
  }[] = [
    {
      name: "Timetable",
      title: "Timetable",
      value: `${classes.length} ${classes.length === 1 ? "class" : "classes"}`,
      description: s.attending
        ? "Your sessions and teachers"
        : "Registration only",
      icon: CalendarDays,
    },
    {
      name: "Fee statement",
      title: "Fee statement",
      value: "View details",
      description: "Payments, fees and balance",
      icon: Wallet,
    },
    {
      name: "Registration",
      title: "Registration",
      value: submitted
        ? submissionStatus
        : eligible
          ? "Ready to register"
          : "Payment needed",
      description: submitted
        ? portalApproved
          ? "Your submission was approved"
          : "View your submission"
        : eligible
          ? "Choose your subjects"
          : "Unlock at 50% paid",
      icon: ClipboardCheck,
    },
    {
      name: "Receipts",
      title: "Receipts",
      value: `${payments.length} ${payments.length === 1 ? "receipt" : "receipts"}`,
      description: "Your payment records",
      icon: Receipt,
    },
    {
      name: "Academics",
      title: "Academics",
      value: `${s.subjects.length} ${s.subjects.length === 1 ? "subject" : "subjects"}`,
      description: "Your academic programme",
      icon: BookOpen,
    },
  ];

  return (
    <div className="app-shell student-app student-mobile-portal">
      <aside
        className="sidebar student-sidebar sp-sidebar"
        aria-label="Student sidebar"
      >
        <div className="sidebar-logo">
          <div className="logo light small">
            <div className="logo-mark">
              <GraduationCap size={21} strokeWidth={1.7} />
            </div>
            <div>
              <strong>
                Enc<span> College</span>
              </strong>
              <small>STUDENT PORTAL</small>
            </div>
          </div>
        </div>
        <div className="student-nav-label">YOUR STUDENT PORTAL</div>
        <nav aria-label="Student pages">
          {menus.map((item) => (
            <button
              type="button"
              key={item.name}
              className={`nav-item ${page === item.name ? "active" : ""}`}
              aria-current={page === item.name ? "page" : undefined}
              onClick={() => go(item.name)}
            >
              <item.icon size={20} strokeWidth={1.7} />
              <span>{item.name}</span>
              {page === item.name && <ChevronRight size={15} />}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {!preview && (
            <button
              type="button"
              className="nav-item"
              onClick={() => navigate("/")}
            >
              <ExternalLink size={18} />
              <span>School website</span>
            </button>
          )}
          <div className="student-sidebar-account">
            <Avatar name={name} size="small" />
            <div>
              <strong>{name}</strong>
              <small>{indexNumber}</small>
            </div>
            <button
              type="button"
              aria-label={preview ? "Return to admin" : "Sign out"}
              onClick={signOut}
            >
              {preview ? <ArrowRight size={19} /> : <LogOut size={19} />}
            </button>
          </div>
        </div>
      </aside>

      <div className="main-shell" aria-hidden={mobile ? true : undefined}>
        <header className="topbar sp-topbar">
          <div className="sp-header-left">
            <button
              type="button"
              className="sp-menu-button"
              aria-label="Open student menu"
              aria-haspopup="dialog"
              aria-expanded={mobile}
              onClick={() => setMobile(true)}
            >
              <Menu size={22} />
            </button>
            <div className="sp-header-title">
              <span>ENC STUDENT PORTAL</span>
              <strong>
                {page === "Fee statement" ? "Fees & payments" : page}
              </strong>
            </div>
          </div>
          <button
            type="button"
            className="sp-profile-button"
            aria-label="View your profile"
            onClick={() => go("My profile")}
          >
            <Avatar name={name} size="small" />
            <span>{name}</span>
            <ChevronDown size={15} />
          </button>
        </header>
        {preview ? (
          <div className="demo-banner sp-demo-banner sp-preview-banner">
            <LockKeyhole size={15} />
            <span>
              <strong>Admin preview</strong> · {name} · Read only; changes are
              disabled.
            </span>
            <button type="button" onClick={returnToStudentRecord}>
              Return to student record
            </button>
          </div>
        ) : demo ? (
          <div className="demo-banner sp-demo-banner">
            <Sparkles size={13} />
            <span>Student demo · Sample records on this device</span>
          </div>
        ) : null}

        <main className="workspace-main student-main sp-main">
          {page === "Home" ? (
            <>
              <section className="student-welcome-card sp-welcome">
                <div className="sp-welcome-top">
                  <div>
                    <span>Welcome back,</span>
                    <h1>{s.firstName.toUpperCase()}.</h1>
                    <p>
                      {programmeName} <span>·</span> {s.year}
                    </p>
                  </div>
                  <GraduationCap
                    size={35}
                    strokeWidth={1.4}
                    aria-hidden="true"
                  />
                </div>
                <div className="sp-welcome-id">
                  <div>
                    <span>Index number</span>
                    <strong>{indexNumber}</strong>
                  </div>
                  <span className="sp-year-chip">{s.year}</span>
                </div>
              </section>

              <section className="card sp-fee-overview">
                <div className="sp-panel-top">
                  <span className="sp-kicker">
                    <Wallet size={17} /> FEES AT A GLANCE
                  </span>
                  <button
                    type="button"
                    className="sp-text-button"
                    onClick={() => go("Fee statement")}
                  >
                    View statement
                    <ArrowUpRight size={16} />
                  </button>
                </div>
                <div className="sp-fee-summary">
                  <div className="sp-fee-summary-item">
                    <span>Fees paid</span>
                    <strong>{ghs(s.paid)}</strong>
                  </div>
                  <div className="sp-fee-summary-item is-balance">
                    <span>Balance</span>
                    <strong>{ghs(s.balance)}</strong>
                  </div>
                </div>
                <p className="sp-fee-summary-note">
                  See your fee statement for payment history and full details.
                </p>
              </section>

              <div className="sp-section-label">
                <h2>Your shortcuts</h2>
              </div>
              <div className="student-home-grid sp-shortcuts">
                {quickActions.map((item) => (
                  <button
                    type="button"
                    className="card student-home-card sp-shortcut"
                    key={item.name}
                    onClick={() => go(item.name)}
                  >
                    <span className="student-home-icon">
                      <item.icon size={23} strokeWidth={1.7} />
                    </span>
                    <ArrowUpRight className="sp-shortcut-arrow" size={18} />
                    <span className="sp-shortcut-label">{item.title}</span>
                    <h2>{item.value}</h2>
                    <p>{item.description}</p>
                  </button>
                ))}
              </div>

              <section className="card sp-status-card">
                <h2>Your registration status</h2>
                <dl>
                  <div>
                    <dt>Portal submission</dt>
                    <dd>
                      <Badge kind={submitted ? "green" : "gray"}>
                        {submissionStatus}
                      </Badge>
                    </dd>
                  </div>
                  <div>
                    <dt>Official examination</dt>
                    <dd>
                      <Badge>{s.registrationStatus}</Badge>
                    </dd>
                  </div>
                  <div>
                    <dt>School classes</dt>
                    <dd>
                      {s.attending ? "Attending classes" : "Registration only"}
                    </dd>
                  </div>
                </dl>
              </section>
              <section className="student-note sp-support-card">
                <CircleHelp size={23} />
                <div>
                  <strong>A little guidance goes a long way.</strong>
                  <p>
                    Contact the school about your registration, fees or
                    classes.
                  </p>
                </div>
                {schoolPhone ? (
                  <a className="sp-support-link" href={`tel:${schoolPhone}`}>
                    <Phone size={17} />
                    Call the school
                  </a>
                ) : (
                  <button
                    type="button"
                    className="sp-support-link"
                    onClick={() => navigate("/contact")}
                  >
                    Contact us
                    <ArrowUpRight size={17} />
                  </button>
                )}
              </section>
            </>
          ) : page === "Registration" ? (
            <section className="card student-registration sp-registration">
              <PortalHeading
                title={
                  classesOnly
                    ? "Your class registration"
                    : "Your programme registration"
                }
                description="Choose your subjects after at least 50% of your agreed fees is paid."
              />
              <div className="student-payment-gate sp-registration-progress">
                <div className="sp-panel-top">
                  <span>Fees paid</span>
                  <Badge>{eligible ? "Eligible" : "Payment required"}</Badge>
                </div>
                <strong>
                  {ghs(s.paid)} of {ghs(s.netFees)}
                </strong>
                <FeeProgress
                  paid={s.paid}
                  total={s.netFees}
                  percent={percent}
                />
              </div>
              {submitted ? (
                <div className="registration-confirmed sp-registration-state">
                  <span className="sp-state-icon">
                    <CheckCircle2 size={32} />
                  </span>
                  <h2>
                    {portalApproved
                      ? "Your registration has been approved."
                      : "Your registration has been submitted."}
                  </h2>
                  <p>Submitted {niceDate(s.portalRegisteredAt || "")}</p>
                  <div className="sp-submitted-subjects">
                    {s.subjects.map((subject) => (
                      <span key={subject}>{subject}</span>
                    ))}
                  </div>
                  <div className="info-note">
                    <div>
                      {classesOnly
                        ? "Class subject submission"
                        : "Official examination registration"}
                      :{" "}
                      <strong>
                        {portalApproved
                          ? "Approved"
                          : classesOnly
                            ? "Submitted"
                            : s.registrationStatus}
                      </strong>
                      .<br />
                      {classesOnly
                        ? portalApproved
                          ? "The school has approved your selected class subjects."
                          : "The school will review your selected class subjects."
                        : portalApproved
                          ? "Your portal subject submission is approved. Official examination registration is confirmed separately."
                          : "The school confirms this separately from your portal submission."}
                    </div>
                  </div>
                  <Button variant="secondary" onClick={() => go("Academics")}>
                    View your academics
                    <ArrowRight size={17} />
                  </Button>
                </div>
              ) : !eligible ? (
                <div className="registration-locked sp-registration-state">
                  <span className="sp-state-icon is-locked">
                    <LockKeyhole size={29} />
                  </span>
                  <h2>You're on your way.</h2>
                  <p>
                    Pay another <strong>{ghs(required)}</strong> to reach 50%
                    and unlock registration. The school must record your
                    payment first.
                  </p>
                  <Button onClick={() => go("Fee statement")}>
                    View fee statement
                    <ArrowRight size={17} />
                  </Button>
                </div>
              ) : (
                <div className="sp-subject-form">
                  <div className="info-note">
                    <CheckCircle2 size={18} />
                    <span>
                      You meet the payment threshold. Review your subjects
                      before submitting.
                    </span>
                  </div>
                  <div className="sp-programme-summary">
                    <div>
                      <span>Programme</span>
                      <strong>{programmeName}</strong>
                    </div>
                    <div>
                      <span>
                        {classesOnly ? "Academic year" : "Examination year"}
                      </span>
                      <strong>{s.year}</strong>
                    </div>
                  </div>
                  <div className="sp-section-label">
                    <h2>Choose your subjects</h2>
                    <span>{subjects.length} selected</span>
                  </div>
                  <div className="subject-options sp-subject-options">
                    {programme?.subjects.map((subject) => (
                      <CheckOption
                        key={subject}
                        checked={subjects.includes(subject)}
                        disabled={preview}
                        onChange={(checked) =>
                          setSubjects(
                            checked
                              ? [...subjects, subject]
                              : subjects.filter((item) => item !== subject),
                          )
                        }
                      >
                        {subject}
                      </CheckOption>
                    ))}
                  </div>
                  {preview && (
                    <div className="info-note">
                      This admin preview is read only. Subject changes and
                      registration submissions are disabled.
                    </div>
                  )}
                  <p className="sp-form-hint">
                    {classesOnly
                      ? "Choose at least one subject. The school will review your class subject selection."
                      : "Choose at least one subject. The school will review your submission before confirming official examination registration."}
                  </p>
                  <FormError error={action.error} />
                  <Button
                    className="sp-submit-button"
                    disabled={preview || !subjects.length}
                    loading={action.loading}
                    onClick={() =>
                      action.run(async () => {
                        await api("/student-registration", { subjects });
                        await refresh();
                        notify(
                          "Registration submitted. The school will review it.",
                        );
                      })
                    }
                  >
                    <ClipboardCheck size={18} />
                    Submit registration
                  </Button>
                </div>
              )}
            </section>
          ) : page === "Timetable" ? (
            <section className="card sp-list-panel sp-timetable-panel">
              <PortalHeading
                title="Your weekly timetable"
                description={
                  s.attending
                    ? `${classes.length} assigned ${classes.length === 1 ? "class" : "classes"} · your weekly lessons and teachers`
                    : "Your registration does not include school classes."
                }
              />
              {classes.length ? (
                <>
                  <div className="sp-week-grid">
                    {timetableDays.map((day) => {
                      const sessions = weeklySessions.filter(
                        (session) => session.day === day,
                      );
                      return (
                        <section
                          className={`sp-week-day${todayName === day ? " is-today" : ""}`}
                          key={day}
                        >
                          <div className="sp-week-day-heading">
                            <div>
                              <span className="sp-week-day-label">
                                WEEKDAY
                              </span>
                              <h2>{day}</h2>
                            </div>
                            {todayName === day && (
                              <Badge kind="blue">Today</Badge>
                            )}
                          </div>
                          {sessions.length ? (
                            <div className="sp-week-sessions">
                              {sessions.map((session, index) => (
                                <article
                                  className="sp-timetable-session"
                                  key={`${session.className}-${session.day}-${index}`}
                                >
                                  <span className="sp-session-time">
                                    <Clock3 size={14} />
                                    {session.time || "Time to be confirmed"}
                                  </span>
                                  <h3>{session.subject}</h3>
                                  <p>
                                    <UserRound size={14} />
                                    {session.teacher || "Teacher to be confirmed"}
                                  </p>
                                  <span className="sp-session-class">
                                    {session.className}
                                  </span>
                                </article>
                              ))}
                            </div>
                          ) : (
                            <p className="sp-no-session">
                              No lessons scheduled
                            </p>
                          )}
                        </section>
                      );
                    })}
                  </div>
                  {classesWithoutWeeklySchedule.length > 0 && (
                    <section className="sp-legacy-schedule">
                      <h2>Other assigned classes</h2>
                      <div className="sp-mobile-list sp-class-list">
                        {classesWithoutWeeklySchedule.map((item) => (
                          <article className="sp-class-card" key={item.id}>
                            <div className="sp-class-top">
                              <span className="sp-class-icon">
                                <BookOpen size={23} />
                              </span>
                              <Badge>{item.status}</Badge>
                            </div>
                            <span className="sp-class-subject">
                              {item.subject}
                            </span>
                            <h2>{item.name}</h2>
                            <div className="sp-class-details">
                              <p>
                                <Clock3 size={17} />
                                <span>
                                  {item.schedule || "Schedule to be confirmed"}
                                </span>
                              </p>
                              <p>
                                <UserRound size={17} />
                                <span>
                                  {item.teacher || "Teacher to be confirmed"}
                                </span>
                              </p>
                            </div>
                          </article>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              ) : (
                <Empty
                  title={
                    s.attending
                      ? "Your timetable will appear here"
                      : "Registration only"
                  }
                  description={
                    s.attending
                      ? "The school will assign your classes."
                      : "You are not enrolled in school classes."
                  }
                />
              )}
            </section>
          ) : page === "Fee statement" || page === "Receipts" ? (
            <>
              <div className="sp-finance-heading">
                <PortalHeading
                  title={
                    page === "Receipts"
                      ? "Your payment receipts"
                      : "Your fee statement"
                  }
                  description="Every recorded payment, with its balance and receipt."
                />
              </div>
              <div className="profile-finances sp-finances">
                <div>
                  <span>Total agreed fees</span>
                  <strong>{ghs(s.netFees)}</strong>
                </div>
                <div>
                  <span>Amount paid</span>
                  <strong className="green-text">{ghs(s.paid)}</strong>
                </div>
                <div>
                  <span>Outstanding balance</span>
                  <strong>{ghs(s.balance)}</strong>
                </div>
                <div>
                  <span>Payment status</span>
                  <Badge>{s.paymentStatus}</Badge>
                </div>
              </div>
              <section className="card sp-list-panel">
                <div className="sp-list-title">
                  <h2>
                    {page === "Receipts"
                      ? "Payment receipts"
                      : "Payment history"}
                  </h2>
                  <span>
                    {payments.length}{" "}
                    {payments.length === 1 ? "record" : "records"}
                  </span>
                </div>
                {payments.length ? (
                  <>
                    <div className="sp-mobile-list sp-payment-list">
                      {payments.map((payment) => (
                        <article
                          className={`sp-payment-card ${payment.voided ? "is-reversed" : ""}`}
                          key={payment.id}
                          data-payment-id={payment.id}
                        >
                          <div className="sp-payment-top">
                            <div>
                              <span>{niceDate(payment.date)}</span>
                              <h3>{payment.receiptNumber}</h3>
                            </div>
                            <strong>{ghs(payment.amount)}</strong>
                          </div>
                          <div className="sp-payment-meta">
                            <span>{payment.method}</span>
                            {payment.voided ? (
                              <Badge>Reversed</Badge>
                            ) : (
                              <Badge kind="green">Recorded</Badge>
                            )}
                          </div>
                          <dl>
                            <div>
                              <dt>Balance at payment</dt>
                              <dd>{ghs(payment.balanceAfter)}</dd>
                            </div>
                            <div>
                              <dt>Receipt delivery</dt>
                              <dd>
                                <Badge>{payment.receiptStatus}</Badge>
                              </dd>
                            </div>
                          </dl>
                          {payment.voided && (
                            <p className="sp-reversal-note">
                              This payment was reversed and is excluded from
                              your amount paid.
                            </p>
                          )}
                          <Button
                            variant="secondary"
                            onClick={() => setReceipt(payment)}
                          >
                            View receipt
                            <ArrowUpRight size={16} />
                          </Button>
                        </article>
                      ))}
                    </div>
                    <div className="table-wrap sp-desktop-table">
                      <table>
                        <thead>
                          <tr>
                            <th>DATE</th>
                            <th>RECEIPT</th>
                            <th>METHOD</th>
                            <th>AMOUNT</th>
                            <th>BALANCE AT PAYMENT</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {payments.map((payment) => (
                            <tr key={payment.id}>
                              <td>{niceDate(payment.date)}</td>
                              <td>
                                {payment.receiptNumber}
                                {payment.voided && <Badge>Reversed</Badge>}
                                <small className="td-secondary">
                                  <Badge>{payment.receiptStatus}</Badge>
                                </small>
                              </td>
                              <td>{payment.method}</td>
                              <td className="amount-text">
                                {ghs(payment.amount)}
                              </td>
                              <td>{ghs(payment.balanceAfter)}</td>
                              <td>
                                <Button
                                  variant="ghost"
                                  onClick={() => setReceipt(payment)}
                                >
                                  View receipt
                                  <ArrowUpRight size={14} />
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <Empty
                    title="No payments recorded yet"
                    description="Your payments and receipts will appear here once recorded by the school."
                  />
                )}
              </section>
              <p className="sp-statement-note">
                Receipt balances show the balance when each payment was
                recorded. Receipt delivery is tracked separately from payment
                status.
              </p>
            </>
          ) : page === "Academics" ? (
            <section className="card sp-academics">
              <PortalHeading
                title="Your academic programme"
                description={`${programmeName} · ${classesOnly ? "Academic year" : "Examination year"} ${s.year}`}
              />
              <dl className="sp-academic-summary">
                <ProfileDetail
                  label={
                    classesOnly
                      ? "Class participation"
                      : "Official examination registration"
                  }
                  value={
                    <Badge>
                      {classesOnly ? "Attending classes" : s.registrationStatus}
                    </Badge>
                  }
                />
                {!classesOnly && (
                  <ProfileDetail
                    label="Registration reference"
                    value={
                      s.registrationReference || "Awaiting school confirmation"
                    }
                  />
                )}
              </dl>
              <div className="sp-section-label">
                <h2>Your subjects</h2>
                <span>{s.subjects.length} selected</span>
              </div>
              <div className="academic-subject-grid sp-academic-subjects">
                {s.subjects.map((subject) => (
                  <div key={subject}>
                    <BookOpen size={22} />
                    <h3>{subject}</h3>
                    <span>Selected subject</span>
                  </div>
                ))}
              </div>
              {!s.subjects.length && (
                <Empty title="Choose your subjects during registration" />
              )}
            </section>
          ) : (
            <>
              <PortalHeading
                title="Your student profile"
                description="Your school record, all in one place."
              />
              <section className="card sp-profile-card">
                <div className="sp-profile-identity">
                  <Avatar name={name} size="large" />
                  <div>
                    <h2>{name}</h2>
                    <span>Index number · {indexNumber}</span>
                    <Badge>{programmeName}</Badge>
                  </div>
                </div>
                <div className="sp-profile-section">
                  <h3>Personal details</h3>
                  <dl className="sp-profile-details">
                    <ProfileDetail label="Email address" value={s.email} />
                    {s.contactEmail && (
                      <ProfileDetail
                        label="Contact email"
                        value={s.contactEmail}
                      />
                    )}
                    <ProfileDetail
                      label="Phone number"
                      value={
                        s.phone ? (
                          <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>
                            {s.phone}
                          </a>
                        ) : undefined
                      }
                    />
                    <ProfileDetail label="WhatsApp number" value={s.whatsapp} />
                    <ProfileDetail label="Gender" value={s.gender} />
                    <ProfileDetail
                      label="Date of birth"
                      value={s.dob ? niceDate(s.dob) : undefined}
                    />
                    <ProfileDetail
                      label="Residential address"
                      value={s.address}
                    />
                  </dl>
                </div>
                <div className="sp-profile-section">
                  <h3>Parent or guardian</h3>
                  <dl className="sp-profile-details">
                    <ProfileDetail label="Full name" value={s.guardianName} />
                    <ProfileDetail
                      label="Phone number"
                      value={
                        s.guardianPhone ? (
                          <a
                            href={`tel:${s.guardianPhone.replace(/[^\d+]/g, "")}`}
                          >
                            {s.guardianPhone}
                          </a>
                        ) : undefined
                      }
                    />
                  </dl>
                </div>
                <div className="sp-profile-section">
                  <h3>Your programme</h3>
                  <dl className="sp-profile-details">
                    <ProfileDetail label="Programme" value={programmeName} />
                    <ProfileDetail
                      label={classesOnly ? "Academic year" : "Examination year"}
                      value={s.year}
                    />
                    <ProfileDetail
                      label="Class participation"
                      value={
                        s.attending ? "Attending classes" : "Registration only"
                      }
                    />
                    <ProfileDetail
                      label="Student since"
                      value={niceDate(s.createdAt)}
                    />
                  </dl>
                </div>
              </section>
              <div className="info-note sp-profile-note">
                <CircleHelp size={19} />
                <span>
                  Need to change a detail? Contact the school so your student
                  record and login stay in sync.
                </span>
              </div>
            </>
          )}
        </main>
        <footer className="workspace-footer sp-footer">
          <span>© {new Date().getFullYear()} Enc College</span>
          <span>Your next chapter starts here.</span>
        </footer>
      </div>

      <nav
        className="sp-bottom-nav"
        aria-label="Student quick navigation"
        aria-hidden={mobile ? true : undefined}
      >
        {menus.slice(0, 4).map((item) => (
          <button
            type="button"
            key={item.name}
            className={page === item.name ? "active" : ""}
            aria-label={item.name}
            aria-current={page === item.name ? "page" : undefined}
            onClick={() => go(item.name)}
          >
            <item.icon size={21} strokeWidth={1.8} />
            <span>{item.short || item.name}</span>
          </button>
        ))}
        <button
          type="button"
          className={
            mobile || ["Academics", "Receipts", "My profile"].includes(page)
              ? "active"
              : ""
          }
          aria-haspopup="dialog"
          aria-expanded={mobile}
          onClick={() => setMobile(true)}
        >
          <MoreHorizontal size={22} />
          <span>More</span>
        </button>
      </nav>

      {mobile && (
        <div className="sp-more-layer">
          <Modal
            title="More from your portal"
            subtitle="Your school, one tap away."
            onClose={() => setMobile(false)}
          >
            <div className="sp-more-profile">
              <Avatar name={name} size="small" />
              <div>
                <strong>{name}</strong>
                <span>{indexNumber}</span>
              </div>
            </div>
            <nav className="sp-more-menu" aria-label="All student pages">
              {menus.map((item) => (
                <button
                  type="button"
                  key={item.name}
                  className={page === item.name ? "active" : ""}
                  aria-current={page === item.name ? "page" : undefined}
                  onClick={() => go(item.name)}
                >
                  <item.icon size={19} />
                  <span>{item.name}</span>
                </button>
              ))}
            </nav>
            <div className={`sp-more-actions ${preview ? "is-preview" : ""}`}>
              {!preview && (
                <button
                  type="button"
                  onClick={() => {
                    setMobile(false);
                    navigate("/");
                  }}
                >
                  <ExternalLink size={18} />
                  School website
                </button>
              )}
              <button
                type="button"
                className={preview ? "sp-return-admin" : "sp-sign-out"}
                onClick={signOut}
              >
                {preview ? <ArrowRight size={18} /> : <LogOut size={18} />}
                {preview ? "Return to admin" : "Sign out"}
              </button>
            </div>
          </Modal>
        </div>
      )}
      {receipt && (
        <ReceiptModal
          payment={receipt}
          onClose={() => setReceipt(null)}
          readOnly={preview}
        />
      )}
    </div>
  );
}
