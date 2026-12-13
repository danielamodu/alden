"use client";

import { Moon, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React from "react";
import { useKasaTheme } from "@/components/Providers";

const NAV_ITEMS = [
  { href: "/", label: "Cash Desk" },
  { href: "/agent", label: "Agent Terminal" },
  { href: "/demo", label: "Split-Screen Demo" },
];

export function AppTopBar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useKasaTheme();
  const logoSrc =
    theme === "dark"
      ? "/images/logo-dark-mark.png"
      : "/images/logo-light-mark.png";

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-xl">
      <div className="max-w-[1360px] mx-auto px-5 sm:px-10 h-full flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <img
            src={logoSrc}
            alt="Kasa"
            className="w-7 h-7 rounded-full object-cover ring-1 ring-[var(--border-subtle)]"
          />
          <span className="font-serif-editorial text-xl tracking-[-0.02em]">
            KASA
          </span>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
                  active
                    ? "bg-[var(--cta-primary-bg)] text-[var(--cta-primary-ink)]"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--surface-secondary)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="w-9 h-9 rounded-full border border-[var(--border-subtle)] flex items-center justify-center hover:bg-[var(--surface-secondary)] transition shrink-0"
        >
          {theme === "dark" ? (
            <Sun className="w-4 h-4" strokeWidth={1.75} />
          ) : (
            <Moon className="w-4 h-4" strokeWidth={1.75} />
          )}
        </button>
      </div>
    </header>
  );
}
