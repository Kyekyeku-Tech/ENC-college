import { useEffect, useState } from "react";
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
  Coins,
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
  receiptNonRefundableNotice,
  exportCsv,
  navigate,
  whatsappUrl,
} from "../lib";
import type { Student, Payment, OtherPayment } from "../types";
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
  onMarkedSent,
  readOnly = false,
}: {
  payment: Payment | OtherPayment;
  onClose: () => void;
  onMarkedSent?: (id: string) => void;
  readOnly?: boolean;
}) {
  const { data, refresh, notify } = useApp(),
    action = useFormAction();
  const isOtherPayment = "payerName" in payment;
  const [receiptStatus, setReceiptStatus] = useState(payment.receiptStatus);
  const p = isOtherPayment
      ? data.otherPayments.find((p) => p.id === payment.id) || payment
      : data.payments.find((p) => p.id === payment.id) || payment,
    isOther = "payerName" in p,
    reversed = "voided" in p && p.voided,
    reversalReason = "voidReason" in p ? p.voidReason : "",
    school = data.settings,
    name = isOther ? p.payerName : p.studentSnapshot.name,
    phone = isOther ? p.payerPhone : p.studentSnapshot.phone,
    email = isOther
      ? p.payerEmail
      : p.studentSnapshot.email?.toLowerCase().endsWith("@enccollege.site") ||
          p.studentSnapshot.email?.toLowerCase().endsWith("@encacademy.org")
        ? ""
        : p.studentSnapshot.email,
    programme = isOther
      ? ""
      : data.programmes.find((x) => x.id === p.studentSnapshot.programme)
          ?.name || p.studentSnapshot.programme,
    shareMessage = isOther
      ? `${receiptBrandName} other payment receipt\n${p.receiptNumber}\nPayer: ${p.payerName}\nPurpose: ${p.purpose}\nAmount: ${ghs(p.amount)}\nDate: ${niceDate(p.date)}\nMethod: ${p.method}\nReference: ${p.reference || "Not supplied"}\n${receiptNonRefundableNotice}\nThank you for choosing ${receiptBrandName}.`
      : `${receiptBrandName} payment receipt\n${p.receiptNumber}\nStudent: ${p.studentSnapshot.name} (${p.studentSnapshot.indexNumber || p.studentId})\nProgramme: ${programme} ${p.studentSnapshot.year}\nPayment: ${ghs(p.amount)}\nPrevious payments: ${ghs(p.previousPaid)}\nBalance at payment: ${ghs(p.balanceAfter)}\nDate: ${niceDate(p.date)}\nMethod: ${p.method}\nReference: ${p.reference || "Not supplied"}\n${receiptNonRefundableNotice}\nThank you for choosing ${receiptBrandName}.`;
  return (
    <Modal
      title={isOther ? "Other payment receipt" : "Payment receipt"}
      subtitle="A5 receipt · Ready to download or print."
      onClose={onClose}
      className="receipt-modal"
      wide
    >
      <div
        className="receipt-paper"
        aria-label={`A5 ${isOther ? "other payment" : "payment"} receipt`}
      >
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
        {reversed && (
          <div className="receipt-reversed">REVERSED · {reversalReason}</div>
        )}
        <div
          className={`receipt-amount-banner ${reversed ? "is-reversed" : ""}`}
        >
          <div>
            <span>{reversed ? "Payment reversed" : "Payment received"}</span>
            <strong>{ghs(p.amount)}</strong>
          </div>
          <ReceiptIcon size={26} strokeWidth={1.5} aria-hidden="true" />
        </div>
        <div className="receipt-student">
          <div>
            <span>RECEIVED FROM</span>
            <h2>{name}</h2>
            <p>
              {isOther
                ? p.payerPhone || p.payerEmail || "Other payment"
                : p.studentSnapshot.indexNumber || p.studentId}
            </p>
          </div>
          <div>
            <span>{isOther ? "PURPOSE" : "PROGRAMME"}</span>
            <h3>{isOther ? p.purpose : programme}</h3>
            {!isOther && <p>Examination year {p.studentSnapshot.year}</p>}
          </div>
        </div>
        <div className="receipt-details">
          <div>
            <span>Description</span>
            <strong>
              {isOther ? p.purpose : p.notes || "Programme fee payment"}
            </strong>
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
        {isOther ? (
          <div className="receipt-totals">
            <div className="receipt-payment">
              <span>Amount received</span>
              <strong>{ghs(p.amount)}</strong>
            </div>
          </div>
        ) : (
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
        )}
        <div className="receipt-legal-notice">
          <ShieldCheck size={16} aria-hidden="true" />
          <strong>{receiptNonRefundableNotice}</strong>
        </div>
        <div className="receipt-bottom">
          <div className="signature-line">Authorised signature / stamp</div>
          <div>
            <strong>Thank you for choosing {receiptBrandName}.</strong>
            <p>
              {isOther
                ? "This receipt records a standalone payment, not a student fee balance."
                : "This receipt shows the balance when this payment was recorded."}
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
        {!reversed && (
          <>
            {!readOnly && phone && (
              <a
                className="btn btn-secondary"
                href={whatsappUrl(phone, shareMessage)}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle size={16} />
                WhatsApp
              </a>
            )}
            {!readOnly && email && (
              <a
                className="btn btn-secondary"
                href={`mailto:${email}?subject=${encodeURIComponent(p.receiptNumber + " · " + receiptBrandName)}&body=${encodeURIComponent(shareMessage)}`}
              >
                <Mail size={16} />
                Email
              </a>
            )}
            {!readOnly && (
              <Button
                disabled={receiptStatus === "Sent"}
                loading={action.loading}
                onClick={() =>
                  action.run(async () => {
                    await api(
                      `/${isOther ? "otherPayments" : "payments"}/${p.id}/receipt`,
                      {},
                      "PATCH",
                    );
                    await refresh();
                    setReceiptStatus("Sent");
                    onMarkedSent?.(p.id);
                    notify("Receipt marked as sent.");
                  })
                }
              >
                <Send size={16} />
                {receiptStatus === "Sent" ? "Marked as sent" : "Mark as sent"}
              </Button>
            )}
          </>
        )}
      </div>
      <p className="receipt-share-note">
        {readOnly
          ? "This receipt is available for viewing only in the read-only preview."
          : "Sharing opens your messaging app. Attach the downloaded PDF, then mark the receipt as sent after delivery."}
      </p>
      <FormError error={action.error} />
    </Modal>
  );
}
export function Payments() {
  const { data, refresh, notify } = useApp(),
    [query, setQuery] = useState(""),
    [programme, setProgramme] = useState("all"),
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
  const programmeStudents = data.students.filter(
    (student) => programme === "all" || student.programme === programme,
  );
  const programmePayments = data.payments.filter(
    (payment) =>
      programme === "all" || payment.studentSnapshot.programme === programme,
  );
  const payments = programmePayments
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
  const active = programmePayments.filter((p) => !p.voided),
    total = active.reduce((s, p) => s + p.amount, 0),
    expected = programmeStudents.reduce((s, p) => s + p.netFees, 0),
    outstanding = programmeStudents.reduce((s, p) => s + p.balance, 0);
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
        description="Filter by programme to review agreed fees, payments received and outstanding balances."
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
      <section className="card programme-finance-filter">
        <Field label="Programme">
          <Select
            aria-label="Filter payments by programme"
            value={programme}
            onChange={(event) => {
              setProgramme(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All programmes</option>
            {data.programmes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </Select>
        </Field>
      </section>
      <div className="stats-grid">
        <Stat
          label="Agreed programme fees"
          value={ghs(expected)}
          icon={CircleDollarSign}
          foot={`${programmeStudents.length} students`}
          detail={
            programme === "all"
              ? "across all programmes"
              : data.programmes.find((item) => item.id === programme)?.name ||
                "selected programme"
          }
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
          foot={`${programmeStudents.filter((s) => s.balance > 0).length} students`}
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
          description={`${programmeStudents.filter((s) => s.balance === 0).length} fully paid students · ${programme === "all" ? "All programmes" : data.programmes.find((item) => item.id === programme)?.name} · All instalments and corrections in one place.`}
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
function OtherPaymentForm({
  onClose,
  onRecorded,
}: {
  onClose: () => void;
  onRecorded: (payment: OtherPayment) => void;
}) {
  const { refresh, notify } = useApp(),
    [payerName, setPayerName] = useState(""),
    [payerPhone, setPayerPhone] = useState(""),
    [payerEmail, setPayerEmail] = useState(""),
    [purpose, setPurpose] = useState(""),
    [amount, setAmount] = useState(""),
    [method, setMethod] = useState("Mobile Money"),
    [reference, setReference] = useState(""),
    [date, setDate] = useState(today()),
    action = useFormAction();
  return (
    <Modal
      title="Record other income"
      subtitle="Books, extra classes, materials or any other payment."
      onClose={onClose}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          action.run(async () => {
            const payment = await api<OtherPayment>("/otherPayments", {
              payerName,
              payerPhone,
              payerEmail,
              purpose,
              amount: Number(amount),
              method,
              reference,
              date,
            });
            await refresh();
            notify("Other payment recorded. The receipt is ready.");
            onRecorded(payment);
          });
        }}
      >
        <div className="form-grid">
          <Field label="Payer name" required>
            <Input
              required
              maxLength={150}
              value={payerName}
              onChange={(event) => setPayerName(event.target.value)}
              placeholder="Name of person or organisation"
            />
          </Field>
          <Field label="Payment purpose" required>
            <Input
              required
              maxLength={300}
              value={purpose}
              onChange={(event) => setPurpose(event.target.value)}
              placeholder="Books, extra classes, materials…"
            />
          </Field>
          <Field label="Amount received (GH₵)" required>
            <Input
              type="number"
              min="0.01"
              max="10000000"
              step="0.01"
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
            />
          </Field>
          <Field label="Payment method" required>
            <Select
              value={method}
              onChange={(event) => setMethod(event.target.value)}
            >
              {["Mobile Money", "Cash", "Bank Transfer", "Other"].map(
                (item) => (
                  <option key={item}>{item}</option>
                ),
              )}
            </Select>
          </Field>
          <Field label="Payment date" required>
            <Input
              type="date"
              required
              max={today()}
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
          <Field label="Transaction reference">
            <Input
              maxLength={100}
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="Optional"
            />
          </Field>
          <Field label="Payer phone">
            <Input
              type="tel"
              maxLength={30}
              value={payerPhone}
              onChange={(event) => setPayerPhone(event.target.value)}
              placeholder="Optional, for WhatsApp receipt"
            />
          </Field>
          <Field label="Payer email">
            <Input
              type="email"
              maxLength={200}
              value={payerEmail}
              onChange={(event) => setPayerEmail(event.target.value)}
              placeholder="Optional, for email receipt"
            />
          </Field>
        </div>
        <p className="receipt-share-note">
          This standalone income record does not change a student’s fee balance.
        </p>
        <FormError error={action.error} />
        <div className="modal-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={action.loading}>
            <CheckCircle2 size={17} />
            Record and prepare receipt
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function OtherFinances() {
  const [query, setQuery] = useState(""),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = useState(10),
    [record, setRecord] = useState(false),
    [receipt, setReceipt] = useState<OtherPayment | null>(null),
    [otherPayments, setOtherPayments] = useState<OtherPayment[]>([]),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState("");
  useEffect(() => {
    let active = true;
    api<OtherPayment[]>("/otherPayments", undefined, "GET")
      .then((payments) => {
        if (active) setOtherPayments(payments);
      })
      .catch((error) => {
        if (active)
          setLoadError(
            error instanceof Error
              ? error.message
              : "Unable to load other payment records.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const filteredPayments = otherPayments
    .filter((payment) =>
      `${payment.receiptNumber} ${payment.payerName} ${payment.purpose} ${payment.reference}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const maxPage = Math.max(1, Math.ceil(filteredPayments.length / pageSize)),
    safePage = Math.min(page, maxPage),
    visiblePayments = filteredPayments.slice(
      (safePage - 1) * pageSize,
      safePage * pageSize,
    ),
    total = otherPayments.reduce((sum, payment) => sum + payment.amount, 0),
    todayTotal = otherPayments
      .filter((payment) => payment.date === today())
      .reduce((sum, payment) => sum + payment.amount, 0);
  const csv = () =>
    exportCsv(
      "enc-other-finances",
      [
        "Receipt number",
        "Payer",
        "Purpose",
        "Date",
        "Method",
        "Reference",
        "Amount GHS",
        "Receipt status",
      ],
      otherPayments.map((payment) => [
        payment.receiptNumber,
        payment.payerName,
        payment.purpose,
        payment.date,
        payment.method,
        payment.reference,
        payment.amount,
        payment.receiptStatus,
      ]),
    );
  return (
    <>
      <PageHeader
        eyebrow="OTHER FINANCES"
        title="Record income beyond student fees."
        description="Track books, extra classes, materials and other payments with shareable receipts."
      >
        <Button
          variant="secondary"
          onClick={csv}
          disabled={loading || !!loadError}
        >
          <Download size={16} />
          Export
        </Button>
        <Button
          onClick={() => setRecord(true)}
          disabled={loading || !!loadError}
        >
          <Plus size={17} />
          Record other payment
        </Button>
      </PageHeader>
      {loading && (
        <p className="receipt-share-note">Loading other payment records…</p>
      )}
      {loadError && (
        <div className="warning-note" role="alert">
          {loadError} Deploy the latest Firestore rules and confirm your staff
          account has a finance role, then reload this page.
        </div>
      )}
      <div className="stats-grid three">
        <Stat
          label="Other income"
          value={ghs(total)}
          icon={Coins}
          color="green"
          foot={`${otherPayments.length} records`}
          detail="standalone payments"
        />
        <Stat
          label="Received today"
          value={ghs(todayTotal)}
          icon={CheckCircle2}
          color="purple"
          foot={`${otherPayments.filter((payment) => payment.date === today()).length} payments`}
          detail="recorded today"
        />
        <Stat
          label="Receipts awaiting delivery"
          value={
            otherPayments.filter((payment) => payment.receiptStatus !== "Sent")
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
          title="Other payment history"
          description="These records are separate from student fee balances."
        />
        <div className="table-toolbar">
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(1);
            }}
            placeholder="Search payer, purpose or receipt number…"
          />
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>RECEIPT</th>
                <th>PAYER</th>
                <th>PURPOSE</th>
                <th>DATE</th>
                <th>METHOD</th>
                <th>AMOUNT</th>
                <th>DELIVERY</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visiblePayments.map((payment) => (
                <tr key={payment.id}>
                  <td>
                    <button
                      className="cell-link blue-text"
                      onClick={() => setReceipt(payment)}
                    >
                      {payment.receiptNumber}
                    </button>
                  </td>
                  <td>
                    <div className="student-cell">
                      <Avatar name={payment.payerName} size="small" />
                      <strong>{payment.payerName}</strong>
                    </div>
                  </td>
                  <td>{payment.purpose}</td>
                  <td>{niceDate(payment.date)}</td>
                  <td>{payment.method}</td>
                  <td className="amount-text">{ghs(payment.amount)}</td>
                  <td>
                    <Badge>{payment.receiptStatus}</Badge>
                  </td>
                  <td>
                    <Button variant="ghost" onClick={() => setReceipt(payment)}>
                      View receipt
                      <ArrowUpRight size={15} />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && !loadError && !filteredPayments.length && (
            <Empty title="No other payments found" />
          )}
        </div>
        <div className="table-footer">
          <span>
            Showing{" "}
            {filteredPayments.length ? (safePage - 1) * pageSize + 1 : 0}–
            {Math.min(safePage * pageSize, filteredPayments.length)} of{" "}
            {filteredPayments.length} payments
          </span>
          <div className="pagination">
            <Select
              aria-label="Other payments per page"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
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
        <OtherPaymentForm
          onClose={() => setRecord(false)}
          onRecorded={(payment) => {
            setOtherPayments((current) => [payment, ...current]);
            setRecord(false);
            setReceipt(payment);
          }}
        />
      )}
      {receipt && (
        <ReceiptModal
          payment={receipt}
          onClose={() => setReceipt(null)}
          onMarkedSent={(id) =>
            setOtherPayments((current) =>
              current.map((payment) =>
                payment.id === id
                  ? { ...payment, receiptStatus: "Sent" }
                  : payment,
              ),
            )
          }
        />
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
