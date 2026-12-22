"use client";

import { AlertCircle, ChevronLeft, ChevronRight, Inbox, Search, X } from "lucide-react";
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { AdminButton, AdminIconButton } from "./actions";

export type AdminBadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

export function AdminStatusBadge({
  tone = "neutral",
  children,
}: {
  tone?: AdminBadgeTone;
  children: ReactNode;
}) {
  const toneClass =
    tone === "success"
      ? "admin-badge-success"
      : tone === "warning"
        ? "admin-badge-warning"
        : tone === "danger"
          ? "admin-badge-danger"
          : tone === "info"
            ? "admin-badge-info"
            : "admin-badge-neutral";

  return <span className={`admin-badge ${toneClass}`}>{children}</span>;
}

type AdminSearchInputProps = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
};

export function AdminSearchInput({
  id,
  value,
  onChange,
  placeholder = "Search records...",
  ariaLabel = "Search records",
}: AdminSearchInputProps) {
  return (
    <div style={{ position: "relative", minWidth: "min(100%, 16rem)", flex: "1 1 16rem", maxWidth: "22rem" }}>
      <Search
        size={16}
        aria-hidden="true"
        style={{
          position: "absolute",
          left: "0.75rem",
          top: "50%",
          transform: "translateY(-50%)",
          color: "var(--admin-muted)",
          pointerEvents: "none",
        }}
      />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="admin-input"
        style={{
          minHeight: "2.35rem",
          paddingLeft: "2.2rem",
          paddingRight: value ? "2.2rem" : "0.75rem",
          fontSize: "0.875rem",
        }}
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          className="admin-password-toggle"
          style={{ right: "0.25rem", top: "50%", transform: "translateY(-50%)", width: "1.75rem", height: "1.75rem" }}
        >
          <X size={14} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

type AdminFilterSelectProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
};

export function AdminFilterSelect({
  id,
  label,
  value,
  onChange,
  options,
}: AdminFilterSelectProps) {
  return (
    <select
      id={id}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="admin-input"
      style={{
        width: "auto",
        minWidth: "9.5rem",
        minHeight: "2.35rem",
        padding: "0.35rem 0.75rem",
        fontSize: "0.85rem",
      }}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

export type AdminTabItem = {
  id: string;
  label: string;
  count?: number;
};

type AdminTabsProps = {
  tabs: readonly AdminTabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  ariaLabel?: string;
};

export function AdminTabs({
  tabs,
  activeTab,
  onChange,
  ariaLabel = "Module views",
}: AdminTabsProps) {
  const listRef = useRef<HTMLDivElement | null>(null);

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const buttons = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);
    if (buttons.length === 0) return;
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % buttons.length
        : (index - 1 + buttons.length) % buttons.length;
    const nextTab = tabs[nextIndex];
    if (nextTab) {
      onChange(nextTab.id);
      buttons[nextIndex]?.focus();
    }
  }

  return (
    <div ref={listRef} role="tablist" aria-label={ariaLabel} className="admin-tablist">
      {tabs.map((tab, index) => {
        const selected = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className="admin-tab"
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, index)}
          >
            <span>{tab.label}</span>
            {typeof tab.count === "number" ? (
              <span
                style={{
                  marginLeft: "0.45rem",
                  fontSize: "0.75rem",
                  padding: "0.1rem 0.45rem",
                  borderRadius: "999px",
                  background: "var(--admin-bg)",
                  color: "var(--admin-navy)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

type AdminEmptyStateProps = {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
};

export function AdminEmptyState({ icon, title, description, action }: AdminEmptyStateProps) {
  return (
    <div
      style={{
        padding: "2.75rem 1.5rem",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        gap: "0.75rem",
      }}
    >
      <div
        style={{
          width: "3rem",
          height: "3rem",
          borderRadius: "999px",
          background: "var(--admin-bg)",
          border: "1px solid var(--admin-border)",
          color: "var(--admin-navy)",
          display: "grid",
          placeItems: "center",
        }}
        aria-hidden="true"
      >
        {icon || <Inbox size={20} />}
      </div>
      <div style={{ maxWidth: "42ch" }}>
        <h3 style={{ fontSize: "1.02rem", fontWeight: 700, color: "var(--admin-navy)" }}>
          {title}
        </h3>
        <p style={{ margin: "0.35rem 0 0", fontSize: "0.875rem", color: "var(--admin-muted)", lineHeight: 1.55 }}>
          {description}
        </p>
      </div>
      {action ? <div style={{ marginTop: "0.35rem" }}>{action}</div> : null}
    </div>
  );
}

export function AdminLoadingSkeleton({
  rows = 5,
  columns = 4,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div role="status" aria-label="Loading records" style={{ padding: "1.25rem", display: "grid", gap: "0.85rem" }}>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div
          key={rowIdx}
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gap: "1rem",
          }}
        >
          {Array.from({ length: columns }).map((__, colIdx) => (
            <div
              key={colIdx}
              className="admin-skeleton-bar"
              style={{ width: colIdx === 0 ? "85%" : colIdx === columns - 1 ? "60%" : "72%" }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function AdminErrorState({
  title = "Unable to load data",
  description,
  onRetry,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      style={{
        padding: "2.25rem 1.5rem",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        gap: "0.75rem",
      }}
    >
      <div
        style={{
          width: "2.85rem",
          height: "2.85rem",
          borderRadius: "999px",
          background: "#fef2f2",
          border: "1px solid #fecaca",
          color: "var(--admin-danger)",
          display: "grid",
          placeItems: "center",
        }}
        aria-hidden="true"
      >
        <AlertCircle size={20} />
      </div>
      <div style={{ maxWidth: "44ch" }}>
        <h3 style={{ fontSize: "1rem", fontWeight: 700, color: "var(--admin-navy)" }}>{title}</h3>
        <p style={{ margin: "0.3rem 0 0", fontSize: "0.875rem", color: "var(--admin-muted)" }}>
          {description}
        </p>
      </div>
      {onRetry ? (
        <AdminButton variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </AdminButton>
      ) : null}
    </div>
  );
}

type AdminPaginationProps = {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
  pageSizeOptions?: readonly number[];
};

export function AdminPagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50],
}: AdminPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div
      style={{
        padding: "0.85rem 1.25rem",
        borderTop: "1px solid var(--admin-border)",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "0.75rem",
        fontSize: "0.84rem",
        color: "var(--admin-muted)",
      }}
    >
      <span style={{ fontVariantNumeric: "tabular-nums" }}>
        Showing <strong style={{ color: "var(--admin-text)" }}>{start}–{end}</strong> of{" "}
        <strong style={{ color: "var(--admin-text)" }}>{totalItems}</strong>
      </span>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.75rem" }}>
        {onPageSizeChange ? (
          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.45rem" }}>
            <span>Rows</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="admin-input"
              style={{ width: "auto", minHeight: "2rem", padding: "0.2rem 0.5rem", fontSize: "0.82rem" }}
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
          <AdminIconButton
            aria-label="Previous page"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
          >
            <ChevronLeft size={16} aria-hidden="true" />
          </AdminIconButton>
          <span style={{ paddingInline: "0.5rem", fontVariantNumeric: "tabular-nums", color: "var(--admin-text)", fontWeight: 600 }}>
            Page {safePage} of {totalPages}
          </span>
          <AdminIconButton
            aria-label="Next page"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
          >
            <ChevronRight size={16} aria-hidden="true" />
          </AdminIconButton>
        </div>
      </div>
    </div>
  );
}
