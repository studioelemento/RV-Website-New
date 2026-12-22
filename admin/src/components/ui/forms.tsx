"use client";

import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

type AdminFormFieldProps = {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
  children: ReactNode;
};

export function AdminFormField({
  id,
  label,
  required = false,
  hint,
  error,
  children,
}: AdminFormFieldProps) {
  return (
    <div className="admin-field">
      <label className="admin-label" htmlFor={id}>
        {label}
        {required ? (
          <span style={{ color: "var(--admin-danger)", marginLeft: "0.2rem" }} aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} style={{ margin: 0, fontSize: "0.78rem", color: "var(--admin-muted)", lineHeight: 1.45 }}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          style={{ margin: 0, fontSize: "0.8rem", fontWeight: 500, color: "var(--admin-danger)" }}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

type SharedInputExtras = {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string | null;
};

function buildDescribedBy(id: string, hint?: string, error?: string | null): string | undefined {
  const ids: string[] = [];
  if (hint) ids.push(`${id}-hint`);
  if (error) ids.push(`${id}-error`);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

export function AdminTextInput({
  id,
  label,
  required,
  hint,
  error,
  className = "",
  ...rest
}: SharedInputExtras & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "required">) {
  return (
    <AdminFormField id={id} label={label} required={required} hint={hint} error={error}>
      <input
        id={id}
        required={required}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={buildDescribedBy(id, hint, error)}
        className={`admin-input ${className}`.trim()}
        {...rest}
      />
    </AdminFormField>
  );
}

export function AdminNumberInput({
  id,
  label,
  required,
  hint,
  error,
  className = "",
  ...rest
}: SharedInputExtras & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "required" | "type">) {
  return (
    <AdminFormField id={id} label={label} required={required} hint={hint} error={error}>
      <input
        id={id}
        type="number"
        required={required}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={buildDescribedBy(id, hint, error)}
        className={`admin-input ${className}`.trim()}
        style={{ fontVariantNumeric: "tabular-nums" }}
        {...rest}
      />
    </AdminFormField>
  );
}

export function AdminDateInput({
  id,
  label,
  required,
  hint,
  error,
  className = "",
  ...rest
}: SharedInputExtras & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "required" | "type">) {
  return (
    <AdminFormField id={id} label={label} required={required} hint={hint} error={error}>
      <input
        id={id}
        type="date"
        required={required}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={buildDescribedBy(id, hint, error)}
        className={`admin-input ${className}`.trim()}
        {...rest}
      />
    </AdminFormField>
  );
}

export function AdminTextarea({
  id,
  label,
  required,
  hint,
  error,
  className = "",
  ...rest
}: SharedInputExtras & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id" | "required">) {
  return (
    <AdminFormField id={id} label={label} required={required} hint={hint} error={error}>
      <textarea
        id={id}
        required={required}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={buildDescribedBy(id, hint, error)}
        className={`admin-input admin-textarea ${className}`.trim()}
        {...rest}
      />
    </AdminFormField>
  );
}

export type AdminSelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export function AdminSelect({
  id,
  label,
  required,
  hint,
  error,
  options,
  placeholder,
  className = "",
  ...rest
}: SharedInputExtras & {
  options: readonly AdminSelectOption[];
  placeholder?: string;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id" | "required">) {
  return (
    <AdminFormField id={id} label={label} required={required} hint={hint} error={error}>
      <select
        id={id}
        required={required}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={buildDescribedBy(id, hint, error)}
        className={`admin-input ${className}`.trim()}
        {...rest}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
    </AdminFormField>
  );
}

type AdminCheckboxProps = {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
};

export function AdminCheckbox({
  id,
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: AdminCheckboxProps) {
  return (
    <label
      htmlFor={id}
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: "0.65rem",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        style={{
          marginTop: "0.18rem",
          width: "1rem",
          height: "1rem",
          accentColor: "var(--admin-navy)",
          flexShrink: 0,
        }}
      />
      <span>
        <span style={{ display: "block", fontSize: "0.875rem", fontWeight: 600, color: "var(--admin-text)" }}>
          {label}
        </span>
        {description ? (
          <span style={{ display: "block", fontSize: "0.8rem", color: "var(--admin-muted)", marginTop: "0.15rem" }}>
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export type AdminRadioOption = {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
};

type AdminRadioGroupProps = {
  name: string;
  legend: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly AdminRadioOption[];
  error?: string | null;
};

export function AdminRadioGroup({
  name,
  legend,
  value,
  onChange,
  options,
  error,
}: AdminRadioGroupProps) {
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
      <legend className="admin-label" style={{ marginBottom: "0.5rem" }}>
        {legend}
      </legend>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
        {options.map((opt) => (
          <label
            key={opt.value}
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: "0.6rem",
              cursor: opt.disabled ? "not-allowed" : "pointer",
              opacity: opt.disabled ? 0.6 : 1,
            }}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={value === opt.value}
              disabled={opt.disabled}
              onChange={() => onChange(opt.value)}
              style={{
                marginTop: "0.18rem",
                width: "1rem",
                height: "1rem",
                accentColor: "var(--admin-navy)",
              }}
            />
            <span>
              <span style={{ display: "block", fontSize: "0.875rem", fontWeight: 600, color: "var(--admin-text)" }}>
                {opt.label}
              </span>
              {opt.description ? (
                <span style={{ display: "block", fontSize: "0.8rem", color: "var(--admin-muted)" }}>
                  {opt.description}
                </span>
              ) : null}
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p role="alert" style={{ margin: "0.4rem 0 0", fontSize: "0.8rem", color: "var(--admin-danger)" }}>
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

type AdminSwitchProps = {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
};

export function AdminSwitch({
  id,
  label,
  description,
  checked,
  onChange,
  disabled = false,
}: AdminSwitchProps) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
      <div>
        <label
          htmlFor={id}
          style={{ display: "block", fontSize: "0.875rem", fontWeight: 600, color: "var(--admin-text)", cursor: disabled ? "not-allowed" : "pointer" }}
        >
          {label}
        </label>
        {description ? (
          <p style={{ margin: "0.15rem 0 0", fontSize: "0.8rem", color: "var(--admin-muted)" }}>
            {description}
          </p>
        ) : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="admin-switch"
      >
        <span className="admin-switch-thumb" aria-hidden="true" />
      </button>
    </div>
  );
}
