import Link from "next/link";
import type { ComponentProps, ComponentPropsWithRef } from "react";

type ButtonProps = ComponentPropsWithRef<"button"> & {
  variant?: "primary" | "secondary" | "quiet";
};

export function Button({ variant = "primary", type = "button", className = "", ...props }: ButtonProps) {
  return <button {...props} type={type} className={`rv-button rv-button--${variant} ${className}`} />;
}

export function TextLink({ className = "", ...props }: ComponentProps<typeof Link>) {
  return <Link {...props} className={`rv-text-link ${className}`} />;
}

type IconButtonProps = Omit<ComponentPropsWithRef<"button">, "aria-label"> & { label: string };

export function IconButton({ label, type = "button", className = "", ...props }: IconButtonProps) {
  return <button {...props} type={type} aria-label={label} className={`rv-icon-button ${className}`} />;
}
