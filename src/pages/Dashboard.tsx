import { useState } from "react";
import {
  Users,
  UserRoundCheck,
  Wallet,
  CircleDollarSign,
  ArrowUpRight,
  ArrowRight,
  Plus,
  CalendarDays,
  GraduationCap,
  MessageSquare,
  BookOpen,
  Clock3,
  CheckCircle2,
  Receipt,
  TrendingUp,
  ChevronDown,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { useApp } from "../context";
import {
  Button,
  Avatar,
  Badge,
  PageHeader,
  SectionHeader,
  TextLink,
  Empty,
} from "../components";
import { fullName, ghs, money, navigate, relativeDate, displayStaffName } from "../lib";
export function Stat({
  label,
  value,
  icon: Icon,
  color = "blue",
  foot,
  detail,
}: {
  label: string;
  value: string | number;
  icon: typeof Users;
  color?: string;
  foot: string;
  detail?: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-label">
        <span>{label}</span>
        <div className={`stat-icon ${color}`}>
          <Icon size={20} strokeWidth={1.8} />
        </div>
      </div>
      <div
        className={`stat-value ${typeof value === "string" && value.startsWith("GH₵") ? "stat-value-money" : ""}`}
      >
        {value}
      </div>
      <div className="stat-foot">
        <span className={color === "amber" ? "amber-text" : "green-text"}>
          {foot}
        </span>
        {detail && <span>{detail}</span>}
      </div>
    </div>
  );
}
export default function Dashboard() {
  const { data, user } = useApp(),
    [period, setPeriod] = useState(6);
  const students = data.students,
    paid = data.payments.filter((p) => !p.voided),
    collected = paid.reduce((s, p) => s + p.amount, 0),
    balance = students.reduce((s, p) => s + p.balance, 0),
    registered = students.filter(
      (s) => s.registrationStatus === "Registered",
    ).length,
    pending = students.filter((s) => s.registrationStatus === "Pending").length;
  const attending = students.filter((s) => s.attending).length;
  const canPay = data.permissions.includes("payments");
  const chart = Array.from({ length: period }, (_, i) => {
    const date = new Date();
    date.setMonth(date.getMonth() - (period - 1 - i), 1);
    const month = date.toISOString().slice(0, 7);
    return {
      name: date.toLocaleDateString("en-GH", { month: "short" }),
      Registrations: students.filter((s) => s.createdAt.startsWith(month))
        .length,
      Revenue: paid
        .filter((p) => p.date.startsWith(month))
        .reduce((s, p) => s + p.amount, 0),
    };
  });
  const colors = ["#3b73f0", "#9b82eb", "#f2b84b", "#49ad98"];
  const programmeData = data.programmes.map((p, i) => ({
    name: p.name,
    value: students.filter((s) => s.programme === p.id).length,
    color: colors[i % colors.length],
  }));
  const recent = [...students]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);
  const activities = [...data.activities]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 5);
  const totalFees = students.reduce((s, x) => s + x.netFees, 0);
  const collectionRate = totalFees
    ? Math.round((collected / totalFees) * 100)
    : 0;
  return (
    <>
      <PageHeader
        eyebrow="ACADEMY OVERVIEW"
        title={`Welcome back, ${displayStaffName(user.name).split(" ")[0]} 👋`}
        description="Stay up to date with students, payments, and daily academy activity."
      >
        <div className="date-chip">
          <CalendarDays size={16} />
          {new Date().toLocaleDateString("en-GH", {
            day: "numeric",
            month: "short",
            year: "numeric",
          })}
        </div>
        {data.permissions.includes("students") && (
          <Button onClick={() => navigate("/admin/register")}>
            <Plus size={17} />
            Register new student
          </Button>
        )}
      </PageHeader>
      <div className="stats-grid">
        <Stat
          label="Total students"
          value={students.length}
          icon={Users}
          color="blue"
          foot={`${attending} attending classes`}
          detail="across all programmes"
        />
        <Stat
          label="Registered students"
          value={registered}
          icon={UserRoundCheck}
          color="green"
          foot={`${students.length ? Math.round((registered / students.length) * 100) : 0}% registered`}
          detail={`${pending} pending`}
        />
        <Stat
          label="Total fees collected"
          value={`GH₵ ${money(collected)}`}
          icon={Wallet}
          color="purple"
          foot={`${collectionRate}% collection rate`}
          detail="of agreed fees"
        />
        <Stat
          label="Outstanding balances"
          value={`GH₵ ${money(balance)}`}
          icon={CircleDollarSign}
          color="amber"
          foot={`${students.filter((s) => s.balance > 0).length} students`}
          detail="with a balance"
        />
      </div>
      <div className="dashboard-mid">
        <section className="card chart-card">
          <SectionHeader
            title="Registration overview"
            description="A little progress, every single month."
            action={
              <select
                className="small-select"
                aria-label="Registration chart period"
                value={period}
                onChange={(e) => setPeriod(Number(e.target.value))}
              >
                <option value={6}>Last 6 months</option>
                <option value={12}>Last 12 months</option>
              </select>
            }
          />
          <div className="chart-legend">
            <span>
              <i style={{ background: "#3b73f0" }} />
              Student registrations
            </span>
            <span className="chart-summary">
              <TrendingUp size={14} />
              {students.length} students in total
            </span>
          </div>
          <div className="area-chart">
            <ResponsiveContainer width="100%" height={218}>
              <AreaChart
                data={chart}
                margin={{ left: -27, right: 8, top: 12, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="registrationFill"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="0%" stopColor="#3b73f0" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#3b73f0" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="#edf0f5"
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#8793a4", fontSize: 11 }}
                  dy={9}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                  tick={{ fill: "#8793a4", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: "1px solid #e6ebf1",
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="Registrations"
                  stroke="#3b73f0"
                  strokeWidth={3}
                  fill="url(#registrationFill)"
                  activeDot={{ r: 5, stroke: "#fff", strokeWidth: 3 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card programme-chart">
          <SectionHeader
            title="Students by programme"
            description="Different paths. One brighter future."
          />
          <div className="donut">
            <ResponsiveContainer width="100%" height={176}>
              <PieChart>
                <Pie
                  data={programmeData}
                  dataKey="value"
                  innerRadius={57}
                  outerRadius={75}
                  paddingAngle={5}
                  cornerRadius={4}
                  stroke="none"
                  startAngle={90}
                  endAngle={-270}
                >
                  {programmeData.map((p) => (
                    <Cell key={p.name} fill={p.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center">
              <strong>{students.length}</strong>
              <span>Total students</span>
            </div>
          </div>
          <div className="programme-legend">
            {programmeData.map((p) => (
              <div key={p.name}>
                <span>
                  <i style={{ background: p.color }} />
                  {p.name}
                </span>
                <strong>
                  {p.value}
                  <small>
                    {students.length
                      ? Math.round((p.value / students.length) * 100)
                      : 0}
                    %
                  </small>
                </strong>
              </div>
            ))}
          </div>
        </section>
      </div>
      <div className="insight-strip">
        <button onClick={() => navigate("/admin/students")}>
          <span className="mini-icon amber">
            <Clock3 size={18} />
          </span>
          <div>
            <strong>{pending}</strong>
            <span>Pending registrations</span>
          </div>
          <ArrowUpRight size={17} />
        </button>
        <button onClick={() => navigate("/admin/classes")}>
          <span className="mini-icon blue">
            <GraduationCap size={19} />
          </span>
          <div>
            <strong>{attending}</strong>
            <span>Attending classes</span>
          </div>
          <ArrowUpRight size={17} />
        </button>
        <button onClick={() => navigate("/admin/students")}>
          <span className="mini-icon purple">
            <BookOpen size={18} />
          </span>
          <div>
            <strong>{students.length - attending}</strong>
            <span>Registration only</span>
          </div>
          <ArrowUpRight size={17} />
        </button>
        <button onClick={() => navigate("/admin/enquiries")}>
          <span className="mini-icon green">
            <MessageSquare size={18} />
          </span>
          <div>
            <strong>
              {data.enquiries.filter((e) => e.status === "New").length}
            </strong>
            <span>New enquiries</span>
          </div>
          <ArrowUpRight size={17} />
        </button>
      </div>
      <div className="dashboard-bottom">
        <section className="card recent-students">
          <SectionHeader
            title="Recent students"
            description="Meet the newest members of our academy."
            action={<TextLink to="/admin/students">View all students</TextLink>}
          />
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>STUDENT</th>
                  <th>PROGRAMME</th>
                  <th>REGISTRATION</th>
                  <th>BALANCE</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {recent.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => navigate("/admin/students/" + s.id)}
                    className="clickable-row"
                  >
                    <td>
                      <div className="student-cell">
                        <Avatar name={fullName(s)} size="small" />
                        <div>
                          <strong>{fullName(s)}</strong>
                          <small>{s.indexNumber || s.id}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span
                        className={`programme-tag ${data.programmes.find((p) => p.id === s.programme)?.color}`}
                      >
                        {
                          data.programmes.find((p) => p.id === s.programme)
                            ?.name
                        }
                      </span>
                    </td>
                    <td>
                      <Badge>{s.registrationStatus}</Badge>
                    </td>
                    <td>
                      <span
                        className={s.balance ? "balance-due" : "balance-paid"}
                      >
                        {ghs(s.balance)}
                      </span>
                    </td>
                    <td>
                      <button
                        className="icon-btn"
                        aria-label={`View ${fullName(s)}`}
                      >
                        <ArrowUpRight size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!recent.length && (
              <Empty title="Your first student is the next step" />
            )}
          </div>
          <div className="table-footer">
            <span>{students.length} students in your academy</span>
            <span>
              <span className="status-dot" /> All records up to date
            </span>
          </div>
        </section>
        <section className="card activity-card">
          <SectionHeader
            title="Recent activity"
            action={<Clock3 size={17} color="#94a3b8" />}
          />
          <div className="activity-list">
            {activities.map((a) => (
              <div className="activity-item" key={a.id}>
                <span
                  className={`activity-icon ${a.action.includes("Payment") ? "green" : a.action.includes("Receipt") ? "purple" : "blue"}`}
                >
                  {a.action.includes("Payment") ? (
                    <Wallet size={15} />
                  ) : a.action.includes("Receipt") ? (
                    <Receipt size={15} />
                  ) : a.action.includes("enquiry") ? (
                    <MessageSquare size={15} />
                  ) : (
                    <UserRoundCheck size={15} />
                  )}
                </span>
                <div>
                  <strong>{a.action}</strong>
                  <p>{a.detail}</p>
                  <small>
                    {relativeDate(a.at)}
                    <span>·</span>
                    {displayStaffName(a.by).split(" ")[0]}
                  </small>
                </div>
              </div>
            ))}
            {!activities.length && (
              <Empty
                title="A fresh start"
                description="Your academy’s activity will appear here."
              />
            )}
          </div>
          <button
            className="activity-view"
            onClick={() => navigate("/admin/reports")}
          >
            View academy reports
            <ArrowRight size={15} />
          </button>
        </section>
      </div>
      <div className="dashboard-callout">
        <div className="callout-icon">
          <GraduationCap size={30} strokeWidth={1.6} />
        </div>
        <div>
          <h3>Every student is a story waiting to unfold.</h3>
          <p>
            Keep the details organised, so you can focus on their next chapter.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() =>
            navigate(canPay ? "/admin/payments" : "/admin/students")
          }
        >
          {canPay ? "Manage payments" : "Explore students"}
          <ArrowRight size={16} />
        </Button>
      </div>
    </>
  );
}
