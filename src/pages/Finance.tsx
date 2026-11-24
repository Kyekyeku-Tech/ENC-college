import { useState } from "react";
import {
  Plus,
  Download,
  Printer,
  ArrowUpRight,
  Wallet,
  Receipt as ReceiptIcon,
  CircleDollarSign,
  CheckCircle2,
  Send,
  Mail,
  MessageCircle,
  RotateCcw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useApp } from "../context";
import {
  Button,
  Modal,
  Field,
  Input,
  Select,
  FormError,
  useFormAction,
  Avatar,
  Badge,
  PageHeader,
  SectionHeader,
  SearchInput,
  Empty,
} from "../components";
import {
  api,
  fullName,
  ghs,
  today,
  niceDate,
  receiptPdf,
  receiptBrandName,
  exportCsv,
  navigate,
  whatsappUrl,
} from "../lib";
import type { Student, Payment } from "../types";
import { Stat } from "./Dashboard";
export function PaymentModal({
  student,
  onClose,
  onRecorded,
}: {
  student?: Student;
  onClose: () => void;
  onRecorded?: (p: Payment) => void;
}) {
  const { data, refresh, notify } = useApp(),
    [studentId, setStudentId] = useState(student?.id || ""),
    [amount, setAmount] = useState(""),
    [method, setMethod] = useState("Mobile Money"),
    [reference, setReference] = useState(""),
    [date, setDate] = useState(today()),
    [notes, setNotes] = useState(""),
    action = useFormAction();
  const selected = data.students.find((s) => s.id === studentId);
  return (
    <Modal
      title="Record a payment"
      subtitle="Every instalment brings a student a little closer."
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            const p = await api<Payment>("/payments", {
              studentId,
              amount: Number(amount),
              method,
              reference,
              date,
              notes,
            });
            await refresh();
            notify("Payment recorded. Your receipt is ready.");
            onClose();
            onRecorded?.(p);
          });
        }}
      >
        <Field label="Student" required>
          <Select
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            required
          >
            <option value="">Select a student…</option>
            {data.students
              .filter((s) => s.balance > 0 || s.id === studentId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {fullName(s)} · {s.indexNumber || s.id}
                </option>
              ))}
          </Select>
        </Field>
        {selected && (
          <div className="payment-summary">
            <div>
              <span>Agreed fees</span>
              <strong>{ghs(selected.netFees)}</strong>
            </div>
            <div>
              <span>Previously paid</span>
              <strong className="green-text">{ghs(selected.paid)}</strong>
            </div>
            <div>
              <span>Outstanding</span>
              <strong className="amber-text">{ghs(selected.balance)}</strong>
            </div>
          </div>
        )}
        <div className="form-grid">
          <Field label="Amount being paid (GH₵)" required>
            <Input
              type="number"
              min="0.01"
              max={selected?.balance}
              step="0.01"
              required
              value={amount}
              placeholder="0.00"
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Payment method" required>
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              {["Mobile Money", "Cash", "Bank Transfer", "Other"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
          </Field>
          <Field label="Payment date" required>
            <Input
              type="date"
              required
              max={today()}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          <Field label="Transaction reference">
            <Input
              value={reference}
              placeholder="e.g. MoMo transaction ID"
              onChange={(e) => setReference(e.target.value)}
              maxLength={100}
            />
          </Field>
          <Field label="Notes" className="span-2">
            <textarea
              className="input"
              rows={2}
              value={notes}
              placeholder="Optional payment description"
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1000}
            />
          </Field>
        </div>
        {selected && (
          <div className="new-balance">
            <span>Balance after this payment</span>
            <strong>{ghs(selected.balance - (Number(amount) || 0))}</strong>
          </div>
        )}
        <div className="info-note">
          <ShieldCheck size={16} /> An official receipt will be created for this
          payment.
        </div>
        <FormError error={action.error} />
        <div className="modal-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={action.loading} disabled={!selected}>
            <CheckCircle2 size={17} />
            Record payment
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function ReceiptModal({
  payment,
  onClose,
}: {
  payment: Payment;
  onClose: () => void;
}) {
  const { data, refresh, notify } = useApp(),
    action = useFormAction();
  const p = data.payments.find((p) => p.id === payment.id) || payment,
    school = data.settings;
  const programme =
    data.programmes.find((x) => x.id === p.studentSnapshot.programme)?.name ||
    p.studentSnapshot.programme;
  const shareMessage = `${receiptBrandName} payment receipt\n${p.receiptNumber}\nStudent: ${p.studentSnapshot.name} (${p.studentSnapshot.indexNumber || p.studentId})\nProgramme: ${programme} ${p.studentSnapshot.year}\nPayment: ${ghs(p.amount)}\nPrevious payments: ${ghs(p.previousPaid)}\nBalance at payment: ${ghs(p.balanceAfter)}\nDate: ${niceDate(p.date)}\nMethod: ${p.method}\nReference: ${p.reference || "Not supplied"}\nThank you for choosing ${receiptBrandName}.`;
  return (
    <Modal
      title="Payment receipt"
      subtitle="A5 receipt · Ready to download or print."
      onClose={onClose}
      className="receipt-modal"
      wide
    >
      <div className="receipt-paper" aria-label="A5 payment receipt">
        <div className="receipt-brand">
          <div className="receipt-academy">
            <img
              src="/favicon.svg"
              alt="ENC College logo"
              width={42}
              height={42}
            />
            <div>
              <strong>{receiptBrandName}</strong>
              <span>Where success is assured</span>
            </div>
          </div>
          <div>
            <span>OFFICIAL RECEIPT</span>
            <strong>{p.receiptNumber}</strong>
            <small>{niceDate(p.date)}</small>
          </div>
        </div>
        <div className="receipt-contact">
          {[school.address, school.phone, school.email]
            .filter(Boolean)
            .join(" · ")}
        </div>
        {p.voided && (
          <div className="receipt-reversed">REVERSED · {p.voidReason}</div>
        )}
        <div
          className={`receipt-amount-banner ${p.voided ? "is-reversed" : ""}`}
        >
          <div>
            <span>{p.voided ? "Payment reversed" : "Payment received"}</span>
            <strong>{ghs(p.amount)}</strong>
          </div>
          <ReceiptIcon size={26} strokeWidth={1.5} aria-hidden="true" />
        </div>
        <div className="receipt-student">
          <div>
            <span>RECEIVED FROM</span>
            <h2>{p.studentSnapshot.name}</h2>
            <p>{p.studentSnapshot.indexNumber || p.studentId}</p>
          </div>
          <div>
            <span>PROGRAMME</span>
            <h3>{programme}</h3>
            <p>Examination year {p.studentSnapshot.year}</p>
          </div>
        </div>
        <div className="receipt-details">
          <div>
            <span>Description</span>
            <strong>{p.notes || "Programme fee payment"}</strong>
          </div>
          <div>
            <span>Payment method</span>
            <strong>{p.method}</strong>
          </div>
          <div>
            <span>Transaction reference</span>
            <strong>{p.reference || "Not supplied"}</strong>
          </div>
          <div>
            <span>Received by</span>
            <strong>{p.receivedBy}</strong>
          </div>
        </div>
        <div className="receipt-totals">
          <div>
            <span>Total agreed fees</span>
            <strong>{ghs(p.totalFees)}</strong>
          </div>
          <div>
            <span>Discount</span>
            <strong>{ghs(p.discount || 0)}</strong>
          </div>
          <div>
            <span>Previous payments</span>
            <strong>{ghs(p.previousPaid)}</strong>
          </div>
          <div className="receipt-payment">
            <span>This payment</span>
            <strong>{ghs(p.amount)}</strong>
          </div>
          <div>
            <span>Balance at this payment</span>
            <strong>{ghs(p.balanceAfter)}</strong>
          </div>
        </div>
        <div className="receipt-bottom">
          <div className="signature-line">Authorised signature / stamp</div>
          <div>
            <strong>Thank you for choosing {receiptBrandName}.</strong>
            <p>
              This receipt shows the balance when this payment was recorded.
            </p>
          </div>
        </div>
      </div>
      <div className="receipt-actions">
        <Button
          variant="secondary"
          onClick={() =>
            action.run(() => receiptPdf(p, school, data.programmes))
          }
        >
          <Download size={16} />
          Download PDF
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            action.run(() => receiptPdf(p, school, data.programmes, true))
          }
        >
          <Printer size={16} />
          Print
        </Button>
        {!p.voided && (
          <>
            <a
              className="btn btn-secondary"
              href={whatsappUrl(p.studentSnapshot.phone, shareMessage)}
              target="_blank"
              rel="noreferrer"
            >
              <MessageCircle size={16} />
              WhatsApp
            </a>
            {p.studentSnapshot.email &&
              !p.studentSnapshot.email
                .toLowerCase()
                .endsWith("@encacademy.org") && (
                <a
                  className="btn btn-secondary"
                  href={`mailto:${p.studentSnapshot.email}?subject=${encodeURIComponent(p.receiptNumber + " · " + receiptBrandName)}&body=${encodeURIComponent(shareMessage)}`}
                >
                  <Mail size={16} />
                  Email
                </a>
              )}
            <Button
              disabled={p.receiptStatus === "Sent"}
              loading={action.loading}
              onClick={() =>
                action.run(async () => {
                  await api("/payments/" + p.id + "/receipt", {}, "PATCH");
                  await refresh();
                  notify("Receipt marked as sent.");
                })
              }
            >
              <Send size={16} />
              {p.receiptStatus === "Sent" ? "Marked as sent" : "Mark as sent"}
            </Button>
          </>
        )}
      </div>
      <p className="receipt-share-note">
        Sharing opens your messaging app. Attach the downloaded PDF, then mark
        the receipt as sent after delivery.
      </p>
      <FormError error={action.error} />
    </Modal>
  );
}
export function Payments() {
  const { data, refresh, notify } = useApp(),
    [query, setQuery] = useState(""),
    [method, setMethod] = useState("all"),
    [start, setStart] = useState(""),
    [end, setEnd] = useState(""),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [record, setRecord] = useState(false),
    [receipt, setReceipt] = useState<Payment | null>(null),
    [reverse, setReverse] = useState<Payment | null>(null),
    [reason, setReason] = useState(""),
    action = useFormAction();
  const payments = data.payments
    .filter(
      (p) =>
        `${p.studentSnapshot.name} ${p.studentId} ${p.studentSnapshot.indexNumber || ""} ${p.reference} ${p.id}`
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (method === "all" || p.method === method) &&
        (!start || p.date >= start) &&
        (!end || p.date <= end),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const maxPage = Math.max(1, Math.ceil(payments.length / pageSize)),
    safePage = Math.min(page, maxPage),
    visiblePayments = payments.slice(
      (safePage - 1) * pageSize,
      safePage * pageSize,
    );
  const active = data.payments.filter((p) => !p.voided),
    total = active.reduce((s, p) => s + p.amount, 0),
    expected = data.students.reduce((s, p) => s + p.netFees, 0),
    outstanding = data.students.reduce((s, p) => s + p.balance, 0);
  const csv = () =>
    exportCsv(
      "enc-payments",
      [
        "Payment ID",
        "Student",
        "Index number",
        "Date",
        "Method",
        "Reference",
        "Amount GHS",
        "Status",
      ],
      payments.map((p) => [
        p.id,
        p.studentSnapshot.name,
        p.studentSnapshot.indexNumber || p.studentId,
        p.date,
        p.method,
        p.reference,
        p.amount,
        p.voided ? "Reversed" : "Received",
      ]),
    );
  return (
    <>
      <PageHeader
        eyebrow="PAYMENTS & FEES"
        title="Every payment, accounted for."
        description="Manage instalments, track balances and keep your finances clear."
      >
        <Button variant="secondary" onClick={csv}>
          <Download size={16} />
          Export
        </Button>
        <Button onClick={() => setRecord(true)}>
          <Plus size={17} />
          Record payment
        </Button>
      </PageHeader>
      <div className="stats-grid">
        <Stat
          label="Expected revenue"
          value={ghs(expected)}
          icon={CircleDollarSign}
          foot={`${data.students.length} students`}
          detail="agreed programme fees"
        />
        <Stat
          label="Total collected"
          value={ghs(total)}
          icon={Wallet}
          color="green"
          foot={`${active.length} payments`}
          detail="successfully recorded"
        />
        <Stat
          label="Outstanding fees"
          value={ghs(outstanding)}
          icon={CircleDollarSign}
          color="amber"
          foot={`${data.students.filter((s) => s.balance > 0).length} students`}
          detail="with a balance"
        />
        <Stat
          label="Received today"
          value={ghs(
            active
              .filter((p) => p.date === today())
              .reduce((s, p) => s + p.amount, 0),
          )}
          icon={CheckCircle2}
          color="purple"
          foot={`${active.filter((p) => p.date === today()).length} payments`}
          detail="recorded today"
        />
      </div>
      <section className="card">
        <SectionHeader
          title="Payment history"
          description={`${data.students.filter((s) => s.balance === 0).length} fully paid students · All instalments and corrections in one place.`}
        />
        <div className="table-toolbar">
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(1);
            }}
            placeholder="Search student or transaction reference…"
          />
          <div className="filters">
            <Select
              value={method}
              onChange={(e) => {
                setMethod(e.target.value);
                setPage(1);
              }}
              aria-label="Filter payment method"
            >
              <option value="all">All methods</option>
              {["Cash", "Mobile Money", "Bank Transfer", "Other"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Select>
            <Input
              type="date"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                setPage(1);
              }}
              aria-label="Payments from date"
            />
            <span>–</span>
            <Input
              type="date"
              value={end}
              min={start}
              onChange={(e) => {
                setEnd(e.target.value);
                setPage(1);
              }}
              aria-label="Payments until date"
            />
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>STUDENT</th>
                <th>PAYMENT DATE</th>
                <th>METHOD / REFERENCE</th>
                <th>AMOUNT</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {visiblePayments.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="student-cell">
                      <Avatar name={p.studentSnapshot.name} size="small" />
                      <button
                        className="cell-link"
                        onClick={() =>
                          navigate("/admin/students/" + p.studentId)
                        }
                      >
                        <strong>{p.studentSnapshot.name}</strong>
                        <small>
                          {p.studentSnapshot.indexNumber || p.studentId}
                        </small>
                      </button>
                    </div>
                  </td>
                  <td>{niceDate(p.date)}</td>
                  <td>
                    <strong className="td-primary">{p.method}</strong>
                    <small className="td-secondary">
                      {p.reference || "No reference"}
                    </small>
                  </td>
                  <td className="amount-text">{ghs(p.amount)}</td>
                  <td>
                    <Badge>{p.voided ? "Reversed" : "Received"}</Badge>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        className="icon-btn"
                        title="View receipt"
                        aria-label={`Receipt for ${p.studentSnapshot.name}`}
                        onClick={() => setReceipt(p)}
                      >
                        <ReceiptIcon size={17} />
                      </button>
                      {!p.voided && (
                        <button
                          className="icon-btn"
                          title="Reverse payment"
                          aria-label={`Reverse ${p.id}`}
                          onClick={() => {
                            setReverse(p);
                            setReason("");
                          }}
                        >
                          <RotateCcw size={15} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!payments.length && (
            <Empty
              title="No payments found"
              description="Try a different search, or record your first payment."
            />
          )}
        </div>
        <div className="table-footer">
          <span>
            Showing {payments.length ? (safePage - 1) * pageSize + 1 : 0}–
            {Math.min(safePage * pageSize, payments.length)} of{" "}
            {payments.length} payment records
          </span>
          <strong>
            Filtered collected total:{" "}
            {ghs(
              payments
                .filter((p) => !p.voided)
                .reduce((s, p) => s + p.amount, 0),
            )}
          </strong>
          <div className="pagination">
            <Select
              aria-label="Payments per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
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
              disabled={safePage === 1}
              onClick={() => setPage(safePage - 1)}
            >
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
            </Button>
          </div>
        </div>
      </section>
      {record && (
        <PaymentModal
          onClose={() => setRecord(false)}
          onRecorded={setReceipt}
        />
      )}{" "}
      {receipt && (
        <ReceiptModal payment={receipt} onClose={() => setReceipt(null)} />
      )}{" "}
      {reverse && (
        <Modal
          title="Reverse this payment?"
          subtitle="The original payment and receipt will remain in the audit history."
          onClose={() => setReverse(null)}
        >
          <div className="warning-note">
            {ghs(reverse.amount)} will be added back to{" "}
            {reverse.studentSnapshot.name}’s outstanding balance. This receipt
            will be marked as reversed.
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              action.run(async () => {
                await api("/payments/" + reverse.id + "/reverse", { reason });
                await refresh();
                setReverse(null);
                notify("Payment reversed. The balance has been recalculated.");
              });
            }}
          >
            <Field label="Reason for correction" required>
              <textarea
                className="input"
                required
                minLength={5}
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why this payment is being reversed…"
              />
            </Field>
            <FormError error={action.error} />
            <div className="modal-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setReverse(null)}
              >
                Keep payment
              </Button>
              <Button type="submit" variant="danger" loading={action.loading}>
                <RotateCcw size={16} />
                Reverse payment
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Receipts() {
  const { data } = useApp(),
    [query, setQuery] = useState(""),
    [status, setStatus] = useState("all"),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [receipt, setReceipt] = useState<Payment | null>(null);
  const payments = data.payments
    .filter(
      (p) =>
        `${p.receiptNumber} ${p.studentSnapshot.name} ${p.studentId} ${p.studentSnapshot.indexNumber || ""}`
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (status === "all" ||
          (status === "Reversed"
            ? p.voided
            : !p.voided && p.receiptStatus === status)),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const maxPage = Math.max(1, Math.ceil(payments.length / pageSize)),
    safePage = Math.min(page, maxPage),
    visiblePayments = payments.slice(
      (safePage - 1) * pageSize,
      safePage * pageSize,
    );
  return (
    <>
      <PageHeader
        eyebrow="RECEIPT MANAGEMENT"
        title="Good records. Peace of mind."
        description="Generate, download and track delivery of every payment receipt."
      />
      <div className="stats-grid three">
        <Stat
          label="Receipts issued"
          value={data.payments.length}
          icon={ReceiptIcon}
          foot="One for every payment"
          detail="unique receipt numbers"
        />
        <Stat
          label="Receipts delivered"
          value={
            data.payments.filter((p) => p.receiptStatus === "Sent" && !p.voided)
              .length
          }
          icon={CheckCircle2}
          color="green"
          foot="Delivery confirmed"
          detail="separate from payment status"
        />
        <Stat
          label="Awaiting delivery"
          value={
            data.payments.filter((p) => p.receiptStatus !== "Sent" && !p.voided)
              .length
          }
          icon={Send}
          color="amber"
          foot="Ready to share"
          detail="via PDF, email or WhatsApp"
        />
      </div>
      <section className="card">
        <SectionHeader
          title="All receipts"
          description="A clear record for you and your students."
        />
        <div className="table-toolbar">
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(1);
            }}
            placeholder="Search receipt number or student…"
          />
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            aria-label="Receipt delivery status"
          >
            <option value="all">All delivery statuses</option>
            <option>Sent</option>
            <option>Not sent</option>
            <option>Reversed</option>
          </Select>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>RECEIPT NUMBER</th>
                <th>STUDENT</th>
                <th>DATE</th>
                <th>AMOUNT</th>
                <th>DELIVERY STATUS</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visiblePayments.map((p) => (
                <tr key={p.id}>
                  <td>
                    <button
                      className="cell-link blue-text"
                      onClick={() => setReceipt(p)}
                    >
                      {p.receiptNumber}
                    </button>
                  </td>
                  <td>
                    <div className="student-cell">
                      <Avatar name={p.studentSnapshot.name} size="small" />
                      <strong>{p.studentSnapshot.name}</strong>
                    </div>
                  </td>
                  <td>{niceDate(p.date)}</td>
                  <td className="amount-text">{ghs(p.amount)}</td>
                  <td>
                    <Badge>{p.voided ? "Reversed" : p.receiptStatus}</Badge>
                  </td>
                  <td>
                    <Button variant="ghost" onClick={() => setReceipt(p)}>
                      View receipt
                      <ArrowUpRight size={15} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!payments.length && <Empty title="No receipts found" />}
        </div>
        <div className="table-footer">
          <span>
            Showing {payments.length ? (safePage - 1) * pageSize + 1 : 0}–
            {Math.min(safePage * pageSize, payments.length)} of{" "}
            {payments.length} receipts
          </span>
          <div className="pagination">
            <Select
              aria-label="Receipts per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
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
              disabled={safePage === 1}
              onClick={() => setPage(safePage - 1)}
            >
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
            </Button>
          </div>
        </div>
      </section>
      {receipt && (
        <ReceiptModal payment={receipt} onClose={() => setReceipt(null)} />
      )}
    </>
  );
}
