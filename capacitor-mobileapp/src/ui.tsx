import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type InputHTMLAttributes,
} from "react";
import { ArrowUpRight, LoaderCircle, ShieldCheck, X } from "lucide-react";
import { openDesktop } from "./platform";
export const titleCase = (text: string) =>
  text
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
export const money = (value: string | number | null | undefined) =>
  value == null
    ? "—"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
      }).format(Number(value));
export const date = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`card ${className}`}>{children}</section>;
}
export function Badge({ children }: { children: string }) {
  return (
    <span
      className={`badge ${/PAID|APPROVED|PUBLISHED|DELIVERED|IN_STOCK|RESOLVED/.test(children) ? "good" : /REJECTED|CANCELLED|SPAM|OUT_OF_STOCK/.test(children) ? "bad" : ""}`}
    >
      {titleCase(children)}
    </span>
  );
}
export function Field({
  label,
  multiline,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  multiline?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? (
        <textarea
          name={props.name}
          required={props.required}
          minLength={props.minLength}
          maxLength={props.maxLength}
          placeholder={props.placeholder}
          defaultValue={props.defaultValue as string}
          rows={4}
        />
      ) : (
        <input {...props} />
      )}
    </label>
  );
}
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="notice" role="status">
      {children}
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" size={24} />
      <span>Loading your workspace…</span>
    </div>
  );
}
export function Empty({
  title = "All caught up",
  children,
}: {
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className="empty">
      <ShieldCheck size={34} strokeWidth={1.5} />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
export function Desktop({ path = "/" }: { path?: string }) {
  const [error, setError] = useState("");
  return (
    <>
      <button
        className="desktop-link"
        onClick={() => {
          void openDesktop(path).catch((error) => setError(error.message));
        }}
      >
        Open full dashboard <ArrowUpRight size={16} />
      </button>
      {error && <Notice>{error}</Notice>}
    </>
  );
}
export type Confirmation = {
  title: string;
  message: string;
  action: () => Promise<void>;
  destructive?: boolean;
};
export function ConfirmDialog({
  confirmation,
  close,
}: {
  confirmation: Confirmation | null;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  useEffect(() => {
    const dialog = ref.current;
    if (confirmation) dialog?.showModal();
    else dialog?.close();
    return () => {
      dialog?.close();
    };
  }, [confirmation]);
  async function confirm() {
    if (!confirmation || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await confirmation.action();
      close();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to save. Please retry.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
      onClose={() => {
        if (!busy) {
          setError("");
          close();
        }
      }}
    >
      <div className="dialog-head">
        <span className="eyebrow">Confirm action</span>
        <button
          className="icon-button"
          aria-label="Close confirmation"
          disabled={busy}
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      <h2 id="confirm-title">{confirmation?.title}</h2>
      <p>{confirmation?.message}</p>
      {error && <Notice>{error}</Notice>}
      <div className="dialog-actions">
        <button className="button secondary" disabled={busy} onClick={close}>
          Cancel
        </button>
        <button
          className={`button ${confirmation?.destructive ? "danger" : ""}`}
          disabled={busy}
          onClick={() => {
            void confirm();
          }}
        >
          {busy ? "Saving…" : "Confirm"}
        </button>
      </div>
    </dialog>
  );
}
