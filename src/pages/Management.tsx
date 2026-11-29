import { useState } from "react";
import {
  Plus,
  Edit3,
  BookOpen,
  GraduationCap,
  Users,
  CalendarDays,
  Clock3,
  Check,
  CheckCircle2,
  ArrowLeft,
  ArrowUpRight,
  RefreshCw,
  Phone,
  MessageCircle,
  Download,
  Wallet,
  ChartNoAxesCombined,
  ShieldCheck,
  UserRoundCog,
  Mail,
  MapPin,
  Send,
  LockKeyhole,
  ExternalLink,
  ArrowRight,
  X,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useApp } from "../context";
import {
  Button,
  PageHeader,
  SectionHeader,
  Modal,
  Field,
  Input,
  Select,
  FormError,
  useFormAction,
  Avatar,
  Badge,
  SearchInput,
  Empty,
  CheckOption,
} from "../components";
import {
  api,
  ghs,
  fullName,
  niceDate,
  today,
  exportCsv,
  reportPdf,
  navigate,
  whatsappUrl,
  isSystemAdministrator,
  displayStaffName,
} from "../lib";
import { isClassOnlyProgramme } from "../defaults";
import { enquiryStatuses } from "../business";
import type { Programme, SchoolClass, Enquiry, User } from "../types";
import { Stat } from "./Dashboard";
const classWeekDays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
type ClassScheduleEntry = {
  rowId: string;
  day: string;
  subject: string;
  time: string;
  teacher: string;
};
const newClassScheduleEntry = (day = classWeekDays[0]): ClassScheduleEntry => ({
  rowId: crypto.randomUUID(),
  day,
  subject: "",
  time: "",
  teacher: "",
});
type ClassFormState = Omit<SchoolClass, "weeklySchedule"> & {
  weeklySchedule: ClassScheduleEntry[];
};
export function Programmes() {
  const { data } = useApp(),
    [edit, setEdit] = useState<Programme | null>(null),
    [add, setAdd] = useState(false);
  return (
    <>
      <PageHeader
        eyebrow="PROGRAMME MANAGEMENT"
        title="Different paths. Brighter futures."
        description="Shape your academy’s programmes, subjects and current fees."
      >
        {data.permissions.includes("programmes") && (
          <Button onClick={() => setAdd(true)}>
            <Plus size={17} />
            Add programme
          </Button>
        )}
      </PageHeader>
      <div className="programme-grid">
        {data.programmes
          .filter((p) => p.id !== "remedial")
          .map((p) => (
            <section
              className={`card programme-card programme-${p.color}`}
              key={p.id}
            >
              <div className="programme-card-top">
                <div className={`programme-large-icon ${p.color}`}>
                  <GraduationCap size={30} strokeWidth={1.6} />
                </div>
                <Badge>{p.active ? "Active" : "Inactive"}</Badge>
              </div>
              <div className="eyebrow">{p.year} ACADEMIC YEAR</div>
              <h2>{p.name}</h2>
              <p className="programme-description">{p.description}</p>
              <div className="programme-fees">
                <div>
                  <span>Registration fee</span>
                  <strong>{ghs(p.registrationFee)}</strong>
                </div>
                <div>
                  <span>Tuition / class fee</span>
                  <strong>{ghs(p.classFee)}</strong>
                </div>
                <div>
                  <span>Total with classes</span>
                  <strong>{ghs(p.registrationFee + p.classFee)}</strong>
                </div>
              </div>
              <div className="programme-meta">
                <span>
                  <Users size={15} />
                  {
                    data.students.filter((s) => s.programme === p.id).length
                  }{" "}
                  students
                </span>
                <span>
                  <Clock3 size={15} />
                  {p.duration}
                </span>
              </div>
              <h4>Subjects offered</h4>
              <div className="subject-tags">
                {p.subjects.map((s) => (
                  <span key={s}>{s}</span>
                ))}
              </div>
              {p.deadline && (
                <div className="programme-deadline">
                  <CalendarDays size={15} />
                  Register by {niceDate(p.deadline)}
                </div>
              )}
              {data.permissions.includes("programmes") && (
                <Button variant="secondary" onClick={() => setEdit(p)}>
                  <Edit3 size={15} />
                  Edit programme
                  <ArrowUpRight size={15} />
                </Button>
              )}
            </section>
          ))}
      </div>
      <div className="info-note">
        <ShieldCheck size={17} />
        Programme fee changes apply to new registrations. Existing students keep
        their agreed fees.
      </div>
      {(edit || add) && (
        <ProgrammeForm
          programme={edit || undefined}
          onClose={() => {
            setEdit(null);
            setAdd(false);
          }}
        />
      )}
    </>
  );
}
function ProgrammeForm({
  programme,
  onClose,
}: {
  programme?: Programme;
  onClose: () => void;
}) {
  const { refresh, notify } = useApp(),
    [f, setF] = useState(
      programme || {
        id: "",
        name: "",
        description: "",
        registrationFee: 0,
        classFee: 0,
        duration: "",
        year: String(new Date().getFullYear()),
        deadline: "",
        active: true,
        subjects: [],
        color: "blue",
      },
    ),
    [subjects, setSubjects] = useState(f.subjects.join(", ")),
    action = useFormAction();
  const update = (k: string, v: unknown) => setF((f) => ({ ...f, [k]: v }));
  return (
    <Modal
      title={programme ? "Edit programme" : "Create a programme"}
      subtitle="Build a clear path for your students."
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            await api(
              "/programmes" + (programme ? "/" + programme.id : ""),
              {
                ...f,
                subjects: subjects
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              },
              programme ? "PATCH" : "POST",
            );
            await refresh();
            notify("Programme saved.");
            onClose();
          });
        }}
      >
        <Field label="Programme name" required>
          <Input
            value={f.name}
            required
            onChange={(e) => update("name", e.target.value)}
          />
        </Field>
        <Field label="Description">
          <textarea
            rows={3}
            className="input"
            value={f.description}
            onChange={(e) => update("description", e.target.value)}
          />
        </Field>
        <div className="form-grid">
          <Field label="Registration fee (GH₵)">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={f.registrationFee}
              onChange={(e) =>
                update("registrationFee", Number(e.target.value))
              }
            />
          </Field>
          <Field label="Class fee (GH₵)">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={f.classFee}
              onChange={(e) => update("classFee", Number(e.target.value))}
            />
          </Field>
          <Field label="Academic year">
            <Input
              value={f.year}
              onChange={(e) => update("year", e.target.value)}
            />
          </Field>
          <Field label="Duration">
            <Input
              placeholder="e.g. 6 months"
              value={f.duration}
              onChange={(e) => update("duration", e.target.value)}
            />
          </Field>
          <Field label="Registration deadline">
            <Input
              type="date"
              value={f.deadline}
              onChange={(e) => update("deadline", e.target.value)}
            />
          </Field>
          <Field label="Status">
            <Select
              value={f.active ? "active" : "inactive"}
              onChange={(e) => update("active", e.target.value === "active")}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </Field>
        </div>
        <Field label="Subjects (separate with commas)">
          <textarea
            className="input"
            rows={2}
            value={subjects}
            onChange={(e) => setSubjects(e.target.value)}
          />
        </Field>
        <FormError error={action.error} />
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={action.loading}>
            <Check size={16} />
            Save programme
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function Classes() {
  const { data, refresh } = useApp(),
    [edit, setEdit] = useState<SchoolClass | null>(null),
    [add, setAdd] = useState(false),
    [attendance, setAttendance] = useState<SchoolClass | null>(null),
    [requestPage, setRequestPage] = useState(1),
    [requestPageSize, setRequestPageSize] = useState(10);
  const refreshRequests = useFormAction();
  const classRequests = data.students
    .filter(
      (student) =>
        ["Submitted", "Approved"].includes(
          student.portalRegistrationStatus || "",
        ) && isClassOnlyProgramme({ id: student.programme }),
    )
    .sort((a, b) =>
      (b.portalRegisteredAt || "").localeCompare(a.portalRegisteredAt || ""),
    );
  const maxRequestPage = Math.max(
      1,
      Math.ceil(classRequests.length / requestPageSize),
    ),
    safeRequestPage = Math.min(requestPage, maxRequestPage),
    visibleClassRequests = classRequests.slice(
      (safeRequestPage - 1) * requestPageSize,
      safeRequestPage * requestPageSize,
    );
  return (
    <>
      <PageHeader
        eyebrow="CLASSES"
        title="Room to learn. Space to grow."
        description="Organize classes by programme, schedule multiple lessons per day, enrol students, and track attendance."
      >
        {data.permissions.includes("classes") && (
          <Button onClick={() => setAdd(true)}>
            <Plus size={17} />
            Create class
          </Button>
        )}
      </PageHeader>
      <div className="stats-grid three">
        <Stat
          label="Active classes"
          value={data.classes.filter((c) => c.status === "Active").length}
          icon={BookOpen}
          foot="Learning in progress"
          detail="across your academy"
        />
        <Stat
          label="Students attending"
          value={data.students.filter((s) => s.attending).length}
          icon={Users}
          color="green"
          foot="Class participation enabled"
          detail="separate from registration"
        />
        <Stat
          label="Available places"
          value={data.classes.reduce(
            (s, c) => s + c.capacity - c.studentIds.length,
            0,
          )}
          icon={GraduationCap}
          color="purple"
          foot="Room for new students"
          detail="across all classes"
        />
      </div>
      <section className="card">
        <SectionHeader
          title="Student portal class registrations"
          description="Vacation and remedial subject submissions are listed here separately from class assignments."
          action={
            <Button
              variant="secondary"
              loading={refreshRequests.loading}
              onClick={() => void refreshRequests.run(refresh)}
              type="button"
            >
              <RefreshCw size={15} />
              Refresh
            </Button>
          }
        />
        <FormError error={refreshRequests.error} />
        {classRequests.length ? (
          <>
            <div className="table-wrap">
              <table className="directory-table">
                <thead>
                  <tr>
                    <th>STUDENT</th>
                    <th>PROGRAMME</th>
                    <th>SELECTED SUBJECTS</th>
                    <th>PORTAL STATUS</th>
                    <th>SUBMITTED</th>
                    <th>CLASS ASSIGNMENT</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleClassRequests.map((student) => {
                    const assignedClasses = data.classes.filter((item) =>
                      item.studentIds.includes(student.id),
                    );
                    return (
                      <tr key={student.id}>
                        <td>
                          <strong>{fullName(student)}</strong>
                          <small className="td-secondary">
                            {student.indexNumber || student.id}
                          </small>
                        </td>
                        <td>
                          {data.programmes.find(
                            (programme) => programme.id === student.programme,
                          )?.name || student.programme}
                        </td>
                        <td>{student.subjects.join(", ")}</td>
                        <td>
                          <Badge
                            kind={
                              student.portalRegistrationStatus === "Approved"
                                ? "green"
                                : "amber"
                            }
                          >
                            {student.portalRegistrationStatus}
                          </Badge>
                        </td>
                        <td>
                          {student.portalRegisteredAt
                            ? niceDate(student.portalRegisteredAt)
                            : "—"}
                        </td>
                        <td>
                          <Badge
                            kind={assignedClasses.length ? "green" : "amber"}
                          >
                            {assignedClasses.length
                              ? assignedClasses
                                  .map((item) => item.name)
                                  .join(", ")
                              : "Needs class assignment"}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="table-footer">
              <span>
                Showing {(safeRequestPage - 1) * requestPageSize + 1}–
                {Math.min(
                  safeRequestPage * requestPageSize,
                  classRequests.length,
                )}{" "}
                of {classRequests.length} registrations
              </span>
              <div className="pagination">
                <Select
                  aria-label="Class registrations per page"
                  value={requestPageSize}
                  onChange={(e) => {
                    setRequestPageSize(Number(e.target.value));
                    setRequestPage(1);
                  }}
                >
                  {[10, 20, 50].map((size) => (
                    <option key={size} value={size}>
                      {size} rows
                    </option>
                  ))}
                </Select>
                <Button
                  variant="secondary"
                  disabled={safeRequestPage === 1}
                  onClick={() => setRequestPage(safeRequestPage - 1)}
                >
                  <ArrowLeft size={14} />
                  Previous
                </Button>
                <span>
                  {safeRequestPage} / {maxRequestPage}
                </span>
                <Button
                  variant="secondary"
                  disabled={safeRequestPage === maxRequestPage}
                  onClick={() => setRequestPage(safeRequestPage + 1)}
                >
                  Next
                  <ArrowRight size={14} />
                </Button>
              </div>
            </div>
          </>
        ) : (
          <Empty
            title="No class registrations submitted"
            description="Student portal submissions for Vacation Classes and remedial programmes will appear here."
          />
        )}
      </section>
      <div className="classes-grid">
        {data.classes.map((c) => (
          <section className="card class-card" key={c.id}>
            <div className="class-card-header">
              <span className={`programme-large-icon ${c.color}`}>
                <BookOpen size={25} />
              </span>
              <Badge>{c.status}</Badge>
            </div>
            <h2>{c.name}</h2>
            <div className="class-programme">
              <span
                className={`programme-tag ${
                  data.programmes.find(
                    (programme) => programme.id === c.programmeId,
                  )?.color || "blue"
                }`}
              >
                {data.programmes.find(
                  (programme) => programme.id === c.programmeId,
                )?.name || "All programmes"}
              </span>
            </div>
            <p>{c.subject}</p>
            <div className="class-info">
              <span>
                <UserRoundCog size={16} />
                {c.teacher}
              </span>
              {c.weeklySchedule?.length ? (
                c.weeklySchedule.map((entry, index) => (
                  <span
                    key={`${entry.day}-${entry.subject}-${entry.time}-${index}`}
                  >
                    <Clock3 size={16} />
                    {[entry.day, entry.subject, entry.time, entry.teacher]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                ))
              ) : (
                <span>
                  <Clock3 size={16} />
                  {c.schedule || "Schedule to be confirmed"}
                </span>
              )}
              <span>
                <CalendarDays size={16} />
                {niceDate(c.startDate)}
                {c.endDate && " – " + niceDate(c.endDate)}
              </span>
            </div>
            <div className="class-capacity">
              <span>Class enrolment</span>
              <strong>
                {
                  c.studentIds.filter(
                    (id) => data.students.find((s) => s.id === id)?.attending,
                  ).length
                }{" "}
                / {c.capacity}
              </strong>
            </div>
            <div className="progress-track">
              <span
                style={{
                  width:
                    Math.min(100, (c.studentIds.length / c.capacity) * 100) +
                    "%",
                }}
              />
            </div>
            <div className="class-avatars">
              {c.studentIds.slice(0, 5).map((id) => (
                <Avatar
                  key={id}
                  name={fullName(data.students.find((s) => s.id === id)!)}
                  size="small"
                />
              ))}
              {c.studentIds.length > 5 && (
                <span>+{c.studentIds.length - 5}</span>
              )}
            </div>
            {data.permissions.includes("classes") && (
              <div className="class-actions">
                <Button variant="secondary" onClick={() => setEdit(c)}>
                  <Edit3 size={15} />
                  Manage class
                </Button>
                <Button variant="ghost" onClick={() => setAttendance(c)}>
                  Attendance
                  <ArrowRight size={15} />
                </Button>
              </div>
            )}
          </section>
        ))}
      </div>
      {!data.classes.length && (
        <section className="card">
          <Empty
            title="Make room for learning"
            description="Create your first class and enrol students."
          />
        </section>
      )}
      {(edit || add) && (
        <ClassForm
          schoolClass={edit || undefined}
          onClose={() => {
            setEdit(null);
            setAdd(false);
          }}
        />
      )}
      {attendance && (
        <Attendance
          schoolClass={attendance}
          onClose={() => setAttendance(null)}
        />
      )}
    </>
  );
}
function ClassForm({
  schoolClass,
  onClose,
}: {
  schoolClass?: SchoolClass;
  onClose: () => void;
}) {
  const { data, refresh, notify } = useApp(),
    [f, setF] = useState<ClassFormState>(
      schoolClass
        ? {
            ...schoolClass,
            name: schoolClass.name || "",
            programmeId: schoolClass.programmeId || "",
            capacity: Math.max(
              schoolClass.capacity || 0,
              data.students.length,
              1,
            ),
            weeklySchedule: schoolClass.weeklySchedule?.length
              ? schoolClass.weeklySchedule.map((entry) => ({
                  ...entry,
                  rowId: crypto.randomUUID(),
                  teacher: entry.teacher || "",
                }))
              : [newClassScheduleEntry()],
          }
        : {
            id: "",
            name: "",
            programmeId: "",
            subject: "",
            teacher: "",
            schedule: "",
            weeklySchedule: [newClassScheduleEntry()],
            capacity: Math.max(data.students.length, 1),
            color: "blue",
            studentIds: [] as string[],
            status: "Upcoming",
            startDate: today(),
            endDate: "",
            attendance: {},
          },
    ),
    action = useFormAction();
  const update = (k: string, v: unknown) => setF((f) => ({ ...f, [k]: v }));
  const updateProgramme = (programmeId: string) => {
    const eligibleStudentIds = new Set(
      data.students
        .filter(
          (student) =>
            student.attending &&
            (!programmeId || student.programme === programmeId),
        )
        .map((student) => student.id),
    );
    setF((current) => ({
      ...current,
      programmeId,
      studentIds: current.studentIds.filter((id) => eligibleStudentIds.has(id)),
    }));
  };
  const addScheduleEntry = () =>
    setF((current) => ({
      ...current,
      weeklySchedule: [
        ...current.weeklySchedule,
        newClassScheduleEntry(
          current.weeklySchedule[current.weeklySchedule.length - 1]?.day,
        ),
      ],
    }));
  const updateSchedule = (
    rowId: string,
    field: "day" | "subject" | "time" | "teacher",
    value: string,
  ) =>
    setF((current) => ({
      ...current,
      weeklySchedule: current.weeklySchedule.map((entry) =>
        entry.rowId === rowId ? { ...entry, [field]: value } : entry,
      ),
    }));
  const saveClass = () => {
    const weeklySchedule = f.weeklySchedule
      .map((entry) => ({
        day: entry.day,
        subject: entry.subject.trim(),
        time: entry.time.trim(),
        teacher: entry.teacher.trim(),
      }))
      .filter((entry) => entry.subject || entry.time || entry.teacher);
    const legacySchedule = Boolean(
      schoolClass && !schoolClass.weeklySchedule?.length,
    );
    if (!weeklySchedule.length && !legacySchedule)
      throw new Error("Add at least one entry to the weekly timetable.");
    if (
      weeklySchedule.some(
        (entry) => !entry.subject || !entry.time || !entry.teacher,
      )
    )
      throw new Error(
        "Enter a subject, time, and teacher for each scheduled day.",
      );
    const subjects = [...new Set(weeklySchedule.map((entry) => entry.subject))]
      .filter(Boolean)
      .join(", ");
    const teachers = [...new Set(weeklySchedule.map((entry) => entry.teacher))]
      .filter(Boolean)
      .join(", ");
    const schedule = weeklySchedule
      .map((entry) =>
        [entry.day, entry.subject, entry.time, entry.teacher]
          .filter(Boolean)
          .join(" · "),
      )
      .join(" | ");
    return {
      ...f,
      name:
        f.name.trim() || subjects || schoolClass?.name || "Weekly timetable",
      subject: subjects || schoolClass?.subject || "",
      teacher: teachers || schoolClass?.teacher || "",
      schedule: schedule || schoolClass?.schedule || "",
      weeklySchedule,
    };
  };
  const attendingStudents = data.students.filter(
      (student) =>
        student.attending &&
        (!f.programmeId || student.programme === f.programmeId),
    ),
    attendingIds = attendingStudents.map((student) => student.id),
    allAttendingSelected =
      attendingIds.length > 0 &&
      attendingIds.every((studentId) => f.studentIds.includes(studentId));
  return (
    <Modal
      title={schoolClass ? "Manage class" : "Create a class"}
      subtitle="Choose a programme, build the timetable, and enrol its students."
      onClose={onClose}
      wide
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            await api(
              "/classes" + (schoolClass ? "/" + schoolClass.id : ""),
              saveClass(),
              schoolClass ? "PATCH" : "POST",
            );
            await refresh();
            notify("Class saved.");
            onClose();
          });
        }}
      >
        <div className="form-grid class-scope-fields">
          <Field label="Programme / intake">
            <Select
              aria-label="Class programme"
              value={f.programmeId || ""}
              onChange={(e) => updateProgramme(e.target.value)}
            >
              <option value="">All programmes</option>
              {data.programmes.map((programme) => (
                <option key={programme.id} value={programme.id}>
                  {programme.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Class or group name">
            <Input
              aria-label="Class or group name"
              value={f.name}
              onChange={(e) => update("name", e.target.value)}
              placeholder="e.g. WASSCE Morning Group"
            />
          </Field>
        </div>
        <p className="small-copy class-programme-help">
          Only attending students in the selected programme can be assigned.
          Changing the programme keeps only matching student assignments.
        </p>
        <div className="class-schedule-toolbar">
          <div>
            <h4 className="form-subheading">Weekly timetable</h4>
            <p className="small-copy">
              Add as many lessons as needed, including multiple lessons on the
              same day.
            </p>
          </div>
          <Button type="button" variant="secondary" onClick={addScheduleEntry}>
            <Plus size={15} />
            Add lesson
          </Button>
        </div>
        <div className="table-wrap class-schedule-table-wrap">
          <table className="directory-table class-schedule-table">
            <thead>
              <tr>
                <th>DAY</th>
                <th>SUBJECT</th>
                <th>TIME</th>
                <th>TEACHER</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {f.weeklySchedule.map((entry, index) => (
                <tr key={entry.rowId}>
                  <td>
                    <Select
                      aria-label={`Lesson ${index + 1} day`}
                      value={entry.day}
                      onChange={(e) =>
                        updateSchedule(entry.rowId, "day", e.target.value)
                      }
                    >
                      {classWeekDays.map((day) => (
                        <option key={day} value={day}>
                          {day}
                        </option>
                      ))}
                    </Select>
                  </td>
                  <td>
                    <Input
                      aria-label={`Lesson ${index + 1} subject`}
                      required={Boolean(
                        entry.subject || entry.time || entry.teacher,
                      )}
                      value={entry.subject}
                      onChange={(e) =>
                        updateSchedule(entry.rowId, "subject", e.target.value)
                      }
                      placeholder="e.g. Mathematics"
                    />
                  </td>
                  <td>
                    <Input
                      aria-label={`Lesson ${index + 1} time`}
                      required={Boolean(
                        entry.subject || entry.time || entry.teacher,
                      )}
                      value={entry.time}
                      onChange={(e) =>
                        updateSchedule(entry.rowId, "time", e.target.value)
                      }
                      placeholder="e.g. 8:00 AM – 10:00 AM"
                    />
                  </td>
                  <td>
                    <Input
                      aria-label={`Lesson ${index + 1} teacher`}
                      required={Boolean(
                        entry.subject || entry.time || entry.teacher,
                      )}
                      value={entry.teacher}
                      onChange={(e) =>
                        updateSchedule(entry.rowId, "teacher", e.target.value)
                      }
                      placeholder="Teacher name"
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="class-schedule-remove"
                      aria-label={`Remove lesson ${index + 1} on ${entry.day}`}
                      disabled={f.weeklySchedule.length <= 1}
                      onClick={() =>
                        setF((current) => ({
                          ...current,
                          weeklySchedule: current.weeklySchedule.filter(
                            (item) => item.rowId !== entry.rowId,
                          ),
                        }))
                      }
                    >
                      <X size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h4 className="form-subheading">
          Enrol students{" "}
          <span className="muted">
            ({f.studentIds.length}/{f.capacity})
          </span>
        </h4>
        <p className="small-copy">
          Only attending students from this class programme appear. Select all
          at once; capacity will increase if needed.
        </p>
        <div className="enrolment-options">
          <CheckOption
            checked={allAttendingSelected}
            onChange={(selected) => {
              const nextIds = selected
                ? [...new Set([...f.studentIds, ...attendingIds])]
                : f.studentIds.filter(
                    (studentId) => !attendingIds.includes(studentId),
                  );
              update("studentIds", nextIds);
              if (selected && nextIds.length > f.capacity)
                update("capacity", nextIds.length);
            }}
          >
            Select all eligible students ({attendingStudents.length})
          </CheckOption>
          {attendingStudents.map((s) => (
            <CheckOption
              key={s.id}
              checked={f.studentIds.includes(s.id)}
              onChange={(v) =>
                update(
                  "studentIds",
                  v
                    ? [...f.studentIds, s.id]
                    : f.studentIds.filter((x) => x !== s.id),
                )
              }
            >
              <Avatar name={fullName(s)} size="small" />
              <span>
                {fullName(s)}
                <small>{s.indexNumber || s.id}</small>
              </span>
            </CheckOption>
          ))}
        </div>
        <FormError error={action.error} />
        <div className="modal-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={action.loading}>
            Save class
          </Button>
        </div>
      </form>
    </Modal>
  );
}
function Attendance({
  schoolClass,
  onClose,
}: {
  schoolClass: SchoolClass;
  onClose: () => void;
}) {
  const { data, refresh, notify } = useApp(),
    [date, setDate] = useState(today()),
    [entries, setEntries] = useState<Record<string, string>>(
      schoolClass.attendance[today()] || {},
    ),
    action = useFormAction();
  const students = data.students.filter(
    (s) => s.attending && schoolClass.studentIds.includes(s.id),
  );
  return (
    <Modal
      title="Class attendance"
      subtitle={schoolClass.name}
      onClose={onClose}
    >
      <Field label="Attendance date">
        <Input
          type="date"
          max={today()}
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setEntries(schoolClass.attendance[e.target.value] || {});
          }}
        />
      </Field>
      <div className="attendance-list">
        {students.map((s) => (
          <div key={s.id}>
            <div className="student-cell">
              <Avatar name={fullName(s)} size="small" />
              <strong>{fullName(s)}</strong>
            </div>
            <Select
              aria-label={`Attendance for ${fullName(s)}`}
              value={entries[s.id] || ""}
              onChange={(e) =>
                setEntries((v) => ({ ...v, [s.id]: e.target.value }))
              }
            >
              <option value="">Not recorded</option>
              <option>Present</option>
              <option>Absent</option>
              <option>Excused</option>
            </Select>
          </div>
        ))}
      </div>
      <FormError error={action.error} />
      <div className="modal-actions">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          loading={action.loading}
          onClick={() =>
            action.run(async () => {
              await api("/classes/" + schoolClass.id + "/attendance", {
                date,
                entries: Object.fromEntries(
                  Object.entries(entries).filter(([, v]) => v),
                ),
              });
              await refresh();
              notify("Attendance saved.");
              onClose();
            })
          }
        >
          Save attendance
        </Button>
      </div>
    </Modal>
  );
}
export function Enquiries() {
  const { data, refresh, notify } = useApp(),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("all"),
    [programme, setProgramme] = useState("all"),
    [selected, setSelected] = useState<Enquiry | null>(null),
    [closingId, setClosingId] = useState("");
  const action = useFormAction();
  const setEnquiryClosed = (enquiry: Enquiry) => {
    setClosingId(enquiry.id);
    action.run(async () => {
      try {
        await api("/enquiries/" + enquiry.id, { status: "Closed" }, "PATCH");
        await refresh();
        notify("Enquiry closed.");
      } finally {
        setClosingId("");
      }
    });
  };
  const enquiries = data.enquiries
    .filter(
      (e) =>
        `${e.name} ${e.phone} ${e.id}`
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (status === "all" || e.status === status) &&
        (programme === "all" || e.programme === programme),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="enquiries-page">
      <PageHeader
        eyebrow="ADMISSIONS · ENQUIRIES"
        title="Every enquiry starts a new opportunity."
        description="Help prospective students take the next step, from first question to enrolment."
      >
        <Button variant="secondary" onClick={() => navigate("/enquire")}>
          <ExternalLink size={16} />
          Open enquiry form
        </Button>
      </PageHeader>
      <div className="stats-grid three enquiries-stats">
        <Stat
          label="New enquiries"
          value={data.enquiries.filter((e) => e.status === "New").length}
          icon={Mail}
          foot="Waiting for a first hello"
          detail="start a conversation"
        />
        <Stat
          label="Follow-ups required"
          value={
            data.enquiries.filter((e) => e.status === "Follow-up required")
              .length
          }
          icon={Clock3}
          color="amber"
          foot="Keep the conversation going"
          detail="support their next step"
        />
        <Stat
          label="Conversion rate"
          value={`${data.enquiries.length ? Math.round((data.enquiries.filter((e) => e.studentId).length / data.enquiries.length) * 100) : 0}%`}
          icon={ChartNoAxesCombined}
          color="green"
          foot={`${data.enquiries.filter((e) => e.studentId).length} new students`}
          detail="from your enquiries"
        />
      </div>
      <section className="card enquiries-inbox">
        <SectionHeader
          title="Prospective student inbox"
          description="Review new enquiries, follow up, and guide each student toward enrolment."
        />
        <div className="table-toolbar">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search name, phone or enquiry reference…"
          />
          <div className="filters">
            <Select
              value={programme}
              onChange={(e) => setProgramme(e.target.value)}
              aria-label="Enquiry programme"
            >
              <option value="all">All programmes</option>
              {data.programmes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label="Enquiry status"
            >
              <option value="all">All statuses</option>
              {enquiryStatuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </div>
        </div>
        <FormError error={action.error} />
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>PROSPECTIVE STUDENT</th>
                <th>PROGRAMME</th>
                <th>RECEIVED</th>
                <th>STATUS</th>
                <th>FOLLOW-UP</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {enquiries.map((e) => (
                <tr key={e.id}>
                  <td>
                    <div className="student-cell">
                      <Avatar name={e.name} />
                      <button
                        className="cell-link"
                        onClick={() => setSelected(e)}
                      >
                        <strong>{e.name}</strong>
                        <small>{e.phone}</small>
                        <small>{e.id}</small>
                      </button>
                    </div>
                  </td>
                  <td>
                    <span className="programme-tag blue">
                      {data.programmes.find((p) => p.id === e.programme)?.name}
                    </span>
                  </td>
                  <td>{niceDate(e.createdAt)}</td>
                  <td>
                    <Badge kind={e.status === "Closed" ? "green" : undefined}>
                      {e.status}
                    </Badge>
                  </td>
                  <td>{e.followUpDate ? niceDate(e.followUpDate) : "—"}</td>
                  <td>
                    <div className="enquiry-row-actions">
                      <Button variant="ghost" onClick={() => setSelected(e)}>
                        View enquiry
                        <ArrowUpRight size={14} />
                      </Button>
                      {!e.studentId && e.status !== "Closed" && (
                        <Button
                          variant="secondary"
                          aria-label={`Close enquiry for ${e.name}`}
                          title="Mark as closed"
                          loading={action.loading && closingId === e.id}
                          disabled={action.loading}
                          onClick={() => setEnquiryClosed(e)}
                        >
                          <CheckCircle2 size={14} />
                          Close
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!enquiries.length && (
            <Empty
              title="No enquiries found"
              description="New website enquiries will appear here."
            />
          )}
        </div>
        <div className="table-footer">{enquiries.length} enquiries</div>
      </section>
      {selected && (
        <EnquiryDetail
          enquiry={data.enquiries.find((e) => e.id === selected.id) || selected}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}
function EnquiryDetail({
  enquiry: e,
  onClose,
}: {
  enquiry: Enquiry;
  onClose: () => void;
}) {
  const { data, refresh, notify } = useApp(),
    [status, setStatus] = useState(e.status),
    [notes, setNotes] = useState(e.notes),
    [date, setDate] = useState(e.followUpDate),
    [confirm, setConfirm] = useState(false),
    action = useFormAction();
  return (
    <Modal title="Student enquiry" subtitle={e.id} onClose={onClose}>
      <div className="enquiry-person">
        <Avatar name={e.name} size="large" />
        <div>
          <h2>{e.name}</h2>
          <p>
            {data.programmes.find((p) => p.id === e.programme)?.name} · {e.year}
          </p>
          <Badge>{e.status}</Badge>
        </div>
      </div>
      <div className="enquiry-contact">
        <a href={"tel:" + e.phone}>
          <Phone size={16} />
          {e.phone}
        </a>
        {e.email && (
          <a href={"mailto:" + e.email}>
            <Mail size={16} />
            {e.email}
          </a>
        )}
        <span>
          <GraduationCap size={16} />
          {e.attending ? "Interested in classes" : "Registration only"}
        </span>
      </div>
      <div className="enquiry-message">
        <small>THEIR MESSAGE</small>
        <p>{e.message || "No additional message."}</p>
        <small>
          Via {e.source} · {niceDate(e.createdAt)}
        </small>
      </div>
      <div className="form-grid">
        <Field label="Enquiry status">
          <Select value={status} onChange={(x) => setStatus(x.target.value)}>
            {enquiryStatuses
              .filter((s) => s !== "Converted to student" || e.studentId)
              .map((s) => (
                <option key={s}>{s}</option>
              ))}
          </Select>
        </Field>
        <Field label="Follow-up date">
          <Input
            type="date"
            value={date}
            onChange={(x) => setDate(x.target.value)}
          />
        </Field>
      </div>
      <Field label="Staff notes">
        <textarea
          className="input"
          rows={3}
          value={notes}
          onChange={(x) => setNotes(x.target.value)}
          placeholder="Record the conversation or next steps…"
        />
      </Field>
      <div className="enquiry-contact-actions">
        <a className="btn btn-secondary" href={"tel:" + e.phone}>
          <Phone size={15} />
          Call student
        </a>
        <a
          className="btn btn-secondary"
          target="_blank"
          rel="noreferrer"
          href={whatsappUrl(
            e.whatsapp || e.phone,
            `Hello ${e.name}, thank you for your enquiry to ${data.settings.name}. How can we help you with ${data.programmes.find((p) => p.id === e.programme)?.name}?`,
          )}
        >
          <MessageCircle size={15} />
          WhatsApp
        </a>
      </div>
      {confirm && (
        <div className="info-note">
          Create a pending student record using these contact and programme
          details? You can review the student’s fees and subjects after
          conversion.
        </div>
      )}
      <FormError error={action.error} />
      <div className="modal-actions">
        {e.studentId ? (
          <Button
            variant="secondary"
            onClick={() => {
              onClose();
              navigate("/admin/students/" + e.studentId);
            }}
          >
            View student
            <ArrowUpRight size={15} />
          </Button>
        ) : (
          data.permissions.includes("students") && (
            <Button
              variant="secondary"
              loading={action.loading}
              onClick={() => {
                if (!confirm) {
                  setConfirm(true);
                  return;
                }
                action.run(async () => {
                  const student = await api(
                    "/enquiries/" + e.id + "/convert",
                    {},
                  );
                  await refresh();
                  notify("Enquiry converted. Review the new student profile.");
                  onClose();
                  navigate("/admin/students/" + student.id);
                });
              }}
            >
              {confirm ? "Confirm conversion" : "Convert to student"}
            </Button>
          )
        )}
        <Button
          loading={action.loading}
          onClick={() =>
            action.run(async () => {
              await api(
                "/enquiries/" + e.id,
                { status, notes, followUpDate: date },
                "PATCH",
              );
              await refresh();
              notify("Enquiry updated.");
              onClose();
            })
          }
        >
          Save changes
        </Button>
      </div>
    </Modal>
  );
}
export function Reports() {
  const { data, notify } = useApp(),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [programmeFilter, setProgrammeFilter] = useState(""),
    [report, setReport] = useState("Outstanding balances");
  const students = data.students.filter(
      (s) =>
        (!programmeFilter || s.programme === programmeFilter) &&
        (!start || s.createdAt.slice(0, 10) >= start) &&
        (!end || s.createdAt.slice(0, 10) <= end),
    ),
    payments = data.payments.filter(
      (p) =>
        !p.voided &&
        (!programmeFilter || p.studentSnapshot.programme === programmeFilter) &&
        (!start || p.date >= start) &&
        (!end || p.date <= end),
    ),
    collected = payments.reduce((s, p) => s + p.amount, 0),
    balance = students.reduce((s, p) => s + p.balance, 0);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setMonth(d.getMonth() - (5 - i), 1);
    const key = d.toISOString().slice(0, 7);
    return {
      month: d.toLocaleDateString("en-GH", { month: "short" }),
      Revenue: payments
        .filter((p) => p.date.startsWith(key))
        .reduce((s, p) => s + p.amount, 0),
    };
  });
  const reportNames = [
    "Outstanding balances",
    "Student registrations",
    "Payments received",
    "Receipt delivery",
    "Enquiry conversion",
  ];
  let headers: string[], rows: (string | number)[][];
  if (report === "Payments received") {
    headers = ["Payment", "Student", "Date", "Method", "Amount GHS"];
    rows = payments.map((p) => [
      p.id,
      p.studentSnapshot.name,
      p.date,
      p.method,
      p.amount,
    ]);
  } else if (report === "Receipt delivery") {
    headers = ["Receipt", "Student", "Date", "Amount GHS", "Delivery"];
    rows = data.payments
      .filter(
        (p) =>
          (!programmeFilter ||
            p.studentSnapshot.programme === programmeFilter) &&
          (!start || p.date >= start) &&
          (!end || p.date <= end),
      )
      .map((p) => [
        p.receiptNumber,
        p.studentSnapshot.name,
        p.date,
        p.amount,
        p.voided ? "Reversed" : p.receiptStatus,
      ]);
  } else if (report === "Enquiry conversion") {
    headers = ["Enquiry", "Name", "Programme", "Status", "Received"];
    rows = data.enquiries
      .filter(
        (e) =>
          (!programmeFilter || e.programme === programmeFilter) &&
          (!start || e.createdAt.slice(0, 10) >= start) &&
          (!end || e.createdAt.slice(0, 10) <= end),
      )
      .map((e) => [
        e.id,
        e.name,
        data.programmes.find((p) => p.id === e.programme)?.name || e.programme,
        e.status,
        niceDate(e.createdAt),
      ]);
  } else {
    headers = [
      "Index number",
      "Name",
      "Programme",
      "Registration",
      "Balance GHS",
    ];
    rows = students
      .filter((s) => report !== "Outstanding balances" || s.balance > 0)
      .map((s) => [
        s.indexNumber || s.id,
        fullName(s),
        data.programmes.find((p) => p.id === s.programme)?.name || "",
        s.registrationStatus,
        s.balance,
      ]);
  }
  return (
    <>
      <PageHeader
        eyebrow="REPORTS & ANALYTICS"
        title="Turn information into insight."
        description="Understand your academy’s progress and make confident decisions."
      >
        <div className="filters">
          <Select
            value={programmeFilter}
            onChange={(e) => setProgrammeFilter(e.target.value)}
            aria-label="Reports programme filter"
          >
            <option value="">All programmes</option>
            {data.programmes.map((programme) => (
              <option key={programme.id} value={programme.id}>
                {programme.name}
              </option>
            ))}
          </Select>
          <Input
            type="date"
            value={start}
            max={end || undefined}
            onChange={(e) => setStart(e.target.value)}
            aria-label="Reports start date"
          />
          <span>–</span>
          <Input
            type="date"
            value={end}
            min={start}
            onChange={(e) => setEnd(e.target.value)}
            aria-label="Reports end date"
          />
        </div>
      </PageHeader>
      <div className="stats-grid">
        <Stat
          label="Registered students"
          value={
            students.filter((s) => s.registrationStatus === "Registered").length
          }
          icon={Users}
          foot={`${students.length} student records`}
          detail="in selected period"
        />
        <Stat
          label="Revenue collected"
          value={ghs(collected)}
          icon={Wallet}
          color="green"
          foot={`${payments.length} payments`}
          detail="in selected period"
        />
        <Stat
          label="Outstanding balances"
          value={ghs(balance)}
          icon={Wallet}
          color="amber"
          foot={`${students.filter((s) => s.balance > 0).length} students`}
          detail="with a balance"
        />
        <Stat
          label="Class participation"
          value={`${students.length ? Math.round((students.filter((s) => s.attending).length / students.length) * 100) : 0}%`}
          icon={GraduationCap}
          color="purple"
          foot={`${students.filter((s) => s.attending).length} attending`}
          detail="classes enabled"
        />
      </div>
      <div className="reports-chart-grid">
        <section className="card">
          <SectionHeader
            title="Revenue collection"
            description="Payment totals across the last six months."
          />
          <div className="reports-chart">
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={months} margin={{ left: 12, right: 20 }}>
                <defs>
                  <linearGradient id="revenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38a889" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#38a889" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#edf1f5" />
                <XAxis
                  dataKey="month"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip formatter={(v) => ghs(Number(v))} />
                <Area
                  dataKey="Revenue"
                  type="monotone"
                  stroke="#35a589"
                  strokeWidth={3}
                  fill="url(#revenue)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card">
          <SectionHeader
            title="Payment status"
            description="A snapshot of student accounts."
          />
          <div className="payment-distribution">
            {["Fully paid", "Partially paid", "Unpaid"].map((status, i) => {
              const n = students.filter(
                (s) => s.paymentStatus === status,
              ).length;
              return (
                <div key={status}>
                  <div>
                    <Badge>{status}</Badge>
                    <strong>{n} students</strong>
                  </div>
                  <div className="progress-track">
                    <span
                      style={{
                        width:
                          (students.length ? (n / students.length) * 100 : 0) +
                          "%",
                        background: ["#38a889", "#f0b547", "#e4777c"][i],
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      <section className="card">
        <SectionHeader
          title="Exportable reports"
          description="Programme and date filters apply to the report totals, charts and records."
          action={
            <div className="row-actions">
              <Button
                variant="secondary"
                onClick={() =>
                  exportCsv(
                    "enc-" + report.toLowerCase().replaceAll(" ", "-"),
                    headers,
                    rows,
                  )
                }
              >
                <Download size={15} />
                Excel CSV
              </Button>
              <Button
                variant="secondary"
                onClick={() =>
                  reportPdf(report, headers, rows, data.settings).catch((e) =>
                    notify(e.message, true),
                  )
                }
              >
                <Download size={15} />
                PDF
              </Button>
            </div>
          }
        />
        <div className="tabs">
          {reportNames.map((r) => (
            <button
              key={r}
              className={report === r ? "active" : ""}
              onClick={() => setReport(r)}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {headers.map((h) => (
                  <th key={h}>{h.toUpperCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <Empty title="No records in this date range" />}
        </div>
        <div className="table-footer">
          {rows.length} records in {report.toLowerCase()}
        </div>
      </section>
    </>
  );
}
export function Staff() {
  const { data, demo } = useApp(),
    [invite, setInvite] = useState(false),
    [auditPage, setAuditPage] = useState(1),
    academyStaff = data.users.filter(
      (member) => !isSystemAdministrator(member),
    );
  const auditActivities = [...data.activities].sort((a, b) =>
      b.at.localeCompare(a.at),
    ),
    auditPageSize = 10,
    auditMaxPage = Math.max(
      1,
      Math.ceil(auditActivities.length / auditPageSize),
    ),
    safeAuditPage = Math.min(auditPage, auditMaxPage),
    visibleAuditActivities = auditActivities.slice(
      (safeAuditPage - 1) * auditPageSize,
      safeAuditPage * auditPageSize,
    );
  return (
    <>
      <PageHeader
        eyebrow="STAFF & ACCESS"
        title="A great team, working together."
        description="Give your staff the access they need to support your academy."
      >
        <Button onClick={() => setInvite(true)}>
          <Plus size={17} />
          Add staff member
        </Button>
      </PageHeader>
      <div className="staff-role-grid">
        {[
          ["Super Admin", "Complete access and staff management"],
          ["Administrator", "Students, programmes, finance and settings"],
          ["Accountant", "Payments, receipts and financial reports"],
          [
            "Registration Officer",
            "Student registration and enquiry follow-ups",
          ],
          ["Class Coordinator", "Class enrolment and attendance"],
        ].map(([role, description]) => (
          <div className="card role-card" key={role}>
            <ShieldCheck size={20} />
            <h3>{role}</h3>
            <p>{description}</p>
          </div>
        ))}
      </div>
      <section className="card">
        <SectionHeader title="Your academy team" />
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>STAFF MEMBER</th>
                <th>STAFF ID</th>
                <th>ROLE</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {academyStaff.map((u) => (
                <tr key={u.id}>
                  <td>
                    <div className="student-cell">
                      <Avatar name={u.name} />
                      <div>
                        <strong>{u.name}</strong>
                        <small>{u.email}</small>
                      </div>
                    </div>
                  </td>
                  <td>{u.staffId || "Demo staff"}</td>
                  <td>
                    <span className="programme-tag blue">{u.role}</span>
                  </td>
                  <td>
                    <Badge>{u.active ? "Active" : "Inactive"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!academyStaff.length && (
            <Empty
              title="No academy staff yet"
              description="Add staff members to give your team access."
            />
          )}
        </div>
      </section>
      <section className="card audit-card">
        <SectionHeader
          title="Audit history"
          description="Who did what, and when."
        />
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>DATE</th>
                <th>ACTION</th>
                <th>DETAILS</th>
                <th>STAFF MEMBER</th>
              </tr>
            </thead>
            <tbody>
              {visibleAuditActivities.map((a) => (
                <tr key={a.id}>
                  <td>{niceDate(a.at)}</td>
                  <td>{a.action}</td>
                  <td>{a.detail}</td>
                  <td>{displayStaffName(a.by)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!auditActivities.length && (
            <Empty
              title="No audit activity yet"
              description="Staff and academy changes will appear here."
            />
          )}
        </div>
        <div className="table-footer">
          <span>
            Showing{" "}
            {auditActivities.length
              ? (safeAuditPage - 1) * auditPageSize + 1
              : 0}
            –{Math.min(safeAuditPage * auditPageSize, auditActivities.length)}{" "}
            of {auditActivities.length} activities
          </span>
          <div className="pagination">
            <Button
              variant="secondary"
              disabled={safeAuditPage === 1}
              onClick={() => setAuditPage(safeAuditPage - 1)}
            >
              <ArrowLeft size={14} />
              Previous
            </Button>
            <span>
              {safeAuditPage} / {auditMaxPage}
            </span>
            <Button
              variant="secondary"
              disabled={safeAuditPage === auditMaxPage}
              onClick={() => setAuditPage(safeAuditPage + 1)}
            >
              Next
              <ArrowRight size={14} />
            </Button>
          </div>
        </div>
      </section>
      {invite && <StaffForm onClose={() => setInvite(false)} />}
    </>
  );
}
function StaffForm({ onClose }: { onClose: () => void }) {
  const { demo, refresh, notify } = useApp(),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [staffId, setStaffId] = useState(""),
    [credentials, setCredentials] = useState<{
      name: string;
      email: string;
      staffId: string;
      password: string;
    } | null>(null),
    [role, setRole] = useState("Administrator"),
    action = useFormAction();
  return (
    <Modal
      title="Add a staff member"
      subtitle="Secure access starts with a verified staff account."
      onClose={onClose}
    >
      {credentials ? (
        <>
          <div className="success-note">
            Staff account created. Share the initial credentials privately.
          </div>
          <div className="credentials-card">
            <div>
              <span>Staff ID</span>
              <strong>{credentials.staffId}</strong>
            </div>
            <div>
              <span>Staff email</span>
              <strong>{credentials.email}</strong>
            </div>
            <div>
              <span>Temporary password</span>
              <strong className="credential-password">
                {credentials.password}
              </strong>
            </div>
          </div>
          <p className="small-copy">
            The staff member signs in with their staff ID and this password.
          </p>
          <Button onClick={onClose}>Done</Button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            action.run(async () => {
              const result = await api("/users", {
                name,
                email,
                role,
                staffId,
              });
              await refresh();
              notify("Staff member added.");
              if (demo) onClose();
              else setCredentials(result);
            });
          }}
        >
          <Field label="Full name" required>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Contact email" required>
            <Input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label="Role">
            <Select value={role} onChange={(e) => setRole(e.target.value)}>
              {[
                "Super Admin",
                "Administrator",
                "Accountant",
                "Registration Officer",
                "Class Coordinator",
              ].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
          </Field>
          <Field label="Staff ID" required>
            <Input
              required
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
              placeholder="ENC-STAFF-002"
              maxLength={64}
              pattern={"[A-Za-z0-9\\/_\\-]{1,64}"}
              autoCapitalize="characters"
              spellCheck={false}
            />
          </Field>
          <FormError error={action.error} />
          <div className="modal-actions">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={action.loading}>
              Create staff account
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
export function Settings() {
  const { data, refresh, notify, demo } = useApp(),
    [tab, setTab] = useState("Academy details"),
    [f, setF] = useState(structuredClone(data.settings)),
    [currentPassword, setCurrentPassword] = useState(""),
    [newPassword, setNewPassword] = useState(""),
    action = useFormAction();
  const update = (key: string, value: string) =>
    setF((f) => ({ ...f, [key]: value }));
  return (
    <>
      <PageHeader
        eyebrow="SETTINGS"
        title="Make this workspace yours."
        description="Manage academy details, public information and account security."
      />
      <section className="card settings-card">
        <div className="tabs">
          {["Academy details", "Website FAQs", "Account security"].map((t) => (
            <button
              key={t}
              className={tab === t ? "active" : ""}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="settings-content">
          {tab === "Academy details" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                action.run(async () => {
                  await api("/settings", f, "PATCH");
                  await refresh();
                  notify(
                    "Academy details saved. The public website is updated.",
                  );
                });
              }}
            >
              <SectionHeader
                title="Academy information"
                description="These details appear on your public website and payment receipts."
              />
              <div className="form-grid">
                {[
                  ["Academy name", "name", "text"],
                  ["Academic year", "academicYear", "text"],
                  ["Phone number", "phone", "tel"],
                  ["WhatsApp number", "whatsapp", "tel"],
                  ["Email address", "email", "email"],
                  ["Opening hours", "hours", "text"],
                  ["School location / address", "address", "text"],
                  ["Tagline", "tagline", "text"],
                ].map(([label, key, type]) => (
                  <Field label={label} key={key}>
                    <Input
                      type={type}
                      value={String(f[key as keyof typeof f] || "")}
                      placeholder={
                        key === "phone" || key === "whatsapp"
                          ? "+233 24 XXX XXXX"
                          : "Add your academy’s " + label.toLowerCase()
                      }
                      onChange={(e) => update(key, e.target.value)}
                    />
                  </Field>
                ))}
              </div>
              <div className="info-note">
                Contact details stay unpublished until you add them here.
              </div>
              <FormError error={action.error} />
              <div className="modal-actions">
                <Button type="submit" loading={action.loading}>
                  <Check size={16} />
                  Save academy details
                </Button>
              </div>
            </form>
          )}
          {tab === "Website FAQs" && (
            <>
              <SectionHeader
                title="Frequently asked questions"
                description="Help prospective students find clear, useful answers."
              />
              {f.faqs.map((faq, i) => (
                <div className="faq-editor" key={i}>
                  <Field label={`Question ${i + 1}`}>
                    <Input
                      value={faq.question}
                      onChange={(e) =>
                        setF((f) => ({
                          ...f,
                          faqs: f.faqs.map((x, j) =>
                            i === j ? { ...x, question: e.target.value } : x,
                          ),
                        }))
                      }
                    />
                  </Field>
                  <Field label="Answer">
                    <textarea
                      className="input"
                      rows={3}
                      value={faq.answer}
                      onChange={(e) =>
                        setF((f) => ({
                          ...f,
                          faqs: f.faqs.map((x, j) =>
                            i === j ? { ...x, answer: e.target.value } : x,
                          ),
                        }))
                      }
                    />
                  </Field>
                  <button
                    className="text-link red-text"
                    onClick={() =>
                      setF((f) => ({
                        ...f,
                        faqs: f.faqs.filter((_, j) => j !== i),
                      }))
                    }
                  >
                    Remove question
                  </button>
                </div>
              ))}
              <Button
                variant="secondary"
                onClick={() =>
                  setF((f) => ({
                    ...f,
                    faqs: [...f.faqs, { question: "", answer: "" }],
                  }))
                }
              >
                <Plus size={15} />
                Add FAQ
              </Button>
              <FormError error={action.error} />
              <div className="modal-actions">
                <Button
                  loading={action.loading}
                  onClick={() =>
                    action.run(async () => {
                      await api("/settings", f, "PATCH");
                      await refresh();
                      notify("Website FAQs saved.");
                    })
                  }
                >
                  Save FAQs
                </Button>
              </div>
            </>
          )}
          {tab === "Account security" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                action.run(async () => {
                  await api("/password", { currentPassword, newPassword });
                  setCurrentPassword("");
                  setNewPassword("");
                  notify("Your password has been changed.");
                });
              }}
            >
              <SectionHeader
                title="Change your password"
                description="Use a unique password of at least 12 characters."
              />
              {demo && (
                <div className="info-note">
                  Password changes are available for live Firebase accounts.
                </div>
              )}
              <Field label="Current password">
                <Input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </Field>
              <Field label="New password">
                <Input
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </Field>
              <FormError error={action.error} />
              <div className="modal-actions">
                <Button type="submit" disabled={demo} loading={action.loading}>
                  <LockKeyhole size={16} />
                  Change password
                </Button>
              </div>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
