import { useEffect, useRef, useState } from "react";
import type {
  ReactNode,
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  SelectHTMLAttributes,
} from "react";
import {
  X,
  Check,
  ChevronDown,
  Search,
  ArrowUpRight,
  LoaderCircle,
  Inbox,
  GraduationCap,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { initials, navigate } from "./lib";
export function Logo({
  light = false,
  small = false,
}: {
  light?: boolean;
  small?: boolean;
}) {
  return (
    <div className={`logo ${light ? "light" : ""} ${small ? "small" : ""}`}>
      <div className="logo-mark">
        <GraduationCap size={small ? 21 : 26} strokeWidth={1.7} />
      </div>
      <div>
        <strong>
          Enc<span> College</span>
        </strong>
        <small>{small ? "STAFF PORTAL" : "Where success is assured"}</small>
      </div>
    </div>
  );
}
export function Button({
  children,
  variant = "primary",
  className = "",
  loading = false,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
}) {
  return (
    <button
      className={`btn btn-${variant} ${className}`}
      {...props}
      disabled={loading || props.disabled}
    >
      {loading ? <LoaderCircle className="spin" size={17} /> : null}
      {children}
    </button>
  );
}
export function Avatar({
  name,
  size = "normal",
  color,
}: {
  name: string;
  size?: "small" | "normal" | "large";
  color?: string;
}) {
  const colors = ["blue", "purple", "green", "amber", "pink"];
  return (
    <span
      className={`avatar avatar-${size} ${color || colors[name.charCodeAt(0) % colors.length]}`}
    >
      {initials(name)}
    </span>
  );
}
export function Badge({
  children,
  kind,
}: {
  children: ReactNode;
  kind?: string;
}) {
  const value = String(children).toLowerCase();
  const tone =
    kind ||
    ((value.includes("registered") && !value.includes("not")) ||
    [
      "fully paid",
      "sent",
      "active",
      "present",
      "converted to student",
    ].includes(value)
      ? "green"
      : [
            "pending",
            "partially paid",
            "new",
            "follow-up required",
            "upcoming",
          ].includes(value)
        ? "amber"
        : [
              "unpaid",
              "not registered",
              "absent",
              "reversed",
              "not interested",
            ].includes(value)
          ? "red"
          : ["attending", "interested", "contacted"].includes(value)
            ? "blue"
            : "gray");
  return (
    <span className={`badge ${tone}`}>
      <span className="badge-dot" />
      {children}
    </span>
  );
}
export function Field({
  label,
  required,
  error,
  children,
  className = "",
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`field ${className}`}>
      <span>
        {label}
        {required && <span className="required"> *</span>}
      </span>
      {children}
      {error && <small className="field-error">{error}</small>}
    </label>
  );
}
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className="input" {...props} />;
}
export function Select({
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="select-wrap">
      <select className="input" {...props}>
        {children}
      </select>
      <ChevronDown size={15} />
    </div>
  );
}
export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="search-input">
      <Search size={17} />
      <input
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {value && (
        <button aria-label="Clear search" onClick={() => onChange("")}>
          <X size={14} />
        </button>
      )}
    </div>
  );
}
export function Empty({
  title = "Nothing here yet",
  description = "Records will appear here once you add them.",
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span>
        <Inbox size={30} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function Modal({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
  className = "",
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const items = Array.from(
          ref.current?.querySelectorAll<HTMLElement>(
            "button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]",
          ) || [],
        );
        const first = items[0],
          last = items[items.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            document.activeElement === ref.current)
        ) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal ${wide ? "modal-wide" : ""} ${className}`}
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
      >
        <div className="modal-header">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="page-actions">{children}</div>
    </div>
  );
}
export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-header">
      <div>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}
export function TextLink({
  children,
  to,
}: {
  children: ReactNode;
  to: string;
}) {
  return (
    <button className="text-link" onClick={() => navigate(to)}>
      {children}
      <ArrowUpRight size={15} />
    </button>
  );
}
export function FormError({ error }: { error: string }) {
  return error ? (
    <div className="form-error" role="alert">
      <AlertCircle size={17} />
      {error}
    </div>
  ) : null;
}
export function useFormAction(onSuccess?: () => void) {
  const [loading, setLoading] = useState(false),
    [error, setError] = useState("");
  const run = async (fn: () => Promise<unknown>) => {
    setLoading(true);
    setError("");
    try {
      await fn();
      onSuccess?.();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to complete the action.",
      );
    } finally {
      setLoading(false);
    }
  };
  return { loading, error, run };
}
export function Toast({
  message,
  onClose,
}: {
  message: { text: string; error?: boolean } | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (message) {
      const id = setTimeout(onClose, 5000);
      return () => clearTimeout(id);
    }
  }, [message, onClose]);
  return message ? (
    <div
      className={`toast ${message.error ? "toast-error" : ""}`}
      role="status"
    >
      {message.error ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
      <span>{message.text}</span>
      <button aria-label="Dismiss notification" onClick={onClose}>
        <X size={16} />
      </button>
    </div>
  ) : null;
}
export function CheckOption({
  checked,
  onChange,
  disabled,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="check-option">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="check-box">{checked && <Check size={12} />}</span>
      {children}
    </label>
  );
}
