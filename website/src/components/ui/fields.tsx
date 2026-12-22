import { useId, type ComponentPropsWithRef, type ReactNode } from "react";

type FieldDetails = { label: string; hint?: string; error?: string };
type FieldProps = FieldDetails & {
  controlId?: string;
  descriptionId?: string;
  children: (attributes: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
  checkbox?: boolean;
};

function Field({ label, hint, error, controlId, descriptionId, children, checkbox }: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error || hint;
  const describedBy = [descriptionId, message && messageId].filter(Boolean).join(" ");
  const attributes = {
    id: controlId ?? id,
    "aria-describedby": describedBy || undefined,
    "aria-invalid": error ? true as const : undefined,
  };

  return (
    <div className="rv-field">
      {checkbox ? <label className="rv-checkbox-label">{children(attributes)}<span>{label}</span></label>
        : <><label htmlFor={attributes.id}>{label}</label>{children(attributes)}</>}
      {message && <span id={messageId} className={error ? "rv-field-error" : "rv-field-hint"}>{message}</span>}
    </div>
  );
}

export function Input({
  label, hint, error, id: controlId, className = "", "aria-describedby": descriptionId, ...props
}: ComponentPropsWithRef<"input"> & FieldDetails) {
  return <Field {...{ label, hint, error, controlId, descriptionId }}>{(a) => (
    <input {...a} {...props} className={`rv-control ${className}`} />
  )}</Field>;
}

export function Textarea({
  label, hint, error, id: controlId, className = "", "aria-describedby": descriptionId, ...props
}: ComponentPropsWithRef<"textarea"> & FieldDetails) {
  return <Field {...{ label, hint, error, controlId, descriptionId }}>{(a) => (
    <textarea {...a} {...props} className={`rv-control rv-textarea ${className}`} />
  )}</Field>;
}

export function Select({
  label, hint, error, id: controlId, className = "", "aria-describedby": descriptionId, ...props
}: ComponentPropsWithRef<"select"> & FieldDetails) {
  return <Field {...{ label, hint, error, controlId, descriptionId }}>{(a) => (
    <select {...a} {...props} className={`rv-control ${className}`} />
  )}</Field>;
}

export function Checkbox({
  label, hint, error, id: controlId, className = "", "aria-describedby": descriptionId, ...props
}: Omit<ComponentPropsWithRef<"input">, "type"> & FieldDetails) {
  return <Field {...{ label, hint, error, controlId, descriptionId }} checkbox>{(a) => (
    <input {...a} {...props} type="checkbox" className={`rv-checkbox ${className}`} />
  )}</Field>;
}
