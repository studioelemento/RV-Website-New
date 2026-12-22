"use client";

import { ChevronDown, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentPropsWithRef,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";

export type AdminButtonVariant = "primary" | "secondary" | "destructive" | "ghost";
export type AdminButtonSize = "sm" | "md";

type AdminButtonProps = ComponentPropsWithRef<"button"> & {
  variant?: AdminButtonVariant;
  size?: AdminButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
};

export function AdminButton({
  variant = "primary",
  size = "md",
  loading = false,
  leftIcon,
  rightIcon,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: AdminButtonProps) {
  const variantClass =
    variant === "primary"
      ? "admin-btn-primary"
      : variant === "secondary"
        ? "admin-btn-secondary"
        : variant === "destructive"
          ? "admin-btn-destructive"
          : "admin-btn-ghost";
  const sizeClass = size === "sm" ? "admin-btn-sm" : "";

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`admin-btn ${variantClass} ${sizeClass} ${className}`.trim()}
      {...rest}
    >
      {leftIcon ? (
        <span style={{ display: "inline-flex", flexShrink: 0 }} aria-hidden="true">
          {leftIcon}
        </span>
      ) : null}
      <span>{children}</span>
      {rightIcon ? (
        <span style={{ display: "inline-flex", flexShrink: 0 }} aria-hidden="true">
          {rightIcon}
        </span>
      ) : null}
    </button>
  );
}

type AdminIconButtonProps = Omit<ComponentPropsWithRef<"button">, "aria-label"> & {
  "aria-label": string;
  children: ReactNode;
};

export function AdminIconButton({
  children,
  className = "",
  type = "button",
  ...rest
}: AdminIconButtonProps) {
  return (
    <button type={type} className={`admin-icon-btn ${className}`.trim()} {...rest}>
      {children}
    </button>
  );
}

export type AdminMenuItem =
  | {
      type?: "item";
      id: string;
      label: string;
      icon?: ReactNode;
      tone?: "default" | "destructive";
      disabled?: boolean;
      href?: string;
      onSelect?: () => void;
    }
  | {
      type: "divider";
      id: string;
    };

type AdminMenuProps = {
  items: readonly AdminMenuItem[];
  triggerLabel?: string;
  triggerAriaLabel?: string;
  mode?: "actions" | "dropdown";
  header?: ReactNode;
};

export function AdminDropdownMenu({
  items,
  triggerLabel = "Actions",
  triggerAriaLabel,
  mode = "dropdown",
  header,
}: AdminMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const focusables = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [],
    );
    if (focusables.length === 0) return;

    const currentIndex = focusables.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusables[(currentIndex + 1) % focusables.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusables[(currentIndex - 1 + focusables.length) % focusables.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      focusables[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      focusables[focusables.length - 1]?.focus();
    }
  }

  return (
    <div className="admin-menu-wrap" ref={wrapRef}>
      {mode === "actions" ? (
        <button
          ref={triggerRef}
          type="button"
          className="admin-icon-btn"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          aria-label={triggerAriaLabel || triggerLabel}
          onClick={() => setOpen((prev) => !prev)}
        >
          <MoreHorizontal size={16} aria-hidden="true" />
        </button>
      ) : (
        <AdminButton
          ref={triggerRef}
          variant="secondary"
          size="sm"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          aria-label={triggerAriaLabel}
          rightIcon={<ChevronDown size={14} />}
          onClick={() => setOpen((prev) => !prev)}
        >
          {triggerLabel}
        </AdminButton>
      )}

      {open ? (
        <div
          id={menuId}
          ref={menuRef}
          role="menu"
          onKeyDown={handleMenuKeyDown}
          className="admin-menu-popover"
        >
          {header ? (
            <div style={{ padding: "0.45rem 0.65rem 0.55rem", borderBottom: "1px solid var(--admin-border)", marginBottom: "0.25rem" }}>
              {header}
            </div>
          ) : null}

          {items.map((item) => {
            if (item.type === "divider") {
              return <div key={item.id} role="separator" className="admin-menu-divider" />;
            }

            if (item.href && !item.disabled) {
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  role="menuitem"
                  className="admin-menu-item"
                  data-tone={item.tone || "default"}
                  onClick={() => setOpen(false)}
                >
                  {item.icon ? <span aria-hidden="true" style={{ display: "inline-flex" }}>{item.icon}</span> : null}
                  <span>{item.label}</span>
                </Link>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className="admin-menu-item"
                data-tone={item.tone || "default"}
                onClick={() => {
                  setOpen(false);
                  item.onSelect?.();
                }}
              >
                {item.icon ? <span aria-hidden="true" style={{ display: "inline-flex" }}>{item.icon}</span> : null}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function AdminActionMenu(props: Omit<AdminMenuProps, "mode">) {
  return <AdminDropdownMenu {...props} mode="actions" />;
}
