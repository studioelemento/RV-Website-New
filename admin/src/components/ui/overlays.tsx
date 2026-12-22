"use client";

import { AlertTriangle, X } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { AdminButton, AdminIconButton } from "./actions";

function useDialogAccessibility(
  open: boolean,
  onClose: () => void,
  containerRef: RefObject<HTMLElement | null>,
) {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      const target = containerRef.current?.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      target?.focus();
    }, 10);

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !containerRef.current) return;

      const focusables = Array.from(
        containerRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus();
    };
  }, [open, containerRef]);
}

type AdminModalDialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
  footer?: ReactNode;
};

export function AdminModalDialog({
  open,
  onClose,
  title,
  description,
  size = "md",
  children,
  footer,
}: AdminModalDialogProps) {
  const titleId = useId();
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  useDialogAccessibility(open, onClose, surfaceRef);

  if (!open) return null;

  const maxWidth = size === "sm" ? "26rem" : size === "lg" ? "44rem" : "34rem";

  return (
    <div
      className="admin-dialog-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={surfaceRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="admin-dialog-surface"
        style={{ maxWidth }}
      >
        <div className="admin-panel-header">
          <div>
            <h2 id={titleId} style={{ fontSize: "1.08rem", fontWeight: 700, color: "var(--admin-navy)" }}>
              {title}
            </h2>
            {description ? (
              <p style={{ margin: "0.25rem 0 0", fontSize: "0.85rem", color: "var(--admin-muted)" }}>
                {description}
              </p>
            ) : null}
          </div>
          <AdminIconButton aria-label="Close dialog" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </AdminIconButton>
        </div>

        <div style={{ padding: "1.25rem", overflowY: "auto" }}>{children}</div>

        {footer ? (
          <div
            style={{
              padding: "0.9rem 1.25rem",
              borderTop: "1px solid var(--admin-border)",
              display: "flex",
              justifyContent: "flex-end",
              gap: "0.6rem",
              flexWrap: "wrap",
            }}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

type AdminConfirmationDialogProps = {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmTone?: "primary" | "destructive";
  loading?: boolean;
};

export function AdminConfirmationDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  confirmTone = "primary",
  loading = false,
}: AdminConfirmationDialogProps) {
  return (
    <AdminModalDialog
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <AdminButton variant="secondary" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </AdminButton>
          <AdminButton
            variant={confirmTone === "destructive" ? "destructive" : "primary"}
            size="sm"
            loading={loading}
            onClick={onConfirm}
          >
            {confirmLabel}
          </AdminButton>
        </>
      }
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: "0.8rem" }}>
        {confirmTone === "destructive" ? (
          <div
            style={{
              width: "2.25rem",
              height: "2.25rem",
              borderRadius: "999px",
              background: "#fef2f2",
              color: "var(--admin-danger)",
              display: "grid",
              placeItems: "center",
              flexShrink: 0,
            }}
            aria-hidden="true"
          >
            <AlertTriangle size={18} />
          </div>
        ) : null}
        <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.55, color: "var(--admin-text)" }}>
          {message}
        </p>
      </div>
    </AdminModalDialog>
  );
}

type AdminSidePanelProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AdminSidePanel({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: AdminSidePanelProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement | null>(null);
  useDialogAccessibility(open, onClose, panelRef);

  if (!open) return null;

  return (
    <div
      className="admin-sidepanel-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="admin-sidepanel-surface"
      >
        <div className="admin-panel-header">
          <div>
            <h2 id={titleId} style={{ fontSize: "1.08rem", fontWeight: 700, color: "var(--admin-navy)" }}>
              {title}
            </h2>
            {description ? (
              <p style={{ margin: "0.2rem 0 0", fontSize: "0.84rem", color: "var(--admin-muted)" }}>
                {description}
              </p>
            ) : null}
          </div>
          <AdminIconButton aria-label="Close side panel" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </AdminIconButton>
        </div>

        <div style={{ padding: "1.25rem", overflowY: "auto", flex: 1 }}>{children}</div>

        {footer ? (
          <div
            style={{
              padding: "0.9rem 1.25rem",
              borderTop: "1px solid var(--admin-border)",
              display: "flex",
              justifyContent: "flex-end",
              gap: "0.6rem",
              flexWrap: "wrap",
            }}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

type AdminTooltipProps = {
  label: string;
  enabled?: boolean;
  placement?: "right" | "bottom";
  children: ReactNode;
};

export function AdminTooltip({
  label,
  enabled = true,
  placement = "right",
  children,
}: AdminTooltipProps) {
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  function show() {
    if (!enabled || !wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    if (placement === "bottom") {
      setCoords({ top: rect.bottom + 8, left: rect.left });
    } else {
      setCoords({ top: rect.top + rect.height / 2 - 14, left: rect.right + 10 });
    }
  }

  function hide() {
    setCoords(null);
  }

  return (
    <span
      ref={wrapRef}
      className="admin-tooltip-wrap"
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      style={{ width: "100%" }}
    >
      {children}
      {enabled && coords ? (
        <span
          role="tooltip"
          className="admin-tooltip-bubble"
          style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
        >
          {label}
        </span>
      ) : null}
    </span>
  );
}
