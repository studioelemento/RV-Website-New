import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "RV Brothers Admin",
  description: "Restricted administrative authentication and security portal for RV Brothers Business Consortium.",
  robots: { index: false, follow: false },
};

const inter = localFont({
  src: "./fonts/inter.woff2",
  weight: "400 800",
  display: "swap",
  variable: "--font-inter",
});

const jakarta = localFont({
  src: "./fonts/plus-jakarta-sans.woff2",
  weight: "400 800",
  display: "swap",
  variable: "--font-jakarta",
});

export default function AdminRootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <body>{children}</body>
    </html>
  );
}
