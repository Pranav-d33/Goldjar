"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/new", label: "New jar" },
  { href: "/find", label: "Find a jar" },
  { href: "/jars", label: "My jars" },
];

export function Nav() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-20 border-b border-line/70 bg-bg/80 backdrop-blur-md">
      <nav className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
        {/* plain <a>: "/" is the static landing page, outside the app router */}
        <a href="/" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight">
          <span aria-hidden>🫙</span> Goal Jar
        </a>
        <div className="flex items-center gap-1 text-sm">
          {LINKS.map((l) => {
            const active = path === l.href || (l.href === "/jars" && path.startsWith("/goal/"));
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
                className={`rounded-full px-3 py-1.5 transition ${active ? "bg-ink text-bg" : "text-muted hover:bg-line/60 hover:text-ink"}`}>
                {l.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </header>
  );
}
