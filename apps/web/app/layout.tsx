import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Goal Jar",
  description: "Save for one thing by one date. An agent keeps it safe as the date gets close.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body className="min-h-screen antialiased">
        <header className="mx-auto flex max-w-2xl items-center justify-between px-4 py-5">
          <Link href="/" className="text-lg font-semibold tracking-tight">🫙 Goal Jar</Link>
          <span className="text-xs text-muted">Hedera testnet</span>
        </header>
        <main className="mx-auto max-w-2xl px-4 pb-16">{children}</main>
      </body>
    </html>
  );
}
