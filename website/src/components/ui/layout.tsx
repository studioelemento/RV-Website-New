import type { ComponentPropsWithRef } from "react";

export function Container({ className = "", ...props }: ComponentPropsWithRef<"div">) {
  return <div {...props} className={`rv-container ${className}`} />;
}

type SectionProps = ComponentPropsWithRef<"section"> & { tone?: "white" | "stone" };

export function Section({ tone = "white", className = "", ...props }: SectionProps) {
  return <section {...props} className={`rv-section rv-section--${tone} ${className}`} />;
}

type SectionHeadingProps = ComponentPropsWithRef<"h2"> & {
  as?: "h1" | "h2" | "h3";
  size?: "hero" | "page" | "section" | "subheading";
};

export function SectionHeading({
  as: Heading = "h2", size = "section", className = "", ...props
}: SectionHeadingProps) {
  return <Heading {...props} className={`rv-heading rv-heading--${size} ${className}`} />;
}
