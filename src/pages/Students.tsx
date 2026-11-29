import { useState } from "react";
import {
  Plus,
  Download,
  Printer,
  ArrowUpRight,
  ArrowLeft,
  ArrowRight,
  Check,
  UserRound,
  BookOpen,
  GraduationCap,
  Wallet,
  ClipboardCheck,
  Phone,
  Mail,
  MapPin,
  CalendarDays,
  Receipt,
  Eye,
  Edit3,
  UserRoundCheck,
  MessageCircle,
  Clock3,
} from "lucide-react";
import { useApp } from "../context";
import {
  Button,
  Avatar,
  Badge,
  Field,
  Input,
  Select,
  Modal,
  PageHeader,
  SectionHeader,
  SearchInput,
  Empty,
  FormError,
  useFormAction,
  CheckOption,
} from "../components";
import {
  api,
  ghs,
  fullName,
  navigate,
  niceDate,
  today,
  exportCsv,
  reportPdf,
  whatsappUrl,
  studentNumber,
  displayStaffName,
} from "../lib";
import { studentEmailBase } from "../../functions/student-identity.mjs";
import type { Student, Payment } from "../types";
import { isClassOnlyProgramme } from "../defaults";
import { PaymentModal, ReceiptModal } from "./Finance";
import PortalAccount from "./PortalAccount";
export function Students() {
  const { data, notify } = useApp(),
    [query, setQuery] = useState(""),
    [programme, setProgramme] = useState("all"),
    [registration, setRegistration] = useState("all"),
    [portalStatus, setPortalStatus] = useState("all"),
    [payment, setPayment] = useState("all"),
    [classes, setClasses] = useState("all"),
    [year, setYear] = useState("all"),
    [sort, setSort] = useState("newest"),
    [page, setPage] = useState(1);
  const filtered = data.students
    .filter(
      (s) =>
        `${fullName(s)} ${s.id} ${studentNumber(s)} ${s.phone} ${s.email}`
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (programme === "all" || s.programme === programme) &&
        (registration === "all" || s.registrationStatus === registration) &&
        (portalStatus === "all" ||
          (portalStatus === "not-submitted"
            ? !s.portalRegistrationStatus
            : s.portalRegistrationStatus === portalStatus)) &&
        (payment === "all" || s.paymentStatus === payment) &&
        (classes === "all" || s.attending === (classes === "yes")) &&
        (year === "all" || s.year === year),
    )
    .sort((a, b) =>
      sort === "name"
        ? fullName(a).localeCompare(fullName(b))
        : sort === "balance"
          ? b.balance - a.balance
          : sort === "oldest"
            ? a.createdAt.localeCompare(b.createdAt)
            : b.createdAt.localeCompare(a.createdAt),
    );
  const maxPage = Math.max(1, Math.ceil(filtered.length / 10)),
    safePage = Math.min(page, maxPage),
    visible = filtered.slice((safePage - 1) * 10, safePage * 10);
  const headers = [
    "Index number",
    "Student",
    "Phone",
    "Programme",
    "Year",
    "Registration",
    "Portal registration",
    "Classes",
    "Total GHS",
    "Paid GHS",
    "Balance GHS",
    "Receipt",
  ];
  const rows = filtered.map((s) => [
    studentNumber(s),
    fullName(s),
    s.phone,
    data.programmes.find((p) => p.id === s.programme)?.name || "",
    s.year,
    s.registrationStatus,
    s.portalRegistrationStatus || "Not submitted",
    s.attending ? "Attending" : "Not attending",
    s.netFees,
    s.paid,
    s.balance,
    data.payments
      .filter((p) => p.studentId === s.id && !p.voided)
      .some((p) => p.receiptStatus !== "Sent")
      ? "Not sent"
      : data.payments.some((p) => p.studentId === s.id && !p.voided)
        ? "Sent"
        : "No receipt",
  ]);
  const reset = () => {
    setQuery("");
    setProgramme("all");
    setRegistration("all");
    setPortalStatus("all");
    setPayment("all");
    setClasses("all");
    setYear("all");
    setPage(1);
  };
  return (
    <>
      <PageHeader
        eyebrow="STUDENT MANAGEMENT"
        title="Your students. Their next chapter."
        description="A clear view of every student, registration and account."
      >
        <Button
          variant="secondary"
          onClick={() => exportCsv("enc-students", headers, rows)}
        >
          <Download size={16} />
          Export Excel CSV
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            reportPdf(
              "Student directory",
              [
                "Index number",
                "Name",
                "Programme",
                "Registration",
                "Portal registration",
                "Balance GHS",
              ],
              filtered.map((s) => [
                studentNumber(s),
                fullName(s),
                data.programmes.find((p) => p.id === s.programme)?.name || "",
                s.registrationStatus,
                s.portalRegistrationStatus || "Not submitted",
                s.balance,
              ]),
              data.settings,
            ).catch((e) => notify(e.message, true))
          }
        >
          <Printer size={16} />
          PDF
        </Button>
        {data.permissions.includes("students") && (
          <Button onClick={() => navigate("/admin/register")}>
            <Plus size={17} />
            Add student
          </Button>
        )}
      </PageHeader>
      <div className="directory-summary">
        <div>
          <UsersIcon />
          <span>
            <strong>{data.students.length}</strong> Total students
          </span>
        </div>
        <div>
          <span className="status-dot" />
          <span>
            <strong>
              {
                data.students.filter(
                  (s) => s.registrationStatus === "Registered",
                ).length
              }
            </strong>{" "}
            Registered
          </span>
        </div>
        <div>
          <span className="status-dot amber-dot" />
          <span>
            <strong>
              {
                data.students.filter((s) => s.registrationStatus === "Pending")
                  .length
              }
            </strong>{" "}
            Pending registration
          </span>
        </div>
        <div>
          <GraduationCap size={17} />
          <span>
            <strong>{data.students.filter((s) => s.attending).length}</strong>{" "}
            Attending classes
          </span>
        </div>
      </div>
      <section className="card">
        <div className="table-toolbar">
          <SearchInput
            value={query}
            onChange={(v) => {
              setQuery(v);
              setPage(1);
            }}
            placeholder="Search name, student ID or phone number…"
          />
          <Select
            aria-label="Sort student directory"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name A–Z</option>
            <option value="balance">Highest balance</option>
          </Select>
        </div>
        <div className="directory-filters">
          <Select
            aria-label="Filter programme"
            value={programme}
            onChange={(e) => {
              setProgramme(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All programmes</option>
            {data.programmes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter portal registration status"
            value={portalStatus}
            onChange={(e) => {
              setPortalStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Portal submission status</option>
            <option value="Submitted">Submitted</option>
            <option value="Approved">Approved</option>
            <option value="not-submitted">Not submitted</option>
          </Select>
          <Select
            aria-label="Filter registration status"
            value={registration}
            onChange={(e) => {
              setRegistration(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Registration status</option>
            {["Registered", "Pending", "Not registered"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Select>
          <Select
            aria-label="Filter payment status"
            value={payment}
            onChange={(e) => {
              setPayment(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Payment status</option>
            {["Fully paid", "Partially paid", "Unpaid"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Select>
          <Select
            aria-label="Filter class attendance"
            value={classes}
            onChange={(e) => {
              setClasses(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Class participation</option>
            <option value="yes">Attending classes</option>
            <option value="no">Registration only</option>
          </Select>
          <Select
            aria-label="Filter academic year"
            value={year}
            onChange={(e) => {
              setYear(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All years</option>
            {[...new Set(data.students.map((s) => s.year))].sort().map((v) => (
              <option key={v}>{v}</option>
            ))}
          </Select>
          <button className="text-link" onClick={reset}>
            Reset filters
          </button>
        </div>
        <div className="table-wrap">
          <table className="directory-table">
            <thead>
              <tr>
                <th>STUDENT</th>
                <th>PROGRAMME</th>
                <th>REGISTRATION</th>
                <th>PORTAL SUBMISSION</th>
                <th>CLASSES</th>
                <th>TOTAL FEES</th>
                <th>AMOUNT PAID</th>
                <th>BALANCE</th>
                <th>RECEIPT</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((s) => {
                const p = data.programmes.find((p) => p.id === s.programme),
                  payments = data.payments.filter(
                    (p) => p.studentId === s.id && !p.voided,
                  );
                return (
                  <tr key={s.id}>
                    <td>
                      <div className="student-cell">
                        <Avatar name={fullName(s)} />
                        <button
                          className="cell-link"
                          onClick={() => navigate("/admin/students/" + s.id)}
                        >
                          <strong>{fullName(s)}</strong>
                          <small>{studentNumber(s)}</small>
                          <small>{s.phone}</small>
                        </button>
                      </div>
                    </td>
                    <td>
                      <span className={`programme-tag ${p?.color}`}>
                        {p?.name}
                      </span>
                      <small className="td-secondary">{s.year}</small>
                    </td>
                    <td>
                      <Badge>{s.registrationStatus}</Badge>
                    </td>
                    <td>
                      <Badge
                        kind={
                          s.portalRegistrationStatus === "Approved"
                            ? "green"
                            : s.portalRegistrationStatus === "Submitted"
                              ? "amber"
                              : "gray"
                        }
                      >
                        {s.portalRegistrationStatus || "Not submitted"}
                      </Badge>
                    </td>
                    <td>
                      <Badge kind={s.attending ? "blue" : "gray"}>
                        {s.attending ? "Attending" : "Not attending"}
                      </Badge>
                    </td>
                    <td>{ghs(s.netFees)}</td>
                    <td className="green-text">{ghs(s.paid)}</td>
                    <td className={s.balance ? "balance-due" : "balance-paid"}>
                      {ghs(s.balance)}
                    </td>
                    <td>
                      <Badge>
                        {payments.length
                          ? payments.every((p) => p.receiptStatus === "Sent")
                            ? "Sent"
                            : "Not sent"
                          : "No receipt"}
                      </Badge>
                    </td>
                    <td>
                      <button
                        className="icon-btn"
                        aria-label={`View ${fullName(s)}`}
                        onClick={() => navigate("/admin/students/" + s.id)}
                      >
                        <ArrowUpRight size={18} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!filtered.length && (
            <Empty
              title="No students found"
              description="Try changing your filters, or add a new student."
              action={
                <Button variant="secondary" onClick={reset}>
                  Clear filters
                </Button>
              }
            />
          )}
        </div>
        <div className="table-footer">
          <span>
            Showing {filtered.length ? (safePage - 1) * 10 + 1 : 0}–
            {Math.min(safePage * 10, filtered.length)} of {filtered.length}{" "}
            students
          </span>
          <div className="pagination">
            <Button
              variant="secondary"
              disabled={safePage === 1}
              onClick={() => setPage(safePage - 1)}
            >
              <ArrowLeft size={14} />
              Previous
            </Button>
            <span>
              {safePage} / {maxPage}
            </span>
            <Button
              variant="secondary"
              disabled={safePage === maxPage}
              onClick={() => setPage(safePage + 1)}
            >
              Next
              <ArrowRight size={14} />
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
function UsersIcon() {
  return <UserRound size={18} />;
}
const steps = [
  { name: "Personal details", icon: UserRound },
  { name: "Programme", icon: BookOpen },
  { name: "Registration options", icon: GraduationCap },
  { name: "Learning details", icon: ClipboardCheck },
  { name: "Fees & payment", icon: Wallet },
  { name: "Review & save", icon: Check },
];
function blankStudent(programme: string, year: string) {
  return {
    firstName: "",
    middleName: "",
    lastName: "",
    gender: "",
    dob: "",
    phone: "",
    whatsapp: "",
    email: "",
    address: "",
    guardianName: "",
    guardianPhone: "",
    programme,
    year,
    attending: true,
    classType: "Morning",
    subjects: [] as string[],
    registrationStatus: "Pending",
    registrationReference: "",
    previousExam: "",
    totalFees: 3000,
    registrationFee: 1200,
    classFee: 1800,
    discount: 0,
    initialPayment: 0,
    paymentMethod: "Mobile Money",
    paymentDate: today(),
    paymentReference: "",
    notes: "",
  };
}
export function Registration() {
  const { data, refresh, notify } = useApp(),
    [studentRecordId] = useState(() => crypto.randomUUID()),
    [step, setStep] = useState(0),
    [form, setForm] = useState(() => {
      const p = data.programmes.find((p) => p.active && p.id !== "remedial");
      return {
        ...blankStudent(p?.id || "", data.settings.academicYear),
        contactEmail: "",
        registrationStatus: isClassOnlyProgramme(p)
          ? "Not registered"
          : "Pending",
        totalFees: (p?.registrationFee || 0) + (p?.classFee || 0),
        registrationFee: p?.registrationFee || 0,
        classFee: p?.classFee || 0,
      };
    }),
    [stepError, setStepError] = useState(""),
    action = useFormAction();
  const update = (key: string, value: unknown) =>
    setForm((f) => ({ ...f, [key]: value }));
  const p = data.programmes.find((p) => p.id === form.programme);
  const classesOnly = isClassOnlyProgramme(p);
  const selectProgramme = (value: string) => {
    const p = data.programmes.find((p) => p.id === value)!;
    setForm((f) => ({
      ...f,
      programme: value,
      subjects: [],
      attending: true,
      registrationStatus: isClassOnlyProgramme(p)
        ? "Not registered"
        : "Pending",
      registrationReference: "",
      totalFees: p.registrationFee + p.classFee,
      registrationFee: p.registrationFee,
      classFee: p.classFee,
    }));
  };
  const attendance = (v: boolean) =>
    setForm((f) => ({
      ...f,
      attending: v,
      classFee: v ? p?.classFee || 0 : 0,
      totalFees: f.registrationFee + (v ? p?.classFee || 0 : 0),
    }));
  const next = () => {
    if (
      step === 0 &&
      (!form.firstName.trim() || !form.lastName.trim() || !form.phone.trim())
    ) {
      setStepError("Please enter first name, last name and phone number.");
      return;
    }
    if (step === 1 && !p) {
      setStepError("Choose a programme.");
      return;
    }
    if (
      step === 0 &&
      form.contactEmail &&
      !/^\S+@\S+\.\S+$/.test(form.contactEmail)
    ) {
      setStepError("Enter a valid contact email address or leave it blank.");
      return;
    }
    if (
      step === 4 &&
      (form.discount > form.totalFees ||
        form.initialPayment > form.totalFees - form.discount)
    ) {
      setStepError("Discount and payment must not exceed the agreed fee.");
      return;
    }
    setStepError("");
    setStep(Math.min(5, step + 1));
  };
  const save = (pending = false) =>
    action.run(async () => {
      const student = await api<Student>("/students", {
        ...form,
        studentId: studentRecordId,
        ...(pending && !classesOnly ? { registrationStatus: "Pending" } : {}),
      });
      await refresh();
      notify(`${fullName(student)} added successfully.`);
      navigate("/admin/students/" + student.id);
    });
  return (
    <>
      <PageHeader
        eyebrow="STUDENT REGISTRATION"
        title="Where success is assured"
        description="Let’s get your new student set up, one simple step at a time."
      >
        <Button variant="secondary" onClick={() => navigate("/admin/students")}>
          Cancel
        </Button>
      </PageHeader>
      <div className="registration-layout">
        <aside className="card wizard-sidebar">
          <div className="wizard-sidebar-title">
            NEW STUDENT<span>Step {step + 1} of 6</span>
          </div>
          {steps.map((s, i) => (
            <button
              key={s.name}
              className={`wizard-step ${i === step ? "current" : ""} ${i < step ? "complete" : ""}`}
              disabled={i > step}
              onClick={() => {
                setStep(i);
                setStepError("");
              }}
            >
              <span>
                {i < step ? <Check size={17} /> : <s.icon size={18} />}
              </span>
              <div>
                <strong>{s.name}</strong>
                <small>
                  {i < step
                    ? "Completed"
                    : i === step
                      ? "In progress"
                      : "Up next"}
                </small>
              </div>
            </button>
          ))}
          <div className="wizard-tip">
            <GraduationCap size={24} />
            <p>Registration and class participation are tracked separately.</p>
          </div>
        </aside>
        <section className="card wizard-main">
          <SectionHeader
            title={steps[step].name}
            description={
              [
                "The essentials, and the people who support them.",
                "Choose the path that fits their academic goals.",
                classesOnly
                  ? "Choose their class session and learning support."
                  : "Examination registration, with or without classes.",
                classesOnly
                  ? "Choose their subjects and academic year."
                  : "Keep their subjects and examination details together.",
                "Set the agreed fees and optionally record a first instalment.",
                "Make sure everything looks right before saving.",
              ][step]
            }
          />
          <div className="wizard-content">
            {step === 0 && (
              <div className="form-grid">
                {[
                  ["First name", "firstName", "text", true],
                  ["Last name", "lastName", "text", true],
                  ["Middle name", "middleName", "text", false],
                ].map(([label, key, type, required]) => (
                  <Field
                    key={String(key)}
                    label={String(label)}
                    required={!!required}
                  >
                    <Input
                      value={String(form[key as keyof typeof form])}
                      onChange={(e) => update(String(key), e.target.value)}
                      required={!!required}
                    />
                  </Field>
                ))}
                <Field label="Gender">
                  <Select
                    value={form.gender}
                    onChange={(e) => update("gender", e.target.value)}
                  >
                    <option value="">Select gender</option>
                    <option>Female</option>
                    <option>Male</option>
                    <option>Prefer not to say</option>
                  </Select>
                </Field>
                <Field label="Date of birth">
                  <Input
                    type="date"
                    max={today()}
                    value={form.dob}
                    onChange={(e) => update("dob", e.target.value)}
                  />
                </Field>
                <Field label="Phone number" required>
                  <Input
                    type="tel"
                    placeholder="+233 24 XXX XXXX"
                    value={form.phone}
                    onChange={(e) => update("phone", e.target.value)}
                  />
                </Field>
                <Field label="WhatsApp number">
                  <Input
                    type="tel"
                    placeholder="Same as phone, if left blank"
                    value={form.whatsapp}
                    onChange={(e) => update("whatsapp", e.target.value)}
                  />
                </Field>
                <Field label="Student email (automatic)">
                  <Input
                    readOnly
                    value={
                      form.firstName.trim() && form.lastName.trim()
                        ? studentEmailBase(form.firstName, form.lastName)
                        : ""
                    }
                    placeholder="firstname.surname@enccollege.site"
                  />
                </Field>
                <Field label="Contact email (optional)">
                  <Input
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) => update("contactEmail", e.target.value)}
                    placeholder="For receipt delivery, if available"
                  />
                </Field>
                <div className="info-note span-2">
                  The index number and student email are assigned when you save.
                  Students contact the academy for password recovery.
                </div>
                <Field label="Residential address" className="span-2">
                  <Input
                    value={form.address}
                    onChange={(e) => update("address", e.target.value)}
                  />
                </Field>
                <div className="form-divider span-2">PARENT / GUARDIAN</div>
                <Field label="Guardian name">
                  <Input
                    value={form.guardianName}
                    onChange={(e) => update("guardianName", e.target.value)}
                  />
                </Field>
                <Field label="Guardian phone">
                  <Input
                    type="tel"
                    value={form.guardianPhone}
                    onChange={(e) => update("guardianPhone", e.target.value)}
                  />
                </Field>
              </div>
            )}
            {step === 1 && (
              <>
                <div className="programme-choices">
                  {data.programmes
                    .filter((p) => p.active && p.id !== "remedial")
                    .map((p) => (
                      <button
                        key={p.id}
                        className={`programme-choice ${p.id === form.programme ? "selected" : ""}`}
                        onClick={() => selectProgramme(p.id)}
                      >
                        <span className={`programme-choice-icon ${p.color}`}>
                          <BookOpen size={25} />
                        </span>
                        <span>
                          <strong>{p.name}</strong>
                          <small>{p.description}</small>
                        </span>
                        <span className="radio-circle">
                          {p.id === form.programme && <span />}
                        </span>
                      </button>
                    ))}
                </div>
                <Field label="Academic / examination year" required>
                  <Input
                    type="number"
                    min="2020"
                    max="2100"
                    value={form.year}
                    onChange={(e) => update("year", e.target.value)}
                  />
                </Field>
              </>
            )}
            {step === 2 && (
              <>
                <div className="attendance-choices">
                  <button
                    className={`attendance-choice ${form.attending ? "selected" : ""}`}
                    onClick={() => attendance(true)}
                  >
                    <GraduationCap size={32} />
                    <strong>
                      {classesOnly ? p?.name : "Registration + classes"}
                    </strong>
                    <p>
                      Join academy classes and get focused support in your
                      chosen subjects.
                    </p>
                    <span>
                      {form.attending ? (
                        <>
                          <Check size={15} />
                          Selected
                        </>
                      ) : (
                        "Choose this option"
                      )}
                    </span>
                  </button>
                  {!classesOnly && (
                    <button
                      className={`attendance-choice ${!form.attending ? "selected" : ""}`}
                      onClick={() => attendance(false)}
                    >
                      <ClipboardCheck size={32} />
                      <strong>Registration only</strong>
                      <p>
                        Get examination registration support without attending
                        academy classes.
                      </p>
                      <span>
                        {!form.attending ? (
                          <>
                            <Check size={15} />
                            Selected
                          </>
                        ) : (
                          "Choose this option"
                        )}
                      </span>
                    </button>
                  )}
                </div>
                {form.attending && (
                  <Field label="Class session">
                    <Select
                      value={form.classType}
                      onChange={(e) => update("classType", e.target.value)}
                    >
                      <option>Morning</option>
                      <option>Afternoon</option>
                      <option>Evening</option>
                      <option>Weekend</option>
                    </Select>
                  </Field>
                )}
              </>
            )}
            {step === 3 && (
              <>
                <div className="form-grid">
                  <Field
                    label={
                      classesOnly ? "Programme" : "Examination / programme"
                    }
                  >
                    <Input value={p?.name || ""} readOnly />
                  </Field>
                  <Field
                    label={classesOnly ? "Academic year" : "Examination year"}
                  >
                    <Input
                      value={form.year}
                      onChange={(e) => update("year", e.target.value)}
                    />
                  </Field>
                  {!classesOnly && (
                    <Field label="Registration status">
                      <Select
                        value={form.registrationStatus}
                        onChange={(e) =>
                          update("registrationStatus", e.target.value)
                        }
                      >
                        {["Pending", "Registered", "Not registered"].map(
                          (s) => (
                            <option key={s}>{s}</option>
                          ),
                        )}
                      </Select>
                    </Field>
                  )}
                  {!classesOnly && (
                    <Field label="Registration reference">
                      <Input
                        placeholder="Add when available"
                        value={form.registrationReference}
                        onChange={(e) =>
                          update("registrationReference", e.target.value)
                        }
                      />
                    </Field>
                  )}
                </div>
                <h4 className="form-subheading">Selected subjects</h4>
                <div className="subject-options">
                  {p?.subjects.map((s) => (
                    <CheckOption
                      key={s}
                      checked={form.subjects.includes(s)}
                      onChange={(v) =>
                        update(
                          "subjects",
                          v
                            ? [...form.subjects, s]
                            : form.subjects.filter((x) => x !== s),
                        )
                      }
                    >
                      {s}
                    </CheckOption>
                  ))}
                </div>
                {!classesOnly && (
                  <Field label="Previous examination details (optional)">
                    <textarea
                      className="input"
                      rows={2}
                      value={form.previousExam}
                      onChange={(e) => update("previousExam", e.target.value)}
                      placeholder="Previous year, index number or results…"
                    />
                  </Field>
                )}
              </>
            )}
            {step === 4 && (
              <>
                <div className="form-grid">
                  <Field label="Registration fee (GH₵)">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.registrationFee}
                      disabled={classesOnly}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        setForm((f) => ({
                          ...f,
                          registrationFee: value,
                          totalFees: value + f.classFee,
                        }));
                      }}
                    />
                  </Field>
                  <Field label="Class fee (GH₵)">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={!form.attending}
                      value={form.classFee}
                      onChange={(e) => {
                        const value = Number(e.target.value);
                        setForm((f) => ({
                          ...f,
                          classFee: value,
                          totalFees: value + f.registrationFee,
                        }));
                      }}
                    />
                  </Field>
                  <Field label="Total agreed fee (GH₵)" required>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.totalFees}
                      onChange={(e) =>
                        update("totalFees", Number(e.target.value))
                      }
                    />
                  </Field>
                  <Field label="Discount (GH₵)">
                    <Input
                      type="number"
                      min="0"
                      max={form.totalFees}
                      step="0.01"
                      value={form.discount}
                      onChange={(e) =>
                        update("discount", Number(e.target.value))
                      }
                    />
                  </Field>
                  {data.permissions.includes("payments") && (
                    <>
                      <div className="form-divider span-2">
                        FIRST PAYMENT (OPTIONAL)
                      </div>
                      <Field label="Amount paid now (GH₵)">
                        <Input
                          type="number"
                          min="0"
                          max={form.totalFees - form.discount}
                          step="0.01"
                          value={form.initialPayment}
                          onChange={(e) =>
                            update("initialPayment", Number(e.target.value))
                          }
                        />
                      </Field>
                      <Field label="Payment method">
                        <Select
                          value={form.paymentMethod}
                          onChange={(e) =>
                            update("paymentMethod", e.target.value)
                          }
                        >
                          {[
                            "Mobile Money",
                            "Cash",
                            "Bank Transfer",
                            "Other",
                          ].map((p) => (
                            <option key={p}>{p}</option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Payment date">
                        <Input
                          type="date"
                          max={today()}
                          value={form.paymentDate}
                          onChange={(e) =>
                            update("paymentDate", e.target.value)
                          }
                        />
                      </Field>
                      <Field label="Transaction reference">
                        <Input
                          value={form.paymentReference}
                          onChange={(e) =>
                            update("paymentReference", e.target.value)
                          }
                        />
                      </Field>
                    </>
                  )}
                </div>
                <div className="new-balance">
                  <span>Outstanding balance</span>
                  <strong>
                    {ghs(form.totalFees - form.discount - form.initialPayment)}
                  </strong>
                </div>
              </>
            )}
            {step === 5 && (
              <>
                <div className="review-student">
                  <Avatar
                    name={form.firstName + " " + form.lastName}
                    size="large"
                  />
                  <div>
                    <h2>
                      {form.firstName} {form.middleName} {form.lastName}
                    </h2>
                    <p>{form.phone}</p>
                  </div>
                </div>
                <div className="review-grid">
                  {[
                    [
                      "Student email",
                      studentEmailBase(form.firstName, form.lastName),
                    ],
                    [
                      "Index number",
                      `ENC/${new Date().getUTCFullYear()}/… · Assigned on save`,
                    ],
                    ["Contact email", form.contactEmail || "Not provided"],
                    ["Programme", p?.name],
                    ["Academic year", form.year],
                    ["Registration", form.registrationStatus],
                    [
                      "Classes",
                      form.attending
                        ? "Attending · " + form.classType
                        : "Registration only",
                    ],
                    ["Subjects", form.subjects.join(", ") || "Not selected"],
                    ["Guardian", form.guardianName || "Not specified"],
                    ["Agreed fees", ghs(form.totalFees)],
                    ["Discount", ghs(form.discount)],
                    ["Initial payment", ghs(form.initialPayment)],
                    [
                      "Outstanding balance",
                      ghs(form.totalFees - form.discount - form.initialPayment),
                    ],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <span>{label}</span>
                      <strong>{value}</strong>
                    </div>
                  ))}
                </div>
                <div className="info-note">
                  <Check size={17} /> A unique index number and student email
                  will be assigned when you save. Students with the same name
                  receive a numbered email variant.
                </div>
              </>
            )}
            <FormError error={stepError || action.error} />
          </div>
          <div className="wizard-footer">
            <Button
              variant="secondary"
              disabled={step === 0 || action.loading}
              onClick={() => {
                setStep(step - 1);
                setStepError("");
              }}
            >
              <ArrowLeft size={16} />
              Back
            </Button>
            <span>Step {step + 1} of 6</span>
            {step < 5 ? (
              <Button onClick={next}>
                Continue
                <ArrowRight size={16} />
              </Button>
            ) : (
              <div className="row-actions">
                {!classesOnly && (
                  <Button
                    variant="secondary"
                    loading={action.loading}
                    onClick={() => save(true)}
                  >
                    Save as pending
                  </Button>
                )}
                <Button loading={action.loading} onClick={() => save()}>
                  <Check size={16} />
                  {form.initialPayment > 0
                    ? "Save & record payment"
                    : "Save student"}
                </Button>
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
export function StudentProfile({ id }: { id: string }) {
  const { data, refresh, notify, user } = useApp(),
    s = data.students.find((s) => s.id === id),
    [tab, setTab] = useState("Overview"),
    [edit, setEdit] = useState(false),
    [payment, setPayment] = useState(false),
    [receipt, setReceipt] = useState<Payment | null>(null),
    [status, setStatus] = useState(false),
    [portalAccount, setPortalAccount] = useState(false),
    action = useFormAction(),
    portalApproval = useFormAction(),
    portalPreviewAction = useFormAction();
  if (!s)
    return (
      <Empty
        title="Student not found"
        action={
          <Button onClick={() => navigate("/admin/students")}>
            Back to students
          </Button>
        }
      />
    );
  const p = data.programmes.find((p) => p.id === s.programme),
    payments = data.payments
      .filter((p) => p.studentId === s.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    classes = data.classes.filter(
      (c) => c.studentIds.includes(s.id) && s.attending,
    ),
    activities = data.activities
      .filter((a) => a.studentId === s.id)
      .sort((a, b) => b.at.localeCompare(a.at));
  const own = user.role === "Student";
  const canPreviewPortal =
    user.role === "Super Admin" || user.role === "Administrator";
  const labelValue = (label: string, value: unknown) => (
    <div className="profile-detail" key={label}>
      <span>{label}</span>
      <strong>{String(value || "Not specified")}</strong>
    </div>
  );
  return (
    <>
      {!own && (
        <button
          className="back-link"
          onClick={() => navigate("/admin/students")}
        >
          <ArrowLeft size={15} />
          Back to students
        </button>
      )}
      <section className="card profile-hero">
        <div className="profile-identity">
          <Avatar name={fullName(s)} size="large" />
          <div>
            <div className="profile-title">
              <h1>{fullName(s)}</h1>
              <Badge>{s.registrationStatus}</Badge>
            </div>
            <p>
              {studentNumber(s)}
              <span>·</span>
              {p?.name}
              <span>·</span>
              {s.year}
            </p>
            <div className="profile-contact">
              <span>
                <Phone size={14} />
                {s.phone}
              </span>
              {s.email && (
                <span>
                  <Mail size={14} />
                  {s.email}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="profile-actions">
          {canPreviewPortal && (
            <Button
              variant="secondary"
              loading={portalPreviewAction.loading}
              onClick={() =>
                portalPreviewAction.run(async () => {
                  await api(
                    `/students/${encodeURIComponent(s.id)}/portal-preview`,
                    {},
                    "POST",
                  );
                  await refresh();
                  navigate(
                    `/admin/students/${encodeURIComponent(s.id)}/portal-preview`,
                  );
                })
              }
            >
              <Eye size={15} />
              View student portal
            </Button>
          )}
          {data.permissions.includes("students") && (
            <Button variant="secondary" onClick={() => setPortalAccount(true)}>
              <UserRoundCheck size={15} />
              {s.accountUid ? "Portal access" : "Create portal account"}
            </Button>
          )}
          {data.permissions.includes("students") && (
            <Button variant="secondary" onClick={() => setEdit(true)}>
              <Edit3 size={15} />
              Edit profile
            </Button>
          )}
          {data.permissions.includes("payments") && (
            <Button onClick={() => setPayment(true)} disabled={s.balance <= 0}>
              <Plus size={16} />
              Record payment
            </Button>
          )}
        </div>
      </section>
      <FormError error={portalPreviewAction.error} />
      <div className="profile-finances">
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
          <strong className={s.balance ? "amber-text" : "green-text"}>
            {ghs(s.balance)}
          </strong>
        </div>
        <div>
          <span>Payment status</span>
          <Badge>{s.paymentStatus}</Badge>
        </div>
      </div>
      <section className="card">
        <div className="tabs">
          {[
            "Overview",
            "Payments",
            "Registration",
            "Classes",
            "Receipts",
            "Activity history",
          ].map((t) => (
            <button
              key={t}
              className={tab === t ? "active" : ""}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="profile-tab-content">
          {tab === "Overview" && (
            <div className="profile-overview">
              <div>
                <SectionHeader title="Personal information" />
                <div className="profile-detail-grid">
                  {[
                    ["Full name", fullName(s)],
                    ["Gender", s.gender],
                    ["Date of birth", s.dob ? niceDate(s.dob) : ""],
                    ["Phone number", s.phone],
                    ["WhatsApp", s.whatsapp || s.phone],
                    ["Student email", s.email],
                    ["Contact email", s.contactEmail || "Not provided"],
                    ["Address", s.address],
                    ["Registered on", niceDate(s.createdAt)],
                  ].map(([k, v]) => labelValue(k, v))}
                </div>
              </div>
              <div>
                <SectionHeader title="Programme & guardian" />
                <div className="profile-detail-grid">
                  {[
                    ["Programme", p?.name],
                    ["Academic year", s.year],
                    [
                      "Participation",
                      s.attending ? "Attending classes" : "Registration only",
                    ],
                    ["Session", s.attending ? s.classType : "Not applicable"],
                    ["Guardian name", s.guardianName],
                    ["Guardian phone", s.guardianPhone],
                    ["Notes", s.notes],
                  ].map(([k, v]) => labelValue(k || "", v))}
                </div>
              </div>
            </div>
          )}
          {(tab === "Payments" || tab === "Receipts") && (
            <>
              <SectionHeader
                title={
                  tab === "Payments" ? "Payment history" : "Student receipts"
                }
                description="Each receipt preserves the balance at the time of payment."
              />
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>DATE</th>
                      <th>RECEIPT</th>
                      <th>METHOD</th>
                      <th>AMOUNT</th>
                      <th>
                        {tab === "Receipts" ? "DELIVERY" : "BALANCE AT PAYMENT"}
                      </th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td>{niceDate(p.date)}</td>
                        <td>
                          <strong>{p.receiptNumber}</strong>
                          {p.voided && (
                            <small className="red-text">Reversed</small>
                          )}
                        </td>
                        <td>
                          {p.method}
                          <small className="td-secondary">{p.reference}</small>
                        </td>
                        <td className="amount-text">{ghs(p.amount)}</td>
                        <td>
                          {tab === "Receipts" ? (
                            <Badge>
                              {p.voided ? "Reversed" : p.receiptStatus}
                            </Badge>
                          ) : (
                            ghs(p.balanceAfter)
                          )}
                        </td>
                        <td>
                          <Button variant="ghost" onClick={() => setReceipt(p)}>
                            View receipt
                            <ArrowUpRight size={14} />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!payments.length && (
                  <Empty
                    title="No payments yet"
                    description="Payment records and receipts will appear here."
                  />
                )}
              </div>
            </>
          )}
          {tab === "Registration" && (
            <>
              <SectionHeader
                title="Examination & portal registration"
                description="Approving a portal submission is separate from confirming official examination registration."
                action={
                  data.permissions.includes("students") ? (
                    <div className="row-actions">
                      {s.portalRegistrationStatus === "Submitted" && (
                        <Button
                          loading={portalApproval.loading}
                          onClick={() =>
                            portalApproval.run(async () => {
                              await api(
                                "/students/" + s.id,
                                { portalRegistrationStatus: "Approved" },
                                "PATCH",
                              );
                              await refresh();
                              notify("Portal registration approved.");
                            })
                          }
                        >
                          <Check size={15} />
                          Approve portal submission
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        onClick={() => setStatus(true)}
                      >
                        <Edit3 size={15} />
                        Update registration
                      </Button>
                    </div>
                  ) : null
                }
              />
              <FormError error={portalApproval.error} />
              <div className="profile-detail-grid">
                {[
                  ["Examination / programme", p?.name],
                  ["Examination year", s.year],
                  ["Registration status", s.registrationStatus],
                  ["Registration reference", s.registrationReference],
                  [
                    "Student portal submission",
                    s.portalRegistrationStatus || "Not submitted",
                  ],
                  ["Previous examination", s.previousExam],
                  [
                    "Class participation",
                    s.attending ? "Attending" : "Not attending",
                  ],
                ].map(([k, v]) => labelValue(k || "", v))}
              </div>
              <h4 className="form-subheading">Selected subjects</h4>
              <div className="subject-tags">
                {s.subjects.length ? (
                  s.subjects.map((x) => <span key={x}>{x}</span>)
                ) : (
                  <p>No subjects selected.</p>
                )}
              </div>
            </>
          )}
          {tab === "Classes" && (
            <>
              <SectionHeader
                title="Class participation"
                description={
                  s.attending
                    ? `${s.classType} session · ${classes.length} assigned classes`
                    : "This student is registered without joining classes."
                }
                action={
                  data.permissions.includes("students") ? (
                    <Button
                      variant="secondary"
                      loading={action.loading}
                      onClick={() =>
                        action.run(async () => {
                          await api(
                            "/students/" + s.id,
                            { attending: !s.attending },
                            "PATCH",
                          );
                          await refresh();
                          notify("Class participation updated.");
                        })
                      }
                    >
                      {s.attending
                        ? "Set to registration only"
                        : "Enable classes"}
                    </Button>
                  ) : null
                }
              />
              {classes.length ? (
                <div className="class-profile-grid">
                  {classes.map((c) => (
                    <div className="class-profile-card" key={c.id}>
                      <BookOpen size={22} />
                      <h3>{c.name}</h3>
                      <p>{c.teacher}</p>
                      <span>
                        <Clock3 size={14} />
                        {c.schedule}
                      </span>
                      <Badge>{c.status}</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <Empty
                  title={
                    s.attending
                      ? "No classes assigned yet"
                      : "Registration only"
                  }
                  description={
                    s.attending
                      ? "The class coordinator can enrol this student in a class."
                      : "Class participation is separate from examination registration."
                  }
                />
              )}
            </>
          )}
          {tab === "Activity history" && (
            <>
              <SectionHeader title="Student activity" />
              <div className="student-timeline">
                {activities.map((a) => (
                  <div key={a.id}>
                    <span className="timeline-dot" />
                    <div>
                      <strong>{a.action}</strong>
                      <p>{a.detail}</p>
                      <small>
                        {niceDate(a.at)} · {displayStaffName(a.by)}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
              {!activities.length && <Empty title="No activity recorded" />}
            </>
          )}
          <FormError error={action.error} />
        </div>
      </section>
      {!own && s.balance > 0 && (
        <div className="profile-reminder">
          <div>
            <h3>A friendly reminder can go a long way.</h3>
            <p>Help this student keep their payments on track.</p>
          </div>
          <a
            className="btn btn-secondary"
            target="_blank"
            rel="noreferrer"
            href={whatsappUrl(
              s.whatsapp || s.phone,
              `Hello ${s.firstName}, this is a friendly reminder from ${data.settings.name}. Your outstanding balance is ${ghs(s.balance)}. Index number: ${studentNumber(s)}. Please contact the academy to discuss payment. Thank you.`,
            )}
          >
            <MessageCircle size={16} />
            Open payment reminder
          </a>
        </div>
      )}
      {edit && <EditStudent student={s} onClose={() => setEdit(false)} />}{" "}
      {payment && (
        <PaymentModal
          student={s}
          onClose={() => setPayment(false)}
          onRecorded={setReceipt}
        />
      )}{" "}
      {receipt && (
        <ReceiptModal payment={receipt} onClose={() => setReceipt(null)} />
      )}{" "}
      {status && (
        <RegistrationStatus student={s} onClose={() => setStatus(false)} />
      )}
      {portalAccount && (
        <PortalAccount student={s} onClose={() => setPortalAccount(false)} />
      )}
    </>
  );
}
function EditStudent({
  student,
  onClose,
}: {
  student: Student;
  onClose: () => void;
}) {
  const { refresh, notify, data } = useApp(),
    [form, setForm] = useState(student),
    action = useFormAction();
  const update = (key: string, v: unknown) =>
    setForm((f) => ({ ...f, [key]: v }));
  return (
    <Modal
      title="Edit student profile"
      subtitle={studentNumber(student)}
      onClose={onClose}
      wide
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            await api("/students/" + student.id, form, "PATCH");
            await refresh();
            notify("Student profile updated.");
            onClose();
          });
        }}
      >
        <div className="form-grid">
          {[
            ["First name", "firstName"],
            ["Last name", "lastName"],
            ["Middle name", "middleName"],
            ["Phone number", "phone"],
            ["WhatsApp number", "whatsapp"],
            ["Email address", "email"],
            ["Contact email", "contactEmail"],
            ["Address", "address"],
            ["Guardian name", "guardianName"],
            ["Guardian phone", "guardianPhone"],
            ["Academic year", "year"],
          ].map(([label, key]) => (
            <Field
              label={label}
              key={key}
              required={["firstName", "lastName", "phone"].includes(key)}
            >
              <Input
                type={
                  key === "email" || key === "contactEmail" ? "email" : "text"
                }
                value={String(form[key as keyof Student] || "")}
                onChange={(e) => update(key, e.target.value)}
                required={["firstName", "lastName", "phone"].includes(key)}
                disabled={
                  key === "email" &&
                  !!(student.indexNumber || student.accountUid)
                }
              />
              {key === "email" &&
                (student.indexNumber || student.accountUid) && (
                  <span className="small-copy">
                    This student email is assigned automatically.
                  </span>
                )}
            </Field>
          ))}
          <Field label="Date of birth">
            <Input
              type="date"
              max={today()}
              value={form.dob}
              onChange={(e) => update("dob", e.target.value)}
            />
          </Field>
          <Field label="Gender">
            <Select
              value={form.gender}
              onChange={(e) => update("gender", e.target.value)}
            >
              <option value="">Not specified</option>
              <option>Female</option>
              <option>Male</option>
              <option>Prefer not to say</option>
            </Select>
          </Field>
          {data.permissions.includes("payments") && (
            <>
              <Field label="Total agreed fees (GH₵)">
                <Input
                  type="number"
                  min={form.paid}
                  step="0.01"
                  value={form.totalFees}
                  onChange={(e) => update("totalFees", Number(e.target.value))}
                />
              </Field>
              <Field label="Discount (GH₵)">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  max={form.totalFees - form.paid}
                  value={form.discount}
                  onChange={(e) => update("discount", Number(e.target.value))}
                />
              </Field>
            </>
          )}
          <Field label="Notes" className="span-2">
            <textarea
              className="input"
              rows={3}
              value={form.notes}
              onChange={(e) => update("notes", e.target.value)}
            />
          </Field>
        </div>
        <FormError error={action.error} />
        <div className="modal-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={action.loading}>
            <Check size={16} />
            Save changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}
function RegistrationStatus({
  student,
  onClose,
}: {
  student: Student;
  onClose: () => void;
}) {
  const { refresh, notify } = useApp(),
    [status, setStatus] = useState(student.registrationStatus),
    [reference, setReference] = useState(student.registrationReference),
    action = useFormAction();
  return (
    <Modal
      title="Update registration"
      subtitle={fullName(student)}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            await api(
              "/students/" + student.id,
              { registrationStatus: status, registrationReference: reference },
              "PATCH",
            );
            await refresh();
            notify("Examination registration updated.");
            onClose();
          });
        }}
      >
        <Field label="Registration status">
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option>Pending</option>
            <option>Registered</option>
            <option>Not registered</option>
          </Select>
        </Field>
        <Field label="Registration reference">
          <Input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Official registration reference"
          />
        </Field>
        <FormError error={action.error} />
        <div className="modal-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={action.loading}>
            Update registration
          </Button>
        </div>
      </form>
    </Modal>
  );
}
