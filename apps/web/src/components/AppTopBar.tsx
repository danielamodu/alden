"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useEffect, useState } from "react";
import { CkbWalletPanel } from "@/components/CkbWalletPanel";
import { GlassButton } from "@/components/liquid-glass";
import { getHealth, type HealthResponse } from "@/lib/api-client";
import { getPreferredEntryHref } from "@/lib/session-state";

const LANDING_NAV_ITEMS = [
  { href: "/demo", label: "Live Demo" },
  { href: "/docs", label: "Docs" },
  { href: "/contact", label: "Contact" },
  { href: "/changelog", label: "Changelog" },
  { href: "/#how-it-works", label: "How it works" },
];

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/agent", label: "Agent" },
  { href: "/demo", label: "Live Demo" },
  { href: "/#how-it-works", label: "How it works" },
];

export function AppTopBar() {
  const pathname = usePathname();
  const isLanding = pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const [entryHref, setEntryHref] = useState<"/login" | "/dashboard" | "/agent">(
    "/login",
  );
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    setEntryHref(getPreferredEntryHref());
  }, []);

  useEffect(() => {
    if (!isLanding) {
      setScrolled(false);
      return;
    }

    let raf = 0;
    const sync = () => {
      raf = 0;
      setScrolled(window.scrollY > 48);
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(sync);
    };

    sync();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [isLanding]);

  useEffect(() => {
    if (isLanding) return;
    let active = true;
    const load = () => {
      getHealth()
        .then((res) => {
          if (active) setHealth(res);
        })
        .catch(() => {
          if (active) setHealth(null);
        });
    };
    load();
    const timer = window.setInterval(load, 20_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isLanding]);

  const onlineNodes = health?.nodes.filter((n) => n.online).length ?? 0;
  const totalNodes = health?.nodes.length ?? 3;
  const allOnline = health !== null && onlineNodes === totalNodes;

  if (isLanding) {
    return (
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-4 sm:px-6">
        <div
          className={`pointer-events-auto mx-auto flex items-center justify-between gap-4 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            scrolled
              ? "mt-4 h-14 max-w-[820px] rounded-full border border-white/[0.12] bg-[#111215]/75 px-5 backdrop-blur-2xl shadow-[0_16px_48px_-12px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.12)]"
              : "mt-0 h-24 max-w-[1240px] rounded-[28px] border border-transparent bg-transparent px-2 sm:px-4"
          }`}
        >
          <Link
            href="/"
            className="flex shrink-0 items-center gap-3 outline-none transition-opacity hover:opacity-85"
          >
            <Image
              src="/alden-logo.png"
              alt="Alden"
              width={28}
              height={28}
              priority
              className={`object-contain transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                scrolled ? "h-5 w-5" : "h-7 w-7"
              }`}
            />
            <span
              className={`font-medium tracking-[-0.025em] text-[#f7f8f8] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                scrolled ? "text-[15px]" : "text-[19px]"
              }`}
            >
              Alden
            </span>
          </Link>

          <div className="flex items-center">
            <nav
              aria-label="Primary"
              className="hidden items-center gap-6 md:flex"
            >
              {LANDING_NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="whitespace-nowrap text-[13px] text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/login"
                className="whitespace-nowrap text-[13px] text-[#8a8f98] transition-colors hover:text-[#f7f8f8]"
              >
                Log in
              </Link>
            </nav>

            <div
              className={`flex items-center overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                scrolled
                  ? "ml-5 max-w-[180px] gap-4 opacity-100"
                  : "pointer-events-none ml-0 max-w-0 gap-0 opacity-0"
              }`}
              aria-hidden={!scrolled}
            >
              <span className="hidden h-3.5 w-px shrink-0 bg-white/[0.12] md:block" />
              <GlassButton
                asChild
                size="sm"
                material="tinted"
                pull={false}
                tabIndex={scrolled ? 0 : -1}
                className="bg-[#e6e7e9] text-[#08090a]"
              >
                <Link href={entryHref}>Open Dashboard</Link>
              </GlassButton>
            </div>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-white/[0.07] bg-[#08090a]/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1240px] items-center justify-between gap-6 px-6 sm:px-10">
        <Link
          href="/"
          className="flex items-center gap-2.5 outline-none transition-opacity hover:opacity-85"
        >
          <Image
            src="/alden-logo.png"
            alt="Alden"
            width={20}
            height={20}
            priority
            className="h-5 w-5 object-contain"
          />
          <span className="text-[15px] font-medium tracking-[-0.02em] text-[#f7f8f8]">
            Alden
          </span>
        </Link>

        <div className="flex items-center gap-6">
          <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
            {NAV_ITEMS.map((item) => {
              const isHash = item.href.includes("#");
              const active = !isHash && pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`text-[13px] transition-colors ${
                    active
                      ? "font-medium text-[#f7f8f8]"
                      : "text-[#8a8f98] hover:text-[#f7f8f8]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-4">
            <span
              aria-hidden
              className="hidden h-3.5 w-px bg-white/[0.12] md:block"
            />
            <div
              title={
                health
                  ? `${onlineNodes}/${totalNodes} settlement desks online`
                  : "Checking network"
              }
              className="hidden items-center gap-2 font-mono-data text-[11px] text-[#8a8f98] sm:flex"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  allOnline
                    ? "bg-[#30d158]"
                    : health
                      ? "bg-[#f5a623]"
                      : "bg-[#5c616b]"
                }`}
              />
              <span>
                {health ? `${onlineNodes}/${totalNodes} live` : "syncing"}
              </span>
            </div>
            <CkbWalletPanel compact />
          </div>
        </div>
      </div>
    </header>
  );
}
