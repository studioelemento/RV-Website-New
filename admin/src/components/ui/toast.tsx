"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

export type AdminToastTone = "success" | "warning" | "danger" | "info";

export type AdminToastInput = {
  title: string;
  description?: string;
  tone?: AdminToastTone;
  durationMs?: number;
};

type AdminToastRecord = AdminToastInput & {
  id: string;
  tone: AdminToastTone;
};

type AdminToastContextValue = {
  pushToast: (toast: AdminToastInput) => void;
};

const AdminToastContext = createContext<AdminToastContextValue | null>(null);

export function useAdminToast(): AdminToastContextValue {
  const ctx = useContext(AdminToastContext);
  if (!ctx) {
    throw new Error("useAdminToast must be used inside AdminToastProvider");
  }
  return ctx;
}

export function AdminToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<AdminToastRecord[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    (input: AdminToastInput) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const tone: AdminToastTone = input.tone || "info";
      setToasts((prev) => [...prev.slice(-3), { ...input, id, tone }]);

      const ttl = input.durationMs ?? 4500;
      if (ttl > 0) {
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((item) => item.id !== id));
        }, ttl);
      }
    },
    [],
  );

  return (
    <AdminToastContext.Provider value={{ pushToast }}>
      {children}
      <div className="admin-toast-stack" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => {
          const borderColor =
            toast.tone === "success"
              ? "var(--admin-success)"
              : toast.tone === "warning"
                ? "var(--admin-warning)"
                : toast.tone === "danger"
                  ? "var(--admin-danger)"
                  : "var(--admin-active)";

          return (
            <div
              key={toast.id}
              role="status"
              className="admin-toast"
              style={{ borderLeftColor: borderColor }}
            >
              <div style={{ display: "flex", gap: "0.65rem", alignItems: "flex-start" }}>
                <span style={{ color: borderColor, marginTop: "0.1rem", flexShrink: 0 }} aria-hidden="true">
                  {toast.tone === "success" ? (
                    <CheckCircle2 size={18} />
                  ) : toast.tone === "info" ? (
                    <Info size={18} />
                  ) : (
                    <AlertCircle size={18} />
                  )}
                </span>
                <div>
                  <p style={{ margin: 0, fontSize: "0.875rem", fontWeight: 700, color: "var(--admin-navy)" }}>
                    {toast.title}
                  </p>
                  {toast.description ? (
                    <p style={{ margin: "0.2rem 0 0", fontSize: "0.82rem", color: "var(--admin-muted)", lineHeight: 1.45 }}>
                      {toast.description}
                    </p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(toast.id)}
                className="admin-password-toggle"
                style={{ position: "static", width: "1.65rem", height: "1.65rem", flexShrink: 0 }}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </AdminToastContext.Provider>
  );
}
